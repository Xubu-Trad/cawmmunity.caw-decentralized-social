// An independently pinned execution header supplies two routes back to
// the same beacon checkpoint. Neither route authenticates the caller's pin.
import assert from 'node:assert/strict';
import {fields,tree} from '../../beacon/header.mjs';
import {verifySepoliaHeader} from '../../../observer/headers.mjs';
import {proveSlots,word} from '../../../observer/state.mjs';
import {beacon,digest,stamp} from './collect.mjs';

const code='0xf57acd40259872606d76197ef052f3d35588dadf919ee1f0e3cb9b62d3f4b02c';
const roots='0x000f3df6d732807ef1319fb7b8bb8522d0beac02';
const positive=n=>Number.isSafeInteger(n)&&n>0;
const period=n=>Math.floor(n/8192);

export function boundary(block,expected,when){
  assert(beacon(expected)&&positive(when),'outside execution reference');
  const h=verifySepoliaHeader(block,{hash:expected,now:when,maxAgeSeconds:3600,maxFutureSeconds:0});
  const executionSlot=(h.timestamp-stamp(0))/12;
  const finalized=executionSlot+1,slot=finalized-64;
  assert(h.profile==='amsterdam-23'&&positive(executionSlot)&&BigInt(block.slotNumber)===BigInt(executionSlot)&&
    finalized%32===0&&beacon(block.parentBeaconBlockRoot),'unsupported execution boundary');
  const expires=stamp(slot)+3600;
  assert(when>=stamp(finalized)&&when<expires,'outside root window');
  return {slot,finalized,executionSlot,number:h.number,hash:h.hash,stateRoot:h.stateRoot,
    executionParent:block.parentBeaconBlockRoot,expires};
}

// The first two headers are tied from above by the outside consensus pin.
// Independently descend from the parent committed inside the execution RLP.
// Never infer beacon ancestry from slot arithmetic, including across skips.
export async function backtrack(block,expected,tipRoot,path,proof,when){
  const h=boundary(block,expected,when);
  assert(fields(path,'schema network headers')&&path.schema==='caw/sepolia/beacon-lineage/1'&&
    path.network===11155111&&Array.isArray(path.headers)&&path.headers.length>=3&&
    path.headers.length<=65&&beacon(tipRoot),'bounded parent path');
  const [tip,child,...older]=path.headers;
  assert(tree(tip)===tipRoot&&Number(tip.slot)===h.finalized&&Number(child.slot)===h.executionSlot&&
    tree(child)===tip.parent_root&&child.parent_root===h.executionParent,'execution / consensus fork');
  let root=h.executionParent,previous=h.executionSlot;
  for(const header of older){
    const n=Number(header.slot);
    assert(positive(n)&&n>=h.slot&&n<previous&&tree(header)===root,'parent conflict');
    previous=n;
    if(n!==h.slot)root=header.parent_root;
  }
  assert(previous===h.slot&&older.at(-1).slot===String(h.slot),'missing checkpoint');
  // The ring is indexed by the successor timestamp. Match the existing
  // two-epoch profile, which specifically requires slot + 1 to be occupied.
  const successor=path.headers.at(-2);
  assert(Number(successor.slot)===h.slot+1&&successor.parent_root===root,'unavailable successor');
  const time=stamp(h.slot+1),i=time%8191;
  const read=await proveSlots({stateRoot:h.stateRoot,executionHash:h.hash},
    async()=>proof,roots,code,[word(i),word(i+8191)]);
  assert(read(word(i))===BigInt(time)&&word(read(word(i+8191)))===root,'storage or timestamp mismatch');
  return {...h,root,tipRoot,fromExecution:older.length-1,links:path.headers.length-1,
    skippedSlots:65-path.headers.length};
}

export function reservation(block,expected,prior,custody,at,error){
  assert(digest(prior)&&digest(custody)&&positive(error)&&error<=60&&
    new Set([prior,custody,expected.slice(2)]).size===3,'separate custody and earlier pins');
  const h=boundary(block,expected,at);
  assert(at-error>=stamp(h.finalized)&&at+error<h.expires,'outside interval');
  return {schema:'caw/sepolia/outside-execution/1',network:11155111,prior,custody,at,error,
    ...h,finalityProved:false,independentCustody:false,initialTrustEstablished:false};
}

export function checkTiming(held,old,newer,now){
  const e=held.error;
  assert([held.at,held.expires,old.checkedAt,newer.began,newer.at,now,e].every(positive)&&
    e<=60&&held.at-e>old.checkedAt+e&&held.at+e<newer.began-e&&
    newer.began-held.at<=120&&newer.at>=newer.began&&newer.at<=now&&
    held.slot>old.head.signedSlot&&held.number>old.head.height&&now+e<held.expires,
    'stale, overlapping or regressing observation');
}

// Only called after a full, newly computed joined result, with two outside
// observations. No CLI accepts a saved summary as evidence of this step.
export function bind(held,recovered,report,receipt,now){
  const p=receipt.point;
  assert(report.schema==='caw/sepolia/peer-veto/1'&&report.network===11155111&&
    report.scope==='RECENT_RELATIVE_TO_CALLER_PINS'&&report.observerInputs===2&&
    report.earlierCommitteeReplayed===true&&report.earlierRootInLaterState===true&&
    report.earlierSignedRootAndExecutionProved===true&&report.longHistoryRechecked===true&&
    report.previous===held.prior&&report.continuity.prior===held.prior,'full observers and prior');
  for(const k of ['slot','finalized','number','hash','stateRoot','executionSlot','executionParent','expires'])
    assert.equal(held[k],recovered[k],'previously retained execution reference');
  assert(p.slot===held.slot&&p.root===recovered.root&&p.height===held.number&&
    p.hash===held.hash&&p.stateRoot===held.stateRoot&&p.finalized===held.finalized&&
    p.expires===held.expires&&report.expires===held.expires&&
    report.firstLinks===recovered.links&&report.freshStart===held.slot&&
    report.firstSignedRoot===recovered.tipRoot&&report.firstSignedSlot===held.finalized&&
    report.height===held.number&&report.execution===held.hash,'different recovered checkpoint');
  assert(positive(report.laterSlot)&&report.laterSlot>held.finalized&&
    receipt.head.signedSlot===report.laterSlot&&receipt.head.head===report.laterExecution&&
    receipt.latest.checkpoint===report.nextCheckpoint&&receipt.checkpoints===report.checkpoints&&
    positive(report.signatureSlot)&&positive(report.earlierSlot)&&
    report.signatureSlot>held.finalized&&report.earlierSlot<held.slot&&
    report.rotations===period(report.signatureSlot)-period(report.earlierSlot)&&
    positive(report.checkedAt)&&positive(now)&&now>=report.checkedAt&&now+held.error<held.expires&&
    report.remainingWithMargin===held.expires-report.checkedAt-held.error,'rotation or expiration');
  return {scope:'CURRENT_RELATIVE_TO_CALLER_PINS',network:11155111,
    slot:held.slot,root:recovered.root,execution:held.hash,height:held.number,
    executionPathLinks:recovered.fromExecution,consensusPathLinks:recovered.links,
    skippedSlots:recovered.skippedSlots,storageMatched:true,previous:held.prior,
    earlierCommitteeRotations:report.rotations,checkedAt:now,expires:held.expires,
    secondsRemaining:held.expires-now-held.error,independentOperationProved:false,
    independentCustody:false,externalClockProved:false,initialTrustEstablished:false,
    publicTransactions:false,signingEnabled:false};
}
