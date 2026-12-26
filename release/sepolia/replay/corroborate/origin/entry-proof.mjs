// The human participants authenticate the two records and the control map
// outside this program. No endpoint, machine or author is trusted by count.
import assert from 'node:assert/strict';
import {tree,fields} from '../../beacon/header.mjs';
import {word,proveSlots} from '../../../observer/state.mjs';
import {stamp,digest,hash,encode,beacon} from './collect.mjs';
import {inspect} from './operator.mjs';
import {boundary} from './execution-paths.mjs';
import {reserve} from './advance-first.mjs';
import {direct,second} from './cold-holder.mjs';

const roots='0x000f3df6d732807ef1319fb7b8bb8522d0beac02';
const code='0xf57acd40259872606d76197ef052f3d35588dadf919ee1f0e3cb9b62d3f4b02c';
const fingerprint=x=>hash(encode(x));
const natural=x=>Number.isSafeInteger(x)&&x>0;
const clockLimit=(slot,finalized,error)=>Math.min(stamp(slot)+3600,stamp(finalized)+1800)-error;
const values=x=>Array.isArray(x)&&x.length>=1&&x.length<=32&&x.every(digest)&&new Set(x).size===x.length;

// Controls are jointly assigned opaque IDs for operators and dependencies.
// Multiple machines under the same control must use the same ID. Repeating
// one ID in different roles is a failure. Invented IDs prove nothing.
export function provenance(p,live){
  assert(fields(p,'schema network purpose at excluded a b')&&p.schema==='caw/sepolia/entry-policy/1'&&
    p.network===11155111&&natural(p.at)&&typeof live==='boolean'&&
    (p.purpose==='local'||(!live&&p.purpose==='example'))&&values(p.excluded),'outside policy');
  const common=new Set(p.excluded);
  for(const row of [p.a,p.b]){
    assert(fields(row,'method received record controls')&&['genesis','held-checkpoint'].includes(row.method)&&
      natural(row.received)&&row.received<=p.at&&digest(row.record)&&values(row.controls)&&
      !row.controls.includes(row.record),'operator history required');
    for(const tag of [row.record,...row.controls]){
      assert(!common.has(tag),'shared operator, bootstrap or archive control');
      common.add(tag);
    }
  }
  return fingerprint(p);
}
export function query(head,at){
  const block=boundary(head,head.hash,at);
  const time=stamp(block.slot+1),i=time%8191;
  const keys=[word(i),word(i+8191)];
  return {block,time,keys,params:[roots,keys,{blockHash:block.hash,requireCanonical:true}]};
}
export async function observation(policy,row,side,now,live,error){
  const id=provenance(policy,live);
  assert(fields(row,'schema network policy side began at head proof client')&&
    ['a','b'].includes(side)&&row.side===side&&row.network===11155111&&
    row.schema==='caw/sepolia/entry-observation/1'&&row.policy===id,'wrong station');
  const {began,at,client,head,proof}=row;
  assert([began,at,now,error].every(natural)&&error<=60&&
    policy.at+error<began-error&&began<=client.began&&client.at<=at&&at<=now&&
    at-began<=90,'station clock');
  const {start,tip}=inspect(client,now,!live);
  const {block,time,keys}=query(head,began);
  const {slot,finalized,number:height,hash:parent,stateRoot}=block;
  const expires=clockLimit(slot,finalized,error);
  assert(start.slot===slot&&tip.slot===finalized&&began-error>=stamp(finalized)&&
    at<expires&&(!live||now<expires),'stale or inconsistent execution height');
  const state=await proveSlots({stateRoot,executionHash:parent},async()=>proof,roots,code,keys);
  const root=word(state(keys[1]));
  assert.equal(state(keys[0]),BigInt(time),'wrong beacon ring timestamp');
  assert(beacon(root)&&root===start.root,'execution proof conflicts with client');
  return {slot,root,finalized,signedRoot:tip.root,height,hash:parent,stateRoot,expires};
}

// Pinned observations precede any light-client proof request or archive read.
// Reserve both full records, including the execution responses.
export async function freeze(policy,a,b,error,at,now,live){
  const left=await observation(policy,a,'a',now,live,error);
  const right=await observation(policy,b,'b',now,live,error);
  assert.deepEqual(left,right,'two local histories disagree');
  const pa=fingerprint(a),pb=fingerprint(b);
  const held=reserve(a.client,pa,b.client,pb,error,at,now,live);
  assert(at<left.expires&&Math.max(a.at,b.at)+error<at-error,'late or uncertain reservation');
  return {schema:'caw/sepolia/entry-reservation/1',policy:a.policy,held,point:left};
}

export function checkOrder(lock,proof,now,live){
  const {held,point}=lock;
  assert(fields(proof,'schema lock began start frame transitions')&&
    proof.schema==='caw/sepolia/entry-finality/1'&&proof.lock===fingerprint(lock)&&
    fields(proof.frame,'at tip execution')&&Array.isArray(proof.transitions)&&proof.transitions.length<=1,
    'source was not reserved');
  const {began,frame}=proof;
  assert(typeof live==='boolean'&&[began,frame.at,now].every(natural)&&
    held.at+held.error<began-held.error&&began<=frame.at&&frame.at<=now&&
    frame.at-began<=90&&frame.at<point.expires&&(!live||now<point.expires),
    'signed data too early, late or stale');
  const begin=proof.start.data.header.beacon;
  const last=frame.tip.data.finalized_header.beacon;
  assert(tree(begin)===point.root&&tree(last)===point.signedRoot&&
    Number(begin.slot)===point.slot&&Number(last.slot)===point.finalized&&
    frame.execution.hash===point.hash&&frame.execution.stateRoot===point.stateRoot,
    'substituted header or execution');
}

// These are raw records, never a prior success summary.
export async function verifyEntry(policy,a,b,lock,proof,now,live){
  const {held,point}=lock;
  const expected=await freeze(policy,a,b,held.error,held.at,now,live);
  assert.deepEqual(lock,expected,'changed observation or reservation');
  checkOrder(lock,proof,now,live);
  const {start,frame,transitions}=proof;
  const tip=direct(point,start,frame,transitions);
  assert(tip.slot===point.finalized&&tip.root===point.signedRoot&&
    tip.height===point.height&&tip.hash===point.hash&&tip.stateRoot===point.stateRoot&&
    frame.at>=stamp(tip.signatureSlot),'signed checkpoint differs');
  second(point,start,frame,transitions,tip,held.error);
  return {point,tip,at:frame.at,first:Math.min(a.began,b.began),mode:'local-pair',error:held.error};
}
