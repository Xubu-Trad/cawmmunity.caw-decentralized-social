// Resume on a private POSIX disk using independently held, differently
// partitioned RPC replies. No RPC clients, usernames or service URLs as inputs.
import {createHash} from 'node:crypto';
import {lstatSync,opendirSync,realpathSync} from 'node:fs';
import {join,resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {input} from '../state/state.mjs';
import {need} from '../state/trie.mjs';
import {checkedProofRows} from '../state/account.mjs';
import {inventoryRequests} from '../state/plan.mjs';
import {proofName} from '../state/refill-scope.mjs';
import {checkRequest,collect} from './acquire.mjs';
import {retained,retain} from './retain.mjs';
import {recover,flags} from './recover.mjs';
import {headerFrames} from './reconcile.mjs';
import {verify} from './inventory.mjs';
import {gather,inventoryMarker} from './gather.mjs';
import {file,install,storeLocation} from './private-files.mjs';

const KiB=1024, MiB=1024*KiB;
const encode=obj=>Buffer.from(JSON.stringify(obj)+'\n');
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const key=k=>'0x'+k.slice(2).padStart(64,'0');
const pendingName=bytes=>'storage-'+digest(bytes)+'.json';
const rootStamp=({tip,end,binding})=>Buffer.from(digest(encode(['local-adopt-v1',tip,end,binding]))+'\n');
const bounded=(v,n)=>need(Number.isSafeInteger(v)&&v>=0&&v<=n,'budget');

// Each stored fragment is immutable and rechecked on every start. Derive
// filenames from locally normalized bytes, never a provider filename or id.
function pending(dir){
  const names=[],fd=opendirSync(dir);
  try{
    for(let entry;(entry=fd.readSync());){
      const k=entry.name;
      if(k==='.scope'||/^\.writing-[a-f0-9-]{36}$/.test(k))continue;
      need(/^storage-[a-f0-9]{64}\.json$/.test(k)&&entry.isFile(),'pending record');
      bounded(names.push(k),512);
    }
  }finally{fd.closeSync()}
  let total=0;
  return names.sort().map(k=>{
    const path=join(dir,k);
    bounded(lstatSync(path).size,192*KiB);
    const raw=file(path);
    bounded(total+=raw.length,16*MiB);
    need(k===pendingName(raw),'changed fragment');
    return raw;
  });
}

function packet(base,storageProof){
  // Don't copy RPC ids, labels, username choices or unsolicited metadata.
  const {address,nonce,balance,storageHash,codeHash,accountProof}=base;
  const result=encode({address,nonce,balance,storageHash,codeHash,accountProof,storageProof});
  bounded(result.length,192*KiB);
  return result;
}

function union(headers,pins,dir,inputs){
  const old=pending(dir),groups=new Map(),updates=[];
  const records=[...old];
  let retained=old.reduce((n,row)=>n+row.length,0);
  const prior=checkedProofRows(headers,pins.roles,old,pins);
  const other=checkedProofRows(headers,pins.roles,inputs,pins);
  function add(rows,append){
    for(const row of rows){
      const address=row.address;
      let role=groups.get(address);
      if(!role)groups.set(address,role={base:row,cells:new Map()});
      const fresh=[];
      for(const cell of row.storageProof){
        const k=key(cell.key);
        const previous=role.cells.get(k);
        if(previous){
          need(BigInt(previous.value)===BigInt(cell.value),'inconsistent value');
          continue;
        }
        const entry={key:k,value:cell.value,proof:cell.proof};
        role.cells.set(k,entry);
        fresh.push(entry);
      }
      if(append&&fresh.length){
        const bytes=packet(row,fresh);
        bounded(retained+=bytes.length,16*MiB);
        bounded(records.push(bytes),512);
        updates.push(bytes);
      }
    }
  }
  // Even a redundant response is checked under the external root before
  // deduplicating. Never let an invalid late input mask an earlier answer.
  add(prior.verified,false);
  add(other.verified,true);
  const {count}=checkedProofRows(headers,pins.roles,records,pins);
  for(const bytes of updates)install(dir,pendingName(bytes),bytes);
  return {records,groups,slots:count,added:count-prior.count};
}

function rebuild(headers,roster,pins,groups){
  const packets=[],keys=new Set();
  for(let round=0;round<=2;round++){
    const rows=packets.map(p=>p.bytes);
    const queries=inventoryRequests(headers,pins.roles,rows,pins,roster);
    if(!queries.length)return packets;
    need(round<2&&queries.length+packets.length<=128,'round limit');
    for(const q of queries){
      const [address,slots]=q.params,group=groups.get(address);
      need(group&&slots.every(k=>group.cells.has(k)),'missing path');
      const path=proofName(q);
      need(!keys.has(path),'duplicate request');
      keys.add(path);
      packets.push({path,bytes:packet(group.base,slots.map(k=>group.cells.get(k)))});
    }
  }
  throw Error('coverage');
}

function pack(rows){
  const files=[];
  let bytes=0,used=0,batch=[];
  for(const row of rows){
    bounded(used+=row.length,16*MiB);
    if(bytes+row.length>8*MiB){files.push(Buffer.concat(batch));batch=[];bytes=0}
    batch.push(row);bytes+=row.length;
  }
  if(bytes)files.push(Buffer.concat(batch));
  return files;
}

// --join may be repeated with only the missing inputs. --plan cannot write.
// History and storage files are kept apart. A private choice can only be
// made later using the ordinary reader on history and proofs-POINT.
export async function adopt(dest,pins,logs=[],paths=[],plan=false){
  return joinPoint(dest,pins,logs,paths,plan,[]);
}

// A local caller with unsorted records can deliver one point in memory.
// Apply exactly the same verifier, retention and reopen as the file CLI.
// Return the verified witnesses to this local caller for reuse under a
// matching program and storage root. The command never prints these data.
export async function adoptRecords(dest,pins,logs,rows){
  need(Array.isArray(rows)&&rows.length<=512,'proof rows');
  let bytes=0;
  const sealed=rows.map(row=>{
    need(Buffer.isBuffer(row)&&row.length>0&&row.length<=192*KiB,'proof size');
    bounded(bytes+=row.length,16*MiB);
    return Buffer.from(row);
  });
  let groups;
  const result=await joinPoint(dest,pins,logs,[],false,sealed,checked=>{groups=checked});
  return {result,groups};
}

// Read-only. Never issue a combined request for two heights unless each
// target already proves the same program and storage root locally.
export async function planRecords(dest,pins){
  let groups;
  const result=await joinPoint(dest,pins,[],[],true,[],checked=>{groups=checked});
  return {result,groups};
}

async function joinPoint(dest,pins,logs,paths,plan,supplied,save){
  const {point,end,tip,binding,roles}=pins,options={end,tip,binding,roles};
  need(Object.keys(pins).length===5&&Number.isSafeInteger(point)&&point>=5&&point<=end,'point');
  checkRequest(options);
  need(typeof dest==='string'&&dest&&Array.isArray(logs)&&Array.isArray(paths)&&
    typeof plan==='boolean'&&(!plan||!logs.length&&!paths.length),'inputs');
  bounded(logs.length,3);bounded(paths.length,32);
  const target=resolve(dest);
  need(realpathSync(resolve(target,'..'))===resolve(target,'..'),'trusted parent');
  const unique=new Set();
  for(const path of [...logs,...paths]){
    const abs=realpathSync(path);
    need(abs===resolve(path)&&!unique.has(abs)&&abs!==target&&
      !abs.startsWith(target+sep)&&!target.startsWith(abs+sep),'separate paths');
    unique.add(abs);
  }
  const histories=logs.map(path=>retained(path,options));
  const root=storeLocation(target,rootStamp(pins),!plan);
  const history=join(root,'history');
  if(histories.length)await retain(history,options,histories);
  const {files}=await collect([retained(history,options)],options);
  const lineage=recover(files,{point,end,tip,binding,points:[point],includePrograms:true});
  const headers=headerFrames(lineage,point),roster=lineage.views.get(point).records;
  const stamp=inventoryMarker(pins);
  const parts=storeLocation(join(root,'parts-'+point),stamp,!plan);
  let total=0;
  const inputs=paths.map(path=>{
    const raw=file(path);
    bounded(total+=raw.length,16*MiB);
    return raw;
  });
  const {groups,records,slots,added}=union(headers,pins,parts,inputs.concat(supplied));
  if(save)save(groups);
  const missing=inventoryRequests(headers,roles,records,pins,roster);
  if(missing.length)return {complete:false,missing};
  // Verify against ALL receipt-known names, then independently reconstruct
  // the original request groups. Surplus valid keys never enter proofs-POINT.
  const incoming=verify(files,pack(records),pins);
  const sequence=rebuild(headers,roster,pins,groups);
  const result=verify(files,pack(sequence.map(x=>x.bytes)),pins);
  const {checkedSlots:before,...a}=incoming,{checkedSlots:after,...b}=result;
  need(before===slots&&before>=after&&JSON.stringify(a)===JSON.stringify(b),'wrong inventory');
  if(plan)return {complete:true,missing:[]};
  const destProof=storeLocation(join(root,'proofs-'+point),stamp,true);
  for(const {path,bytes} of sequence)install(destProof,path,bytes);
  // The read is a fresh reconstruction from the two retained directories.
  // It does not consult the fragment store, enrolled sources or previous results.
  const reopened=await gather(pins,[history],[destProof]);
  need(reopened.complete&&reopened.stats.fetched===0&&
    JSON.stringify(reopened.audit)===JSON.stringify(result),'independent reopen');
  return {complete:true,scope:'LOCAL_OFFLINE_IMPORT',point,end,verifiedSlots:after,
    absorbedSlots:added,omittedSlots:before-after,reopenedPackets:sequence.length,
    registered:result.registeredAtPoint,posts:result.postsThroughPoint,choiceSent:false,
    privateMessagesRecovered:false,writeEnabled:false,...flags};
}

export async function main(argv){
  const [mode,dest,p,n,tip,binding,roleFile,...args]=argv;
  const plan=mode==='--plan',i=args.indexOf('--');
  need(roleFile&&[p,n].every(x=>/^[1-9][0-9]{0,3}$/.test(x))&&
    (plan?args.length===0&&!process.stdout.isTTY:
      mode==='--join'&&i>=0&&i===args.lastIndexOf('--')),'arguments');
  const bytes=input(roleFile);
  bounded(bytes.length,2048);
  const roles=parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(bytes),2048);
  const pins={point:Number(p),end:Number(n),tip,binding,roles};
  const view=await adopt(dest,pins,plan?[]:args.slice(0,i),plan?[]:args.slice(i+1),plan);
  if(plan){
    if(view.missing.length)process.stdout.write(Buffer.concat(view.missing.map(encode)));
    else console.error('All paths available. Finish with --join, then use the ordinary reader.');
    return;
  }
  need(view.complete,'partial');
  console.log(JSON.stringify(view));
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  main(process.argv.slice(2)).catch(()=>{
    console.error('INCOMPLETE. Check separate pins, history and proof fragments. Redirect --plan to a private file.');
    process.exitCode=2;
  });
