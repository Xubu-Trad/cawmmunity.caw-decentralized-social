// A holder builds a separate supplement while the local archive is still
// available. Nothing here can replace an earlier pin, receipt or store.
import {networkInterfaces} from 'node:os';
import {lstatSync,readdirSync} from 'node:fs';
import {dirname,join,resolve,sep} from 'node:path';
import {pathToFileURL} from 'node:url';
import {need} from '../state/trie.mjs';
import {privateResult,selection} from '../state/state.mjs';
import {storeLocation} from './private-files.mjs';
import {saved} from './watch.mjs';
import {one,pin,openParts,privateDir,put} from './range-reader.mjs';
import {observation,prepare} from './transfer-boundaries.mjs';
import {render} from './reading.mjs';

const present=p=>!!lstatSync(p,{throwIfNoEntry:false});
const disjoint=(x,y)=>x!==y&&!x.startsWith(y+sep)&&!y.startsWith(x+sep);
const part=h=>'slots-'+h+'.ndjson';
function separate(paths){
  for(const [i,p] of paths.entries()){
    need(typeof p==='string'&&p.length<1600&&resolve(p)===p&&p!=='/'&&
      !/[\x00-\x1f\x7f]/.test(p)&&paths.slice(0,i).every(x=>disjoint(p,x)),'separate private locations');
  }
}
function isolated(){
  need(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(i=>i.internal),
    'offline namespace');
}
function witness(list){
  need(list.length===15,'two observation inputs');
  const [parent,roles]=list,first=list.slice(2,8),last=list.slice(8,14),out=list[14];
  separate([parent,roles,...first.slice(1),...last.slice(1),out]);
  const card=observation(saved(parent,roles,first),saved(parent,roles,last));
  put(out,card);
  need(one(out,4096).equals(card),'observation write');
  return {scope:'LOCAL_OBSERVATION_ONLY',outsideDigestStillRequired:true,independentCustody:false};
}
function read(dir,required){
  privateDir(dir);
  const wanted=required.map(part).sort();
  need(JSON.stringify(readdirSync(dir).sort())===JSON.stringify(wanted),'supplement file set');
  const files=new Map();
  let bytes=0;
  for(const h of required){
    const raw=one(join(dir,part(h)),8<<20);
    need((bytes+=raw.length)<=32<<20,'supplement budget');
    files.set(h,raw);
  }
  return files;
}

async function collect(mode,inputs,work,port,open){
  const dir=inputs[5];
  separate([...inputs,work]);
  need(/^[1-9]\d{3,4}$/.test(port)&&+port>=1024&&+port<=65535&&
    !process.env.NODE_USE_ENV_PROXY&&!process.execArgv.includes('--use-env-proxy')&&
    !/--use-env-proxy/.test(process.env.NODE_OPTIONS??''),'explicit unproxied local archive');
  privateDir(dirname(work));
  privateDir(dirname(dir));
  need(!present(dir),'new destination');
  const plan=open(),scope=Buffer.from(plan.scope+'\n');
  storeLocation(work,scope,mode==='start');
  const {paths}=await import('./range-capture.mjs');
  const proofs=new Map();
  let requests=0,reused=0,total=0;
  for(const h of plan.required){
    const answer=await paths(plan.state(h),work,'http://127.0.0.1:'+port);
    need((total+=answer.raw.length)<=32<<20,'supplement budget');
    proofs.set(h,answer.raw);
    requests+=answer.reads;reused+=answer.reused;
  }
  // Check for changes during acquisition. Never publish a subset as ready.
  const again=open();
  need(again.scope===plan.scope&&one(join(work,'.scope'),65).equals(scope),'changed agreement');
  const expected=again.inventory(proofs);
  const {mkdirSync,renameSync,openSync,fsyncSync,closeSync,constants}=await import('node:fs');
  const {randomUUID}=await import('node:crypto');
  const pending=join(dirname(dir),'.transfer-'+randomUUID());
  mkdirSync(pending,{mode:0o700});
  const sync=d=>{
    const fd=openSync(d,constants.O_NOFOLLOW|constants.O_RDONLY|constants.O_DIRECTORY);
    try{fsyncSync(fd)}finally{closeSync(fd)}
  };
  for(const [h,value] of proofs)put(join(pending,part(h)),value);
  need(again.inventory(read(pending,plan.required)).equals(expected)&&!present(dir),'different supplement');
  sync(pending);renameSync(pending,dir);sync(dirname(dir));
  return {scope:'LOCAL_TRANSFER_COLLECTION_ONLY',earlierHeights:plan.required,requests,reused,
    selectorToProvider:false,independentCustody:false,retainOfflineBeforeLoss:true};
}

// Identical full restore for enrolment, first reboot and offline return.
// Accept files only. No name input and no live RPC through this entry.
export function reopenTransfers(paths){
  isolated();separate(paths);
  need(paths.length===8,'full set of transfer inputs required');
  const [card,outside,folder,seal,prior,dir,receipt,retained]=paths;
  const observation=pin(outside),original=pin(prior),supplement=pin(retained);
  const plan=prepare({card:one(card,4096),outside:observation,ordinary:openParts(folder),
    original:one(seal,1024),retained:original});
  const result=plan.restore(read(dir,plan.required),one(receipt,4096),supplement);
  return {observation,original,supplement,result};
}
export {isolated,separate};

export async function station([mode,...list]){
  const online=mode==='start'||mode==='resume';
  if(!online)isolated();
  if(mode==='witness')return witness(list);
  const lengths={start:8,resume:8,retain:7,check:8,page:9,answer:10};
  need(Object.hasOwn(lengths,mode)&&list.length===lengths[mode],'command and inputs');
  const inputs=list.slice(0,6);
  const [card,outside,folder,seal,prior,dir,receipt,retained,extra,out]=list;
  const open=()=>prepare({card:one(card,4096),outside:pin(outside),ordinary:openParts(folder),
    original:one(seal,1024),retained:pin(prior)});
  if(online)return collect(mode,inputs,receipt,retained,open);
  separate(list);
  if(mode==='retain'){
    const plan=open(),proofs=read(dir,plan.required);
    const data=plan.inventory(proofs);
    put(receipt,data);
    need(one(receipt,4096).equals(data),'receipt write');
    return {scope:'LOCAL_TRANSFER_INVENTORY_ONLY',separateDigestStillRequired:true,independentCustody:false};
  }
  const {result}=reopenTransfers(list.slice(0,8));
  if(mode==='answer')put(out,Buffer.from(result.compare(pin(extra))+'\n'));
  if(mode==='page'){
    const {view,blockTimes}=result.page(selection);
    put(extra,render(view,blockTimes));
  }
  return result.summary;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  station(process.argv.slice(2)).then(privateResult).catch(()=>{
    console.error('INCOMPLETE. Keep earlier evidence. Check the two observations, seals, storage proofs and offline environment.');
    process.exitCode=2;
  });
}
