// Compare at each station without accepting an earlier success report.
// Only the two original pre-cutoff references are needed in the first two
// steps. All material is held locally. This module makes no RPC calls.
import assert from 'node:assert/strict';
import {dirname,isAbsolute} from 'node:path';
import {readFileSync,openSync,fsyncSync,closeSync,lstatSync,realpathSync,constants} from 'node:fs';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {hash,encode,open,store,clock,digest,beacon} from './collect.mjs';
import {earlierStarts,outsideStarts} from './separate-starts.mjs';
import {guest,origins,record,restarted,prepared,expectation,compared,finishCold} from './cold-origins.mjs';

const id=x=>hash(encode(x));
const flags={publicTransactions:false,initialTrustEstablished:false,operatorIdentityVerified:false,
  independentCustody:false,builderOutageProved:false,release:false,signingEnabled:false};
function keep(path,record,step){
  const raw=encode(record);
  assert(raw.length<=4096,'station size');
  const folder=dirname(path),info=lstatSync(folder);
  assert(isAbsolute(path)&&info.isDirectory()&&realpathSync(folder)===folder&&
    info.uid===process.getuid()&&(info.mode&0o077)===0,'private absolute output directory');
  const dir=openSync(folder,constants.O_RDONLY|constants.O_DIRECTORY|constants.O_NOFOLLOW);
  let pin;
  try{pin=store(path,raw);fsyncSync(dir)}finally{closeSync(dir)}
  assert.equal(pin,id(record));
  assert.deepEqual(open(path,pin,4096),record,'station readback failed');
  return {step,scope:'PRIVATE_RECEIPT_ONLY',sha256:pin,...flags};
}
const offline=()=>assert(process.platform==='linux'&&
  Object.values(networkInterfaces()).flat().every(i=>i.internal),'isolated Linux station only');
function unique(args){
  const pins=args.filter((_,i)=>i%2===1);
  assert(args.length===2*pins.length&&pins.every(digest)&&new Set(pins).size===pins.length,
    'independent retained digests');
  return pins;
}
function priorSet(args,error,now,live){
  const get=(j,k)=>open(args[j],args[j+1],k);
  const p=get(0,16384);
  const rows=[2,6].map((j,i)=>{
    const peer=get(j,1024),prior=get(j+2,1048576);
    assert(id(peer)===args[j+1]&&id(prior)===args[j+3],'original packet encoding');
    return {peer,prior,local:true,error,received:p['ab'[i]].received};
  });
  assert.equal(id(p),args[1],'original policy encoding');
  const context=origins(p,rows,error,now,live);
  earlierStarts(p,rows,error,now,live);
  return context;
}
const pair=data=>[0,2].map(j=>{
  const r=open(data[j],data[j+1],4096);
  assert.equal(id(r),data[j+1],'different private bytes');return r;
});
const current=o=>guest(o.roster,readFileSync('/proc/sys/kernel/random/boot_id','utf8'));
export function cold(args){return examine(args)}
export async function beforeArchive(a,began){
  assert(a.mode==='cold-starts'&&Number.isSafeInteger(began)&&began>0);
  return examine([a.live?'current':'historical',String(a.error),...a.data,
    String(a.expected.slot),a.expected.root],began);
}
async function examine(args,priorClock=null){
  offline();
  const start=clock();
  const [op,margin,...details]=args;
  const error=Number(margin);
  const live=op!=='historical';
  const early=/^(record|restart)-[ab]$/.test(op),local=/^confirm-[ab]$/.test(op);
  const step=op.slice(0,-2),side=op.at(-1);
  assert((early||local||op==='current'||op==='historical')&&
    /^[1-9][0-9]?$/.test(margin)&&error<=60,'operation or clock error');
  const save=early||local?details.pop():null;
  const root=early?null:details.pop(),slot=early?null:details.pop();
  assert(early||(/^[1-9][0-9]{0,9}$/.test(slot)&&beacon(root)),'exact target syntax');
  const expected=early?null:{slot:Number(slot),root};
  assert(details.length===(early?(step==='record'?10:14):local?32:36),'ordered station arguments');
  unique(details);
  const first=early?details.slice(0,10):[...details.slice(0,6),...details.slice(10,14)];
  const cards=details.slice(early?10:24);
  const origin=priorSet(first,error,start,live);
  const now=()=>{
    const end=clock();
    assert(end>=start&&(!live||end<origin.priorExpiry),'clock or retained expiry');
    return end;
  };
  if(early&&step==='record')return keep(save,record(origin,side,current(origin),now()),op);
  const arrivals=pair(cards);
  if(early)return keep(save,restarted(origin,arrivals,side,current(origin),now()),op);
  const restarts=pair(cards.slice(4));
  const data=details.slice(0,24);
  // Reject wrong boots and any substituted expected target before opening
  // the signed updates. Recompute the reservation in the full reader below.
  const lock=open(data[18],data[19],16384);
  prepared(origin,arrivals,restarts,lock.cut);
  assert(expected.slot===lock.holds[0].point.finalized&&
    expected.root===lock.holds[0].point.signedRoot,'independent target');
  if(local)assert.equal(current(origin),restarts[side==='a'?0:1].boot,'wrong station');
  const returned=await outsideStarts(data,error,now(),live);
  offline();
  const t=expectation(origin,arrivals,restarts,returned,unique(data),expected);
  if(local)return keep(save,compared(t,side,current(origin),now()),op);
  const confirmations=pair(cards.slice(8));
  const report=finishCold(t,confirmations,now(),live);
  if(priorClock!==null){
    const at=Math.max(...confirmations.map(r=>r.at));
    assert(at<=priorClock&&priorClock<=start,'station confirmations must predate this comparison');
    // The archive must be newer than both comparisons, not just newer
    // than the final two updates. Reuse the original exclusive expiry.
    return {...returned,mode:'cold-starts',at,confirmed:report.confirmation,
      returnedAt:returned.at,comparedAt:confirmations.map(r=>r.at)};
  }
  const {paths,tip,point,cut}=returned;
  return {...report,paths,cut,execution:tip.height,hash:tip.hash,stateRoot:tip.stateRoot,
    startingSlot:point.slot,startingRoot:point.root,marginSeconds:error,network:11155111,
    archiveRequests:0,publicTransactions:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  process.umask(0o077);
  cold(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(()=>{
    console.error('INCOMPLETE. Preserve both starts, station receipts, clock limits, proof inputs and dissent.');
    process.exitCode=2;
  });
}
