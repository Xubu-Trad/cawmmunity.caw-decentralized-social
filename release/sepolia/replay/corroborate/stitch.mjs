// Assemble an explicit two-archive replay. A gap is a period number, never
// an array position. Nothing in a fetched record may select a path or a URL.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,mkdirSync} from 'node:fs';
import {isAbsolute,join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {list} from '../archive-recovery/periods.mjs';
import {anchor} from '../onboard/history.mjs';
import {directory,persist} from '../archive-recovery/rebuild.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {inspect} from './second-source.mjs';

const canonical='45022b2371832d61944dffe47ed92d717b455a38ef0bcfbcc30cda721bee2627';
const hash=b=>createHash('sha256').update(b).digest('hex');
const asBytes=v=>Buffer.from(JSON.stringify(v)+'\n');
const selector='rotations-v1:';
const raw=(dir,file)=>snapshot(join(dir,file));
const pin=h=>typeof h==='string'&&/^[\da-f]{64}$/.test(h);
const keyset=c=>{
  assert(Array.isArray(c.pubkeys)&&c.pubkeys.length===512,'committee size');
  return [...c.pubkeys,c.aggregate_pubkey].map(k=>{
    assert(typeof k==='string'&&/^0x[0-9a-f]{96}$/i.test(k),'committee key');
    return k.toLowerCase();
  });
};

// Compare every public committee including the aggregate, ordered from
// 1102 through 1440. The identity check never replaces signature checking.
export function schedule(get,locked=false){
  const digest=createHash('sha256'),manifest=[];
  for(const item of list(anchor)){
    const data=get(item.file);
    const {missing,hash:sum}=inspect(data,item);
    assert.equal(missing.length,0,'incomplete period group');
    if(locked)assert.equal(sum,item.expected,'locked source changed');
    const v=decode(data);
    if(item.file==='base.json')digest.update(asBytes(keyset(v.data.current_sync_committee)));
    else for(const row of v)digest.update(asBytes(keyset(row.data.next_sync_committee)));
    manifest.push(sum+'  '+item.file+'\n');
  }
  const committees=digest.digest('hex');
  assert.equal(committees,canonical,'different committee sequence');
  return {committees,manifest:hash(manifest.join(''))};
}

const period=entry=>Math.floor(Number(entry.data.signature_slot)/8192);
export function combine(item,source,fill){
  if(item.file==='base.json'){
    assert(source&&!fill,'secondary bootstrap required');
    inspect(source,item);
    return {data:source,substituted:[],different:[]};
  }
  const candidate=source??Buffer.from('[]');
  const {missing,available}=inspect(candidate,item);
  if(!missing.length)return {data:source,substituted:[],different:[]};
  assert(fill&&hash(fill)===item.expected,'missing or changed supplement');
  assert.equal(inspect(fill,item).missing.length,0);
  const original=decode(fill),extra=decode(candidate);
  const index=new Map(extra.map(row=>[period(row),row]));
  assert.equal(index.size,available.length);
  const different=[];
  const rows=original.map(row=>{
    const i=period(row);
    if(!index.has(i))return row;
    const selected=index.get(i);
    if(selected.data.signature_slot!==row.data.signature_slot)different.push(i);
    assert.deepEqual(keyset(selected.data.next_sync_committee),keyset(row.data.next_sync_committee),
      'committee disagreement');
    return selected;
  });
  return {data:asBytes(rows),substituted:missing,different};
}

export function assemble(other,locked,dest){
  const a=resolve(other),b=resolve(locked),out=resolve(dest);
  assert.equal(new Set([a,b,out]).size,3,'separate directories');
  directory(a);
  directory(b);
  mkdirSync(out,{mode:0o700});
  directory(out);
  const gaps=[],inputs=[];
  for(const item of list(anchor)){
    const f=item.file;
    const found=lstatSync(join(a,f),{throwIfNoEntry:false});
    const source=found?raw(a,f):null;
    const need=!source||inspect(source,item).missing.length;
    const fill=need?raw(b,f):null;
    const {data,substituted,different}=combine(item,source,fill);
    gaps.push(...substituted);
    inputs.push({file:f,secondary:source?hash(source):null,
      supplement:fill?hash(fill):null,substituted,differentOnOverlap:different,output:hash(data)});
    persist(join(out,f),data);
  }
  assert(gaps.length<338,'no secondary updates');
  const summary=schedule(file=>raw(out,file));
  const record={schema:'caw/sepolia/rotation-inventory/1',...summary,
    secondaryUpdates:338-gaps.length,lockedUpdates:gaps.length,
    supplementalBatches:inputs.filter(x=>x.supplement).length,inputs,
    accepted:false,signaturesChecked:false,initialTrustEstablished:false};
  persist(join(out,'inventory.json'),asBytes(record));
  return record;
}

// Only the operator's explicit selector can take this path. Re-read into
// bounded memory once. Do not take any field from inventory.json as input.
export function reopen(value){
  if(!value.startsWith(selector))return null;
  const [,expected,dir]=/^rotations-v1:([0-9a-f]{64}):(.+)$/.exec(value)??[];
  assert(pin(expected)&&isAbsolute(dir)&&resolve(dir)===dir,'outside inventory pin and absolute directory required');
  directory(dir);
  const buffers=new Map();
  const summary=schedule(file=>{
    const data=raw(dir,file);
    buffers.set(file,data);
    return data;
  });
  assert.equal(summary.manifest,expected,'changed rotation evidence');
  return {...summary,checked:name=>{
    assert(buffers.has(name),'unknown history batch');
    return buffers.get(name);
  }};
}

function run(args){
  const [mode,...dirs]=args;
  if(mode==='--locked'&&dirs.length===1){
    directory(resolve(dirs[0]));
    return schedule(f=>raw(dirs[0],f),true);
  }
  assert(mode==='--assemble'&&dirs.length===3,'two inputs and a new directory');
  return assemble(...dirs);
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{console.log(JSON.stringify(run(process.argv.slice(2)),null,2))}
  catch{console.error('INCOMPLETE. Check period coverage, the locked alternative and the committee identities.');
    process.exitCode=1}
}
