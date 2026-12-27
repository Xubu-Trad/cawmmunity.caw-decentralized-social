// Offline comparison. No write or live release authority. An observer must
// authenticate the old root and the earlier commitment outside this program.
// A remote clock, two scripts or two URLs are not separate custodians.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {closeSync,constants,fstatSync,lstatSync,openSync,readSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {fields,tree} from '../../beacon/header.mjs';
import {verifySepoliaHeader} from '../../../observer/headers.mjs';
import {startCommittee,verifyFinality} from '../../../observer/finality.mjs';
import {proveSlots,word} from '../../../observer/state.mjs';

export const outsidePeers=Object.freeze([
  ['https://checkpoint-sync.sepolia.ethpandaops.io','48995e1b82fa803bfdd47de64f41ec022eb03c22925553e835c6b800401268d4'],
  ['https://beaconstate-sepolia.chainsafe.io','ab2aaa1b3ed523355989d13ff53e8c65cbe874e91642d27e98817ccbc7bebf83'],
  ['https://ethereum-sepolia-beacon-api.publicnode.com','a360235b352bfa335782cf6b1e12f4be5369fdf741828feb1f5c866af29db6d4']
].map(row=>Object.freeze(row)));
const hash=b=>createHash('sha256').update(b).digest('hex');
const decode=b=>parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(b));
const integer=x=>Number.isSafeInteger(x)&&x>0&&x<1e11;
const stamp=n=>1655733600+n*12;
const period=n=>Math.floor(n/8192);
const clock=()=>Math.floor(Date.now()/1000);
const span=8191;
const history='0x0000f90827f1c53a10cb7a02335b175320002935';
const historyCode='0x6e49e66782037c0555897870e29fa5e552daf4719552131a0abce779daec0a5d';
const roots='0x000f3df6d732807ef1319fb7b8bb8522d0beac02';
const rootCode='0xf57acd40259872606d76197ef052f3d35588dadf919ee1f0e3cb9b62d3f4b02c';

// Never pass the reader scripts, device paths or unbounded streams from a
// provider. Refer only to local public proof files in a dedicated directory.
export function readPoint(path) {
  const before=lstatSync(path,{bigint:true});
  assert(before.isFile()&&before.size>0&&before.size<=1048576,'bounded regular file required');
  const fd=openSync(path,constants.O_RDONLY|(constants.O_NOFOLLOW??0)|(constants.O_NONBLOCK??0));
  try{
    const stat=()=>fstatSync(fd,{bigint:true});
    const same=s=>s.isFile()&&s.dev===before.dev&&s.ino===before.ino&&
      s.size===before.size&&s.mtimeNs===before.mtimeNs&&s.ctimeNs===before.ctimeNs;
    assert(same(stat()),'input changed');
    const b=Buffer.alloc(Number(before.size));
    for(let i=0;i<b.length;){
      const n=readSync(fd,b,i,b.length-i,i);
      assert(n>0,'short read');i+=n;
    }
    assert(same(stat())&&same(lstatSync(path,{bigint:true})),'input changed');
    return b;
  }finally{closeSync(fd)}
}

function shape(point,e){
  assert(fields(point,'schema began marked records update observed execution roots blocks end')&&
    point.schema==='caw/sepolia/outside-head/1','unexpected outside record');
  const {began,marked,records,observed,update,end}=point;
  assert([began,marked,observed,end].every(integer)&&began<=marked&&marked<=observed&&observed<=end,'clock order');
  const h=update.data.finalized_header.beacon;
  const root=tree(h),slot=Number(h.slot),sig=Number(update.data.signature_slot);
  assert(integer(slot)&&slot%32===0&&integer(sig)&&began-e>=stamp(slot),'finalized slot');
  assert(observed-e>=stamp(sig),'signature time overlaps clock uncertainty');
  assert(end+e<stamp(slot)+1800,'too old at collection');
  assert(Array.isArray(records)&&records.length===outsidePeers.length,'incomplete origins');
  for(const [i,r] of records.entries()){
    assert(fields(r,'origin pin at value')&&r.origin===outsidePeers[i][0]&&r.pin===outsidePeers[i][1]&&
      integer(r.at)&&began<=r.at&&r.at<=marked,'unexpected origin or ordering');
    const v=r.value;
    assert(v&&['execution_optimistic','finalized'].every(k=>!Object.hasOwn(v,k)||typeof v[k]==='boolean')&&
      v.execution_optimistic!==true&&(i!==2||v.execution_optimistic===false),'optimistic or unknown status');
    const f=v.data.finalized;
    assert(fields(f,'epoch root')&&f.root===root&&f.epoch===String(slot/32),'outside checkpoint conflict');
  }
  return {root,slot,sig,age:end-stamp(slot)};
}

// Both history contracts must bind the earlier checkpoint in the later
// signed state. An empty ring position or skipped slot is INCOMPLETE.
async function ancestry(tip,old,record){
  const ds=tip.finalizedSlot-old.slot,dh=tip.executionBlock-old.height;
  assert(ds>0&&ds<span&&dh>0&&dh<span,'non-increasing or overwritten history');
  const t=stamp(old.slot+1),i=t%span,k=word(old.height%span);
  const a=await proveSlots(tip,()=>record.blocks,history,historyCode,[k]);
  assert(word(a(k))===old.hash,'earlier execution hash disagrees');
  const b=await proveSlots(tip,()=>record.roots,roots,rootCode,[word(i),word(i+span)]);
  assert(b(word(i))===BigInt(t)&&word(b(word(i+span)))===old.root,'earlier beacon timestamp or root disagrees');
}

function verify(pin,start,sample,transitions,e) {
  const {update,execution,observed}=sample;
  return verifyFinality(pin,{bootstrap:start,update,execution,transitions},observed-e);
}

export function timing(first,later,announced,e){
  assert(integer(e)&&e<=120&&integer(announced),'predeclared clock bound');
  const a=shape(first,e),b=shape(later,e);
  assert(first.end+e<announced-e&&announced+e<later.began-e,'announcement time overlaps a collection');
  assert(announced+e<stamp(a.slot)+1800,'announcement was late');
  assert(announced+e<stamp(b.sig),'later signature slot already started at announcement');
  // A sync committee signs the attested header. signature_slot selects the
  // signing period but is not itself the signed message. Require the earlier
  // commitment to precede the attested slot, even within one period.
  const attested=Number(later.update.data.attested_header.beacon.slot);
  assert(integer(attested)&&attested>=b.slot&&attested<b.sig&&announced+e<stamp(attested),
    'attested slot already started or inconsistent');
  assert(b.slot>a.slot&&b.sig>a.sig,'no new signed checkpoint');
  const until=Math.min(stamp(a.slot)+3600,stamp(b.slot)+1800)-e;
  assert(later.end<until,'comparison window closed');
  return {a,b,until};
}

export function usable(now,end,until){
  assert(integer(now)&&integer(end)&&integer(until)&&now>=end&&now<until,'expired or inconsistent clock');
}

// A provider may keep the best update from the first epoch of a period.
// Use it only if the early block really belongs to the later authenticated
// state and commits to the same committee, including its aggregate key.
export async function periodStart(held,prior,initial,firstStart,after,before,e){
  assert(fields(held,'schema began at roots start step begin end execution blocks')&&
    held.schema==='caw/sepolia/reopen-period/1','full period proof required');
  const {began,at,start,step,begin,end,execution}=held;
  assert([after,began,at,begin,end,before,e].every(integer)&&e<=120&&after<=began&&began<=at&&at<=begin&&begin<=end&&
    end+e<before-e&&end+e<stamp(prior.finalizedSlot)+1800,'period proof order or age');
  const header=start.data.header;
  const slot=Number(header.beacon.slot),root=tree(header.beacon);
  assert(slot===period(prior.finalizedSlot)*8192&&slot<prior.finalizedSlot,'not the occupied period start');
  assert(period(Number(initial.data.header.beacon.slot))===period(slot),'old committee period');
  assert.equal(startCommittee(prior.finalizedBeaconRoot,firstStart).base,prior.finalizedSlot,'earlier observed start');
  assert.deepEqual(start.data.current_sync_committee,initial.data.current_sync_committee,'old committee differs');
  assert.deepEqual(start.data.current_sync_committee,firstStart.data.current_sync_committee,'retained committee differs');
  const h=verifySepoliaHeader(execution,{now:end,hash:header.execution_block_hash,maxAgeSeconds:98304,maxFutureSeconds:0});
  assert(h.timestamp<stamp(slot),'period execution time');
  await ancestry(prior,{slot,root,height:h.number,hash:h.hash},held);
  assert(tree(step.data.finalized_header.beacon)===root&&step.data.finalized_header.execution_block_hash===h.hash,
    'transition is not finalized at the proven boundary');
  const opened=startCommittee(root,start);
  const {rotation}=opened.advance(step,at-e);
  assert(rotation.finalizedSlot===slot&&rotation.finalizedRoot===root&&rotation.signatureSlot<prior.signatureSlot,
    'not the earlier signed transition');
  return {slot,root,execution:h.number,executionHash:h.hash,rotation,bothHistoryContractsChecked:true};
}

// This reads only the first file and independently supplied predecessor.
// The network collector can check this state before asking for a period proof.
export async function firstPoint({error,olderRoot,olderHeight,olderStart,pin,firstBytes}){
  assert(integer(error)&&error<=120,'predeclared clock bound');
  assert(integer(olderHeight)&&typeof olderRoot==='string'&&/^0x[0-9a-f]{64}$/.test(olderRoot),'retained anchor');
  assert(typeof pin==='string'&&/^[0-9a-f]{64}$/.test(pin)&&hash(firstBytes)===pin,'outside fingerprint');
  const first=decode(firstBytes),material=decode(olderStart);
  const initial=material.schema==='caw-sepolia-history/1'?material.bootstrap:material;
  const a=shape(first,error);
  const previous=startCommittee(olderRoot,initial);
  const old={slot:previous.base,root:olderRoot,hash:initial.data.header.execution_block_hash,height:olderHeight};
  assert(old.slot%32===0&&old.slot<a.slot&&a.slot-old.slot<span&&previous.period===period(a.slot),'ineligible previous checkpoint');
  const prior=verify(olderRoot,initial,first,[],error);
  assert(prior.finalizedBeaconRoot===a.root&&prior.finalizedSlot===a.slot,'first signed root');
  await ancestry(prior,old,first);
  return {a,old,prior,initial,first};
}

export async function compare({mode,error,olderRoot,olderHeight,olderStart,pin,announced,firstBytes,startBytes,laterBytes,expectedRoot,stepBytes}){
  assert(mode==='historical'||mode==='current','choose historical or current');
  const began=clock();
  const {old,prior,initial,first}=await firstPoint({error,olderRoot,olderHeight,olderStart,pin,firstBytes});
  const later=decode(laterBytes);
  const start=decode(startBytes);
  const {a,b,until}=timing(first,later,announced,error);
  assert(expectedRoot===b.root,'unexpected end root');
  assert(later.end<=began,'future observation');
  if(mode==='current')usable(began,later.end,until);
  assert(startCommittee(a.root,start).base===a.slot&&start.data.header.execution_block_hash===prior.executionHash,'new bootstrap');
  let steps=[],active=start,activeRoot=a.root;
  let periodProof=null;
  const count=period(b.slot)-period(a.slot);
  assert((count===0||count===1)&&(count===1)===!!stepBytes,'missing or extra transition');
  if(count){
    const held=decode(stepBytes);
    if(Array.isArray(held)){
      assert(held.length===1,'one full transition required');
      steps=held;
    }else{
      // Reconstruct the period's first bootstrap from prior signed state.
      // Both routes must retain exactly that committee. Never give a reader
      // permission to accept a transition earlier than its input bootstrap.
      const audited=await periodStart(held,prior,initial,start,first.end,later.began,error);
      active=held.start;
      activeRoot=audited.root;
      periodProof=audited;
      steps=[held.step];
    }
  }
  const next=verify(activeRoot,active,later,steps,error);
  if(!periodProof){
    const direct=verify(olderRoot,initial,later,steps,error);
    for(const k of ['executionHash','executionBlock','stateRoot','finalizedSlot','finalizedBeaconRoot','signatureSlot']){
      assert(next[k]===direct[k],'old and reopened routes differ');
    }
  }
  assert(next.finalizedBeaconRoot===b.root&&next.finalizedSlot===b.slot,'later signed root');
  await ancestry(next,{slot:a.slot,height:prior.executionBlock,hash:prior.executionHash,root:a.root},later);
  const checkedAt=mode==='current'?clock():null;
  if(mode==='current')usable(checkedAt,began,until);
  const view=(h,n)=>({root:h.root,slot:h.slot,signature:h.sig,ageAtCapture:h.age,participants:n.participants,
    height:n.executionBlock,hash:n.executionHash,stateRoot:n.stateRoot});
  return {schema:'caw/sepolia/outside-return/1',scope:mode==='current'?'TIMELY_RELATIVE_CHECK_ONLY':'HISTORICAL_ONLY',
    network:11155111,uncertaintySeconds:error,previous:old,first:view(a,prior),later:view(b,next),
    firstDigest:pin,firstEnded:first.end,announcement:announced,laterBegan:later.began,laterEnded:later.end,
    secondsBeforeNextSignature:stamp(b.sig)-announced-error,
    latestUseExclusive:until,checkedAt,rotations:next.rotations,
    reusedProvedPeriodStart:periodProof,reopenedAgainstPriorAndFirst:!periodProof,historyContractsVerifiedAtBothStops:true,
    additionalIndependentConfirmations:0,initialTrustEstablished:false,independentCustody:false,
    timestampAuthenticated:false,offlineProofOfTLS:false,releaseEnabled:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const args=process.argv.slice(2);
    assert(args.length===11||args.length===12,'see OUTSIDE-RETURN.md');
    const [mode,err,olderRoot,height,base,pin,at,first,start,later,expectedRoot,step]=args;
    assert([err,height,at].every(x=>/^[1-9][0-9]{0,10}$/.test(x)),'unsigned decimal fields');
    // CLI locals must come from a trusted operator. Do not execute code in a record.
    const result=await compare({mode,error:Number(err),olderRoot,olderHeight:Number(height),olderStart:readPoint(base),
      pin,announced:Number(at),firstBytes:readPoint(first),startBytes:readPoint(start),laterBytes:readPoint(later),
      expectedRoot,stepBytes:step?readPoint(step):null});
    console.log(JSON.stringify(result,null,2));
  }catch(e){
    const why=e.code==='ERR_ASSERTION'||/^Sepolia light client:/.test(e.message)?e.message.split('\n')[0]:'check inputs, signatures and proofs';
    console.error('INCOMPLETE. '+why.slice(0,96));process.exitCode=2;
  }
}
