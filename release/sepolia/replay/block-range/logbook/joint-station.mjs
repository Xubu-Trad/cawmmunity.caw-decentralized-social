// Offline last resort. Never mutate the earlier stores, replace their
// receipts, contact another holder or send the local selection anywhere.
import {readdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {dirname,join} from 'node:path';
import {networkInterfaces} from 'node:os';
import {need} from '../state/trie.mjs';
import {selection,privateResult} from '../state/state.mjs';
import {different,exact,levelsOf} from './segment-files.mjs';
import {privateDir,one,pin,put,names,digest,bytes} from './range-reader.mjs';
import {route} from './mixed-station.mjs';
import {indexFor,losses,joint} from './joint-recovery.mjs';
import {render} from './reading.mjs';

function offline(){
  need(process.platform==='linux'&&Object.values(networkInterfaces()).flat().every(i=>i.internal),
    'disconnected Linux reader');
}
function files(folder,side,levels){
  let total=0;
  const group=dir=>{
    privateDir(dir);
    const found=new Set(readdirSync(dir));
    need([...found].every(n=>names.includes(n)),'unexpected entry');
    return names.map((n,i)=>{
      if(!found.has(n))return null;
      const raw=one(join(dir,n),i?8<<20:64);
      total+=raw.length;
      need(total<=64<<20,'local storage bound');
      return raw;
    });
  };
  if(side==='a')return [group(folder)];
  const heights=levelsOf(levels);
  exact(folder,heights);
  return heights.map(n=>group(join(folder,n)));
}
function load(side,levels,[folder,record,pinned,index]){
  return {files:files(folder,side,levels),original:one(record,8192),receiptPin:pin(pinned),
    index:index?one(index,16384):null};
}
function identity(v){
  return [bytes(v.original),v.receiptPin,v.index&&bytes(v.index),
    v.files.map(row=>row.map(b=>b&&bytes(b)))];
}
function save(out,raw,limit){
  offline();
  need(raw.length<=limit,'output size');
  put(out,raw);need(one(out,limit).equals(raw),'readback failed');
}
export function station([task,levels,points,last,agreed,...tail]){
  process.umask(0o077);offline();
  const index=task==='index-a'||task==='index-b',page=task==='page';
  need((index||page||task==='survey')&&tail.length===(index?4:page?9:8),'operation');
  different([points,last,agreed,...tail]);
  const out=(index||page)?tail.pop():null;
  if(out){
    privateDir(dirname(out));
    need(!readdirSync(dirname(out)).includes(out.split('/').at(-1)),'choose a fresh output');
  }
  const program=()=>({points:route(levels,points),latest:pin(last),itinerary:pin(agreed)});
  const plan=program(),side=task==='index-b'?'b':'a';
  const read=()=>index?[load(side,levels,tail)]:[
    load('a',levels,tail.slice(0,4)),load('b',levels,tail.slice(4))];
  const stores=read();
  const serial=(p,v)=>digest([p,v.map(identity)]);
  const expected=serial(plan,stores);
  const unchanged=()=>{
    offline();need(serial(program(),read())===expected,'input changed');
  };
  if(index){
    const [held]=stores;
    const raw=indexFor(plan,side,held.files,held.original,held.receiptPin);
    unchanged();
    save(out,raw,16384);
    return {scope:'PRIVATE_LOCAL_INVENTORY_ONLY',side,selectedNameRequested:false,
      independentCustody:false,eligibleForWitness:false,release:false};
  }
  const [a,b]=stores;
  if(!page){
    const report=losses(plan,a,b);
    unchanged();
    return report;
  }
  const recovery=joint(plan,a,b);
  unchanged();
  const result=render(recovery.read(selection),recovery.blockTimes);
  unchanged();
  save(out,result,2<<20);
  return {...recovery.counts,selectedNameRequested:true};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const result=station(process.argv.slice(2));
    privateResult(result);
    if(result.attemptPossible===false)process.exitCode=3;
  }catch{
    console.error('INCOMPLETE. Keep both original failures. Check the independent pins, inventories, surviving files and private output.');
    process.exitCode=2;
  }
}
