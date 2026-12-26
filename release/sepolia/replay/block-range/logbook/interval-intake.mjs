// Per-interval, resumable local RPC intake. Installation runs separately,
// without a listener. The reader can then leave all scratch space behind.
import {networkInterfaces} from 'node:os';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {openSync,closeSync,fsyncSync,constants,lstatSync,mkdirSync,renameSync} from 'node:fs';
import {need} from '../state/trie.mjs';
import {privateResult} from '../state/state.mjs';
import {anchor,one,pin,names,settings,digest,privateDir,put,openParts} from './range-reader.mjs';
import {capture} from './range-capture.mjs';
import {storeLocation} from './private-files.mjs';
import {levelsOf,exact,different} from './segment-files.mjs';
import {inputPin,validatePlan,routeFor} from './interval-route.mjs';

function sync(dir){
  const fd=openSync(dir,constants.O_DIRECTORY|constants.O_RDONLY|constants.O_NOFOLLOW);
  try{fsyncSync(fd)}finally{closeSync(fd)}
}
function match(folder,files){
  const copy=openParts(folder);
  need(copy.every((raw,i)=>raw.equals(files[i])),'changed readback');
}

export async function intake([mode,style,levels,pins,last,raw,cache,target,...extra]){
  process.umask(0o077);
  const save=mode==='install';
  need(process.platform==='linux'&&(save?style==='offline'&&!extra.length&&
      Object.values(networkInterfaces()).flat().every(i=>i.internal):
    (mode==='start'||mode==='resume')&&['block','single'].includes(style)&&extra.length===1&&
      typeof extra[0]==='string'&&/^[1-9][0-9]{3,4}$/.test(extra[0])&&+extra[0]>=1024&&+extra[0]<=65535),
    'explicit local capture or isolated installation');
  const cuts=levelsOf(levels),index=cuts.indexOf(target);
  need(index>=0,'unexpected height');
  different([pins,last,raw,cache]);
  const parent=join(pins,'parent'),programs=join(pins,'roles.json');
  const place=join(cache,target),dest=join(raw,target);
  const read=()=>{
    privateDir(cache);
    exact(raw,cuts.slice(0,index));
    exact(pins,['parent','roles.json',...cuts.flatMap(n=>[n+'.round',n+'.ref'])]);
    const latest=pin(last);
    const points=cuts.map(n=>({settings:settings(n,parent,programs),round:pin(join(pins,n+'.round')),
      reference:pin(join(pins,n+'.ref'))}));
    const plan=validatePlan(points,latest);
    let size=0;
    const past=cuts.slice(0,index).map(n=>{
      const held=openParts(join(raw,n));
      for(const file of held)size+=file.length;
      need(size<=64<<20,'prior budget');
      return held;
    });
    return {points,latest,past,plan};
  };
  const {points,latest,past,plan}=read();
  const prior=routeFor(points,latest,past);
  const bind=create=>{
    storeLocation(cache,Buffer.from(plan+'\n'),create&&index===0);
    storeLocation(join(cache,'.prior-'+target),Buffer.from(prior.id+'\n'),create);
  };
  // Reject a different plan or a reordered earlier disk before any retry.
  // These local markers do not authenticate the outside pins.
  bind(mode==='start');
  const stable=()=>{
    bind(false);
    const {points,latest,past}=read();
    need(inputPin(points,latest,past)===prior.id,'changed plan or installed interval');
  };
  if(!save){
    const report=await capture([mode,style,target,parent,programs,place,extra[0]],prior);
    stable();
    return report;
  }
  privateDir(place);
  const full=openParts(join(place,'ordinary'));
  const {tip}=anchor(prior.settings,full[1],full[3]);
  const opts={...prior.settings,tip};
  prior.confirm(opts);
  const check=()=>need(pin(join(place,'.scope'))===digest(['caw/range-extension/1',opts,prior.id]),
    'capture belongs to a different prefix or point');
  check();
  const {held,summary}=prior.inspect(full,prior.settings);
  // Keep incomplete scratch outside the reader root. The final rename is on
  // one filesystem, under a trusted owner, with no concurrent writer.
  const scratch=join(cache,'.band-'+randomUUID());
  mkdirSync(scratch,{mode:0o700});
  names.forEach((n,i)=>put(join(scratch,n),held[i]));
  match(scratch,held);
  sync(scratch);
  stable();
  check();
  match(join(place,'ordinary'),full);
  need(!lstatSync(dest,{throwIfNoEntry:false}),'refuse replacement');
  renameSync(scratch,dest);
  sync(raw);sync(cache);
  match(dest,held);
  return {...summary,scope:'LOCAL_INTERVAL_INSTALLED',retainedReceiptRequired:true};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  intake(process.argv.slice(2)).then(privateResult).catch(()=>{
    console.error('INCOMPLETE. Check the interval, outside points, private inputs and installation mode. Preserve the failed run.');
    process.exitCode=2;
  });
