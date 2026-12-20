// Fetch a separate set of public sync committee updates. No account or
// archive URL can be supplied. The response is a candidate for replay.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as pause} from 'node:timers/promises';
import {directory,persist} from '../archive-recovery/rebuild.mjs';
import {list} from '../archive-recovery/periods.mjs';
import {anchor} from '../onboard/history.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';

const service='https://ethereum-sepolia-beacon-api.publicnode.com/eth/v1/beacon/light_client/';
const supplement='https://lodestar-sepolia.chainsafe.io/eth/v1/beacon/light_client/';
const sha=data=>createHash('sha256').update(data).digest('hex');
const stamp=()=>Math.floor(Date.now()/1000);
const group=item=>item.file==='base.json'?1102:Number(item.file.slice(0,4));

// A successful HTTP response can contain holes. Reject out-of-range,
// duplicate or reordered records. Report legitimate gaps as missing.
export function inspect(raw,item){
  assert(raw.length>0&&raw.length<=(1<<20),'batch size');
  const v=decode(raw);
  if(item.file==='base.json'){
    assert(v.data.header.beacon.slot==='9032384','bootstrap');
    return {hash:sha(raw),missing:[],available:[]};
  }
  const from=group(item),end=Math.min(1440,from+10),available=[],missing=[];
  assert(Array.isArray(v)&&v.length<=end-from,'wrong batch');
  let next=from;
  for(const u of v){
    const slot=u.data.signature_slot;
    assert(typeof slot==='string'&&/^[1-9][0-9]{0,8}$/.test(slot),'slot');
    const n=Math.floor(Number(slot)/8192);
    assert(n>=next&&n<end,'period order');
    while(next<n)missing.push(next++);
    available.push(next++);
  }
  while(next<end)missing.push(next++);
  return {hash:sha(raw),missing,available};
}

async function read(item,locked=false){
  const r=await fetch((locked?supplement:service)+item.uri,{signal:AbortSignal.timeout(30000),redirect:'error',
    referrerPolicy:'no-referrer',credentials:'omit',cache:'no-store',headers:{accept:'application/json'}});
  if(!locked&&r.status===404&&item.file!=='base.json'){
    await r.body?.cancel();
    return null;
  }
  if(!r.ok||r.status!==200){await r.body?.cancel();throw Error('HTTP '+r.status)}
  let size=0;
  const parts=[];
  for await(const chunk of r.body){size+=chunk.length;assert(size<=1048576,'limit');parts.push(chunk)}
  return Buffer.concat(parts);
}

export async function gather(dir,online=false,readItem=read,delay=pause){
  assert(online&&dir,'explicit online collection');
  dir=resolve(dir);
  const stat=lstatSync(dir,{throwIfNoEntry:false});
  if(!stat)mkdirSync(dir,{mode:0o700});
  else assert(stat.isDirectory()&&stat.uid===process.getuid()&&(stat.mode&0o077)===0,'private directory');
  directory(dir);
  const rows=[],attempts=[];
  for(const item of list(anchor)){
    const path=join(dir,item.file);
    const old=lstatSync(path,{throwIfNoEntry:false});
    if(!old&&attempts.length)await delay(1300);
    const raw=old?snapshot(path):await readItem(item);
    if(raw===null){
      assert(item.file!=='base.json','missing bootstrap');
      const missing=inspect(Buffer.from('[]'),item).missing;
      attempts.push({file:item.file,at:stamp(),status:404});
      rows.push({file:item.file,bytes:0,hash:null,missing,available:[]});
      continue;
    }
    const result=inspect(raw,item);
    if(!old){
      persist(path,raw);
      attempts.push({file:item.file,at:stamp()});
    }
    rows.push({file:item.file,bytes:raw.length,...result});
  }
  return {available:rows.reduce((n,row)=>n+row.available.length,0),
    missing:rows.flatMap(row=>row.missing),schema:'caw/sepolia/second-source-candidate/1',source:service,
    entries:rows,requests:attempts,accepted:false,finalityChecked:false};
}

// Opt in separately to fill the reported holes from the original endpoint.
// Request only missing batches. The URL, query, and hashes come from code.
export async function supply(records,dest,readItem=read,delay=pause){
  const a=resolve(records),b=resolve(dest);
  assert.notEqual(a,b);
  directory(a);
  directory(b,true);
  const stat=lstatSync(b);
  assert(stat.uid===process.getuid()&&(stat.mode&0o077)===0,'private directory');
  const batches=[],requested=[];
  for(const item of list(anchor)){
    const f=join(a,item.file);
    const have=lstatSync(f,{throwIfNoEntry:false});
    if(item.file==='base.json')assert(have,'no secondary bootstrap');
    const {missing}=inspect(have?snapshot(f):Buffer.from('[]'),item);
    if(!missing.length)continue;
    const file=join(b,item.file);
    const old=lstatSync(file,{throwIfNoEntry:false});
    if(!old&&requested.length)await delay(5000);
    const data=old?snapshot(file):await readItem(item,true);
    assert(data&&sha(data)===item.expected,'different supplement');
    if(!old){
      persist(file,data);
      requested.push({file:item.file,at:stamp()});
    }
    batches.push({file:item.file,hash:item.expected,missing});
  }
  return {schema:'caw/sepolia/locked-supplement/1',source:supplement,
    requested,batches,covers:batches.reduce((n,row)=>n+row.missing.length,0),
    accepted:false,finalityChecked:false};
}

async function run([action,dir,extra,...other]){
  assert(!other.length&&dir,'arguments');
  if(action==='--supply'&&extra)return supply(dir,extra);
  return gather(dir,action==='--online'&&!extra);
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  run(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(e=>{
    console.error('INCOMPLETE. Retain earlier batches and check source availability.',
      /^HTTP [0-9]+$/.test(e.message)?e.message:'');
    process.exitCode=1;
  });
}
