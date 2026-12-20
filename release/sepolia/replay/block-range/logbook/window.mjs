// Recover several points from proof responses with no height labels.
// Linux, offline. Select a name only in the separate read path.
import {realpathSync} from 'node:fs';
import {join,resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {data,hash,need} from '../state/trie.mjs';
import {checkedProofRows} from '../state/account.mjs';
import {input,selection,privateResult} from '../state/state.mjs';
import {file} from './private-files.mjs';
import {collect,checkRequest} from './acquire.mjs';
import {retained} from './retain.mjs';
import {recover,flags} from './recover.mjs';
import {headerFrames} from './reconcile.mjs';
import {adoptRecords,planRecords} from './adopt.mjs';
import {openName} from './gather.mjs';

const MiB=1024*1024;
const encode=v=>Buffer.from(JSON.stringify(v)+'\n');
const text=b=>new TextDecoder('utf-8',{fatal:true}).decode(b);
const at=({end,tip,binding,roles},point)=>({end,tip,binding,roles,point});
const base=({end,tip,binding,roles})=>({end,tip,binding,roles});

function check(dest,pins){
  need(typeof dest==='string'&&dest&&Object.keys(pins).length===5&&Array.isArray(pins.points),'arguments');
  checkRequest(pins);
  const dir=resolve(dest);
  need(realpathSync(resolve(dir,'..'))===resolve(dir,'..'),'trusted parent');
  return dir;
}
function separated(dir,logs,paths){
  need(Array.isArray(logs)&&logs.length<=3&&Array.isArray(paths)&&paths.length<=32,'file count');
  const seen=new Set();
  for(const path of [...logs,...paths]){
    const absolute=realpathSync(path);
    need(absolute===resolve(path)&&absolute!==dir&&!seen.has(absolute)
      &&!absolute.startsWith(dir+sep)&&!dir.startsWith(absolute+sep),'independent inputs');
    seen.add(absolute);
  }
}
function result(r){
  need(r&&typeof r==='object'&&!Array.isArray(r)&&!Object.hasOwn(r,'error'),'response');
  if(Object.hasOwn(r,'jsonrpc')||Object.hasOwn(r,'result')){
    need(r.jsonrpc==='2.0'&&r.result&&Object.keys(r).every(k=>['result','jsonrpc','id'].includes(k)),'rpc');
    return r.result;
  }
  return r;
}

// A node digest selects a candidate header. It is never accepted as proof.
// For an unchanged global state the same evidence can cover multiple heights.
// Explicitly bound the expanded work in that case.
function distribute(paths,pins,history){
  const points=new Map(pins.points.map(p=>[p,[]]));
  const roots=new Map();
  for(const p of pins.points){
    const root=history.headers[p-1][3];
    if(!roots.has(root))roots.set(root,[]);
    roots.get(root).push(p);
  }
  let bytes=0,count=0,mapped=0,total=0;
  for(const path of paths){
    const raw=file(path);
    need((bytes+=raw.length)<=16*MiB,'input size');
    const body=text(raw);
    let pos=0;
    while(pos<body.length){
      const end=body.indexOf('\n',pos);
      const line=body.slice(pos,end<0?body.length:end).replace(/\r$/,'');
      pos=end<0?body.length:end+1;
      need(line.length&&line.length<=192*1024&&++count<=512,'input bounds');
      const row=result(parseBoundedJson(line,192*1024));
      need(Array.isArray(row?.accountProof)&&row.accountProof.length>0&&row.accountProof.length<=65&&
        Array.isArray(row.storageProof)&&row.storageProof.length>0&&row.storageProof.length<=16,'paths');
      let root=null;
      for(const node of row.accountProof){
        const value=hash(data(node));
        if(roots.has(value)){
          need(!root,'ambiguous proof');
          root=value;
        }
      }
      need(root,'outside window');
      const packet=encode(row);
      for(const p of roots.get(root)){
        need(++mapped<=1024&&(total+=packet.length)<=16*MiB,'expanded bounds');
        points.get(p).push(packet);
      }
    }
  }
  // Even a duplicate from the last height must verify before the first write.
  for(const [p,packets] of points)if(packets.length)
    checkedProofRows(headerFrames(history,p),pins.roles,packets,at(pins,p));
  return {points,count};
}

const tag=row=>row.address+'/'+row.codeHash+'/'+row.storageHash;
function witnesses(stages){
  const pool=new Map();
  let held=0,bytes=0;
  for(const {groups} of stages.values())for(const [a,{base:row,cells}] of groups){
    need(a===row.address,'role');
    const id=tag(row);
    if(!pool.has(id))pool.set(id,new Map());
    const keys=pool.get(id);
    for(const [key,cell] of cells){
      need(++held<=4096&&(bytes+=encode(cell).length)<=32*MiB,'combined state bound');
      const prior=keys.get(key);
      if(prior)need(BigInt(prior.value)===BigInt(cell.value),'conflicting storage');
      else keys.set(key,cell);
    }
  }
  return pool;
}

// Use only a proof under the very same program, code and storage root.
// Never carry an account proof forward. The target needs its OWN verified
// account path, and the ordinary verifier checks the composed proof again.
function supplement({result,groups},pool){
  const rows=[];
  let slots=0;
  for(const request of result.missing){
    const [address,keys]=request.params;
    const row=groups.get(address)?.base;
    if(!row)continue;
    const source=pool.get(tag(row));
    const storageProof=keys.map(key=>source?.get(key)).filter(Boolean);
    if(storageProof.length){
      slots+=storageProof.length;
      rows.push(encode({...row,storageProof}));
    }
  }
  return {rows,slots};
}
// For records that prove the SAME storage trie, fetch a missing cell only
// at its earliest needed height. Without a target account witness no reuse
// is possible even for a program and slot with familiar addresses.
function requests(stages,pool){
  const planned=new Set(),out=[];
  for(const [point,{result,groups}] of stages){
    if(result.complete)continue;
    const queries=[];
    for(const q of result.missing){
      const [address,keys,block]=q.params;
      const row=groups.get(address)?.base;
      const ask=keys.filter(k=>{
        if(!row)return true;
        const key=tag(row)+'/'+k;
        if(pool.get(tag(row))?.has(k)||planned.has(key))return false;
        planned.add(key);
        return true;
      });
      if(ask.length)queries.push({...q,params:[address,ask,block]});
    }
    if(queries.length)out.push({point,requests:queries});
  }
  return out;
}
export async function planWindow(dest,pins){
  const dir=check(dest,pins);
  const stages=new Map();
  for(const p of pins.points)stages.set(p,await planRecords(dir,at(pins,p)));
  return requests(stages,witnesses(stages));
}
export async function restore(dest,pins,logs=[],paths=[]){
  const dir=check(dest,pins);
  separated(dir,logs,paths);
  const anchors=base(pins);
  const sources=logs.length?logs:[join(dir,'history')];
  const {files}=await collect(sources.map(d=>retained(d,anchors)),anchors);
  const history=recover(files,{...anchors,points:pins.points,includePrograms:true});
  const {points,count}=distribute(paths,pins,history);
  const stages=new Map();
  for(const [p,packets] of points){
    const source=stages.size?[]:logs;
    stages.set(p,await adoptRecords(dir,at(pins,p),source,packets));
  }
  const pool=witnesses(stages);
  let reused=0;
  for(const [p,stage] of stages){
    let current=stage;
    // Both the initial holdings and the later staking paths use the exact
    // inventory planner. Never infer a missing value from an older balance.
    for(let round=0;round<2&&!current.result.complete;round++){
      const {rows,slots}=supplement(current,pool);
      if(!slots)break;
      reused+=slots;
      current=await adoptRecords(dir,at(pins,p),[],rows);
    }
    stages.set(p,current);
  }
  if([...stages.values()].some(s=>!s.result.complete))
    return {complete:false,missing:requests(stages,witnesses(stages))};
  return {scope:'LOCAL_RECOVERY_WINDOW',complete:true,points:pins.points,ingested:count,
    reusedPaths:reused,reopened:stages.size,choiceSent:false,writeEnabled:false,...flags};
}

export async function readWindow(dest,pins,name){
  const dir=check(dest,pins);
  const views=[];
  let prior=null;
  for(const p of pins.points){
    const info=await openName(at(pins,p),[join(dir,'history')],[join(dir,'proofs-'+p)],name,prior);
    const {position}=info.account;
    need(position.state===(prior?'ADVANCED':'FIRST_VIEW'),'local continuity');
    prior=position.cursor;
    views.push({point:p,view:info});
  }
  // Nothing goes to stdout until the newest requested point also matches.
  return {scope:'LOCAL_VERIFIED_WINDOW',views,choiceSent:false,writeEnabled:false,...flags};
}

export async function main(argv){
  const [mode,dest,points,n,tip,binding,roleFile,...args]=argv;
  need(roleFile&&/^[1-9][0-9]{0,3}(,[1-9][0-9]{0,3}){0,15}$/.test(points)&&
    /^[1-9][0-9]{0,3}$/.test(n),'range');
  const raw=input(roleFile);
  need(raw.length<=2048,'roles');
  const pins={points:points.split(',').map(Number),end:Number(n),tip,binding,roles:parseBoundedJson(text(raw),2048)};
  check(dest,pins);
  if(mode==='--read'){
    need(!args.length&&!process.stdout.isTTY,'private selection');
    return privateResult(await readWindow(dest,pins,selection()));
  }
  if(mode==='--plan'){
    need(!args.length&&!process.stdout.isTTY,'private plan');
    const pending=(await planWindow(dest,pins)).map(encode);
    if(pending.length)process.stdout.write(Buffer.concat(pending));
    else console.error('No external paths indicated this round. Use --join and check again.');
    return;
  }
  const index=args.indexOf('--');
  need(mode==='--join'&&index>=0&&index===args.lastIndexOf('--'),'arguments');
  const answer=await restore(dest,pins,args.slice(0,index),args.slice(index+1));
  need(answer.complete,'missing evidence');
  console.log(JSON.stringify(answer));
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  main(process.argv.slice(2)).catch(()=>{
    console.error('INCOMPLETE. Check private inputs, history, ordered points and independent pins. No window released.');
    process.exitCode=2;
  });
