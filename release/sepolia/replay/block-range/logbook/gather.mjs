// A crash-resumable two-stage reader for the funded local rehearsal.
// Receipts fix the population before we ask for storage. Selection happens
// only on a complete, rechecked local copy. No writer or wallet methods.
import {createHash} from 'node:crypto';
import {lstatSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {inspectEthereumStateProof} from '../../../../../reference/ethereum-state-proof.mjs';
import {need} from '../state/trie.mjs';
import {selection,input,privateResult} from '../state/state.mjs';
import {proofName} from '../state/refill-scope.mjs';
import {archive} from '../state/refill.mjs';
import {inventoryRequests} from '../state/plan.mjs';
import {checkRequest,collect,Missing} from './acquire.mjs';
import {retained} from './retain.mjs';
import {file,storeLocation,install} from './private-files.mjs';
import {recover} from './recover.mjs';
import {verify} from './inventory.mjs';
import {headerFrames,reconcile} from './reconcile.mjs';
import {timeline} from './activity.mjs';

const encode=value=>Buffer.from(JSON.stringify(value)+'\n');
const limit=192*1024;
const decode=(bytes,max)=>{
  need(bytes.length<=max,'input limit');
  return parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(bytes),max);
};
export const inventoryMarker=({point,end,tip,binding})=>Buffer.from(createHash('sha256')
  .update(JSON.stringify(['receipt-inventory-v1',point,end,tip,binding])).digest('hex')+'\n');

// This is a local integrity check. The caller must supply independently
// authenticated end and program pins, separate from all retained records.
function validate(raw,request,stateRoot,programs){
  const [address,storageKeys,at]=request.params;
  need(request.method==='eth_getProof'&&at.requireCanonical===true&&programs.has(address)&&
    storageKeys.length>0&&storageKeys.length<=16,'query');
  const bytes=encode(raw);
  need(bytes.length<=limit,'reply size');
  const claim=inspectEthereumStateProof(raw,{address,storageKeys,stateRoot});
  need(claim.proofVerified&&claim.accountExists&&claim.codeHash===programs.get(address),'program');
  return bytes;
}

function packed(rows){
  // Stay inside both the per-file and aggregate limits of the proof reader.
  const files=[];
  let part=[],size=0,total=0;
  for(const raw of rows){
    need((total+=raw.length)<=16*1024*1024,'combined size');
    if(size+raw.length>8*1024*1024){files.push(Buffer.concat(part));part=[];size=0;}
    part.push(raw);
    size+=raw.length;
  }
  if(part.length)files.push(Buffer.concat(part));
  return files;
}

function directories(paths,min){
  need(Array.isArray(paths)&&paths.length>=min&&paths.length<=4&&
    paths.every(p=>typeof p==='string'&&p.length>0)&&
    new Set(paths.map(p=>resolve(p))).size===paths.length,'private directories');
}

export async function gather(pins,logs,copies,{sources=[],write=false}={}){
  const {end,point,tip,binding,roles}=pins;
  const options={end,tip,binding,roles};
  // Collection cannot take a username, wallet or choice of a particular ID.
  need(Object.keys(pins).every(k=>['end','point','tip','binding','roles'].includes(k))
    &&Number.isSafeInteger(point)&&point>=5&&point<=end,'point');
  checkRequest(options);
  directories(logs,1);
  directories(copies,write?1:0);
  need(typeof write==='boolean'&&Array.isArray(sources)&&sources.length<=4&&
    (write||!sources.length)&&new Set(sources).size===sources.length&&
    sources.every(v=>typeof v==='string'),'archives');
  const archives=sources.map(archive);
  // The history collector reads only local directories. All its validations
  // precede the first storage request, including program proofs and receipts.
  const {files,report}=await collect(logs.map(path=>retained(path,options)),options);
  const history=recover(files,{end,tip,binding,points:[point],includePrograms:true});
  const records=history.views.get(point).records;
  const headers=headerFrames(history,point),root=history.headers[point-1][3];
  const programs=new Map(history.pairs);
  const scope=inventoryMarker(pins);
  const dirs=copies.map((path,i)=>storeLocation(path,scope,write&&i===0));
  const parts=[],seen=new Set();
  const stats={disk:0,fetched:0,rounds:0,historySources:report.metrics,proofSources:archives.map(a=>a.metrics)};
  const until=performance.now()+240000;
  // Recreate the entire deterministic round from receipt IDs each time.
  // File names come only from those requests. A restart never relies on a
  // progress marker or a response's suggested address, slot or height.
  function onDisk(key,request){
    let proof;
    for(const dir of dirs){
      const path=join(dir,key),stat=lstatSync(path,{throwIfNoEntry:false});
      if(!stat)continue;
      need(stat.size<=limit,'size');
      const bytes=file(path);
      const checked=validate(decode(bytes,limit),request,root,programs);
      need(checked.equals(bytes),'retained record');
      proof??=bytes;
    }
    return proof;
  }
  async function fetchPart(request){
    for(const source of archives){
      need(performance.now()<until,'deadline');
      let raw,bytes;
      try{raw=await source.query(request)}
      catch{source.metrics.unavailable++;continue}
      try{bytes=validate(raw,request,root,programs)}
      catch{source.metrics.invalid++;continue}
      // Disk failures may not be treated as provider failures.
      install(dirs[0],proofName(request),bytes);
      source.metrics.accepted++;
      return bytes;
    }
  }
  for(let round=0;round<=2;round++){
    const proofs=packed(parts);
    const queries=inventoryRequests(headers,history.pairs,proofs,pins,records);
    if(!queries.length){
      const audit=verify(files,proofs,pins);
      need(audit.allReceiptNamesCompared&&audit.totalsMatch&&audit.registeredAtPoint===records.size,'comparison');
      return {complete:true,missing:[],audit,stats,files,proofs};
    }
    need(round<2&&queries.length+seen.size<=128,'query budget');
    stats.rounds++;
    const missing=[];
    for(const request of queries){
      const key=proofName(request);
      need(!seen.has(key),'duplicate request');
      seen.add(key);
      let bytes=onDisk(key,request);
      if(bytes)stats.disk++;
      else if(write){
        bytes=await fetchPart(request);
        if(bytes)stats.fetched++;
      }
      if(!bytes){missing.push(request);continue}
      parts.push(bytes);
    }
    // Retain the independently verified siblings even when one role is
    // absent. There is no displayable account, subtotal or post on failure.
    if(missing.length)return {complete:false,missing,stats};
  }
  throw Error('round limit');
}

// No choice leaves this process. Rebuild from the retained records even
// after an immediately preceding online success. A progress report is not proof.
export async function openName(pins,logs,copies,name,prior=null){
  const {complete,files,proofs,audit}=await gather(pins,logs,copies);
  need(complete,'incomplete coverage');
  const account=reconcile(files,proofs,{...pins,name},prior);
  const feed=timeline(files,pins,pins.point);
  const person=feed.byName(name);
  need(person.token===account.account.tokenId&&person.holderAtView===account.account.owner&&
    person.epochAtView===account.account.Epoch&&person.credit===account.account.Credit&&
    person.stake===account.account.Stake&&person.earnedDirect===account.account.Direct&&
    person.pending===account.account.Pending&&person.rewards===account.account.Rewards&&
    feed.summary.names===audit.registeredAtPoint,'activity and account');
  return {scope:'LOCAL_OFFLINE_FUNDED_PROFILE',audit,account,person,activity:feed.summary,
    choiceSent:false,writeEnabled:false};
}

export async function main(argv){
  const [mode,p,n,tip,binding,roleFile,...parts]=argv;
  need(['--plan','--fill','--check','--read'].includes(mode)&&roleFile&&
    [p,n].every(v=>/^[1-9][0-9]{0,3}$/.test(v)),'arguments');
  const groups=[[]];
  for(const arg of parts){
    if(arg==='--')groups.push([]);
    else groups.at(-1).push(arg);
  }
  const [logs,copies,extras=[]]=groups;
  need(groups.length>=2&&groups.length<=3&&logs.length&&
    (groups.length===2||extras.length>0),'separator');
  const pins={point:Number(p),end:Number(n),tip,binding,roles:decode(input(roleFile),2048)};
  if(mode==='--read'){
    need(copies.length&&extras.length<=1&&!process.stdout.isTTY,'read');
    const prior=extras.length?decode(file(extras[0]),2048):null;
    need(!extras.length||Array.isArray(prior),'cursor');
    return privateResult(await openName(pins,logs,copies,selection(),prior));
  }
  const write=mode==='--fill';
  need(write?extras.length>0:!extras.length,'sources');
  if(mode==='--plan')need(!process.stdout.isTTY,'redirect private plan');
  const result=await gather(pins,logs,copies,{write,sources:extras});
  if(!result.complete){
    if(mode==='--plan'){
      process.stdout.write(Buffer.concat(result.missing.map(encode)));
      return;
    }
    throw Error('incomplete storage');
  }
  if(mode==='--plan'){
    console.error('All receipt-known names matched the selected paths. No pending request.');
    return;
  }
  if(write){
    const local=await gather(pins,logs,copies);
    need(local.complete&&JSON.stringify(result.audit)===JSON.stringify(local.audit)&&
      local.proofs.length===result.proofs.length&&
      local.proofs.every((b,i)=>b.equals(result.proofs[i])),'offline pass');
  }
  console.log(JSON.stringify({scope:'LOCAL_FUNDED_INVENTORY',verifiedFromDisk:true,
    audit:result.audit,stats:result.stats}));
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  main(process.argv.slice(2)).catch(error=>{
    // No paths, endpoints, queries, personal records or raw exceptions.
    const reason=error instanceof Missing?'Missing verified '+error.part+'.':
      'Check independent pins, local records and missing proof coverage.';
    console.error('INCOMPLETE. '+reason);
    process.exitCode=2;
  });
}
