// Two separately retained checkpoints, four EL/CL observations and two
// different signed returns. Offline comparison. No signing or keys.
import assert from 'node:assert/strict';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {clock,digest,encode,hash,open,store,stamp} from './collect.mjs';
import {direct,second} from './cold-holder.mjs';
import {pair,viaGeth,verify} from './advance-held.mjs';
import {localReader,material} from './advance-fetch.mjs';
import {retained,reservation,packet,intersection} from './separate-policy.mjs';

const offline=()=>assert(Object.values(networkInterfaces()).flat().every(i=>i.internal),'offline only');
const id=x=>hash(encode(x));
const flags={initialTrustEstablished:false,independentCustody:false,operatorIdentityVerified:false,
  clockAuthenticated:false,builderOutageProved:false,signingEnabled:false,fundedDeployment:false,
  publicTransactions:false};
function save(path,value){
  const bytes=encode(value);
  assert(bytes.length<=1048576,'file limit');
  return store(path,bytes);
}

// All pairings are exact, pre-committed file hashes. Reject a stale,
// substituted or reused host input before accessing either signed return.
function inputs(args,count,error){
  const pins=args.filter((_,i)=>i%2);
  assert(args.length===count&&pins.every(digest)&&new Set(pins).size===pins.length,'outside pins');
  const read=(i,n=1048576)=>open(args[i],args[i+1],n);
  const policy=read(0,16384);
  const rows=[2,10].map((i,n)=>{
    const peer=read(i,1024),prior=read(i+2);
    assert(id(peer)===args[i+1]&&id(prior)===args[i+3],'use original retained bytes');
    return {peer,prior,left:read(i+4,524288),right:read(i+6,524288),error,local:true,
      received:policy['ab'[n]].received};
  });
  return {policy,rows,read};
}
// Check the old bootstraps even before there is a new target to query.
export function earlierStarts(policy,rows,error,began,live){
  const priorLimit=retained(policy,rows,error,began,live);
  for(const c of rows){
    const {peer,prior}=c;
    const old=direct(peer,prior.bootstrap,prior.early,prior.transitions);
    assert(old.slot===peer.finalized&&old.root===peer.signedRoot&&
      old.height===peer.height&&old.hash===peer.hash&&
      stamp(old.signatureSlot)<=prior.early.at,'incorrect earlier start');
    second(peer,prior.bootstrap,prior.early,prior.transitions,old,error);
  }
  return priorLimit;
}
async function stations(policy,rows,error,began,live){
  earlierStarts(policy,rows,error,began,live);
  const results=[];
  for(const c of rows){
    const point=await pair(c,began,live);
    viaGeth(c.peer,c.left,c.right,point,true);
    results.push(point);
  }
  assert(clock()>=began,'clock regression');
  return results;
}
async function recheck(data,count,error,began,live){
  const {policy,rows,read}=inputs(data,count,error);
  const lock=read(18,16384);
  const points=await stations(policy,rows,error,began,live);
  assert.deepEqual(lock,reservation(policy,rows,points,error,lock.cut,lock.at,began,live),
    'lost or changed joint reservation');
  assert(clock()>=began&&(!live||clock()<lock.expires),'reopen too late');
  return {read,rows,points,lock};
}
export async function outsideStarts(data,error,began,live){
  offline();
  const {read,rows,lock}=await recheck(data,24,error,began,live);
  const packets=[read(20),read(22)];
  const signatures=packets.map((r,i)=>packet(lock,'ab'[i],r,began,live));
  assert(signatures[0]!==signatures[1],'same signed observation twice');
  const results=[];
  for(const [i,c] of rows.entries()){
    results.push(await verify({...c,seal:lock.holds[i],next:packets[i].next},live));
  }
  const result=intersection(lock,packets,results,began,clock(),live);
  return {...result,cut:lock.cut,reserved:lock.at};
}
export async function run(args){
  const [op,e,...data]=args;
  const error=Number(e),began=clock();
  assert(/^[1-9][0-9]?$/.test(e)&&error<=60,'clock uncertainty');
  if(op==='prepare'){
    offline();
    const out=data.pop(),cut=data.pop();
    assert(/^[1-9][0-9]{9}$/.test(cut),'independently witnessed cutoff time');
    const {policy,rows}=inputs(data,18,error);
    const points=await stations(policy,rows,error,began,true);
    const at=clock(),lock=reservation(policy,rows,points,error,Number(cut),at,at,true);
    assert(at>=began,'clock regression');
    return {scope:'PENDING_BOTH_SIGNED_RETURNS',reserved:at,expiresExclusive:lock.expires,
      sha256:save(out,lock),...flags};
  }
  if(op==='return-a'||op==='return-b'){
    const out=data.pop(),port=data.pop(),side=op.at(-1),i=side==='a'?0:1;
    const {lock,rows,points}=await recheck(data,20,error,began,true);
    const c=rows[i],start=clock();
    assert(start>=began&&start>lock.at+2*error&&start<lock.expires,'outside reservation');
    const next=await material(c.peer,points[i],c.left.head,localReader(port));
    const raw={schema:'caw/sepolia/return/1',side,reservation:id(lock),began:start,next};
    const sig=packet(lock,side,raw,clock(),true);
    const verified=await verify({...c,seal:lock.holds[i],next},true);
    const at=clock();
    assert(at>=verified.report.checkedAt&&at<lock.expires,'late proof');
    return {scope:'ONE_RETURN_ONLY',side,signatureSlot:sig,sha256:save(out,raw),...flags};
  }
  assert(op==='current'||op==='historical','explicit offline comparison');
  const live=op==='current';
  const {point,tip,paths,first,at,cut,reserved}=await outsideStarts(data,error,began,live);
  const end=clock();
  assert(end>=began&&(!live||end<point.expires),'late comparison');
  return {schema:'caw/sepolia/separate-replay/1',network:11155111,
    scope:live?'TIMELY_RELATIVE_TO_TWO_HELD_STARTS':'HISTORICAL_ONLY',
    paths,reportedCutoff:cut,firstObservation:first,reserved,finalReturn:at,
    slot:point.slot,root:point.root,finalized:tip.slot,signedRoot:tip.root,
    execution:tip.height,hash:tip.hash,stateRoot:tip.stateRoot,readersAgree:true,
    independentClockErrorAssumed:error,startingAgeAtReturn:at-stamp(point.slot),
    finalityAgeAtReturn:at-stamp(tip.slot),checkedAt:live?end:null,
    finalityAgeNow:live?end-stamp(tip.slot):null,expiresExclusive:point.expires,
    currentArchiveRequests:0,...flags};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  process.umask(0o077);
  run(process.argv.slice(2)).then(value=>console.log(JSON.stringify(value,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check both retained starts, custody, separate returns, UTC and reader prerequisites.');
    process.exitCode=2;
  });
}
