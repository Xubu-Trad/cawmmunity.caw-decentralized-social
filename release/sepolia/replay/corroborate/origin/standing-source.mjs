// Receipt records bind actual proof bytes. The identity of an independent
// client, the first trusted root, clock bound and outage still require people.
import assert from 'node:assert/strict';
import {fields,tree} from '../../beacon/header.mjs';
import {verifySepoliaHeader} from '../../../observer/headers.mjs';
import {original,pair} from './advance-held.mjs';
import {reference} from './holder-window.mjs';
import {reopen} from './outside-ledger.mjs';
import {bytes,fingerprint,network,genesis,stamp,root,good,stops} from './parent-line.mjs';

const id=x=>fingerprint(bytes(x));
const tag='caw/sepolia/standing-client/1';
const distance=(a,b,e)=>good(a)&&good(b)&&a+2*e<b;
const period=n=>Math.floor(n/8192);
const pin=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)&&!/^0+$/.test(s);
const bound=e=>good(e)&&e<=60;
const read=s=>{
  assert(typeof s==='string'&&/^[1-9][0-9]{6,8}$/.test(s),'slot');
  return Number(s);
};

// This layer checks identities of headers and time bounds only. Never use
// it alone. standing-verify runs BOTH finality and execution readers.
function observe(peer,frame,transitions,received,e){
  assert(fields(frame,'at tip execution')&&good(frame.at)&&good(received)&&frame.at<=received&&
    bound(e)&&Array.isArray(transitions)&&transitions.length<=1,'proof input or received time');
  const data=frame.tip.data,h=data.finalized_header.beacon;
  const slot=read(h.slot),signatureSlot=read(data.signature_slot);
  const rotations=period(signatureSlot)-period(peer.slot);
  assert(slot%32===0&&slot>peer.slot&&signatureSlot>slot&&
    stamp(signatureSlot)+e<=frame.at&&received+e<stamp(slot)+1800&&
    rotations===transitions.length,'stale or future update, missing or excess rotation');
  const execution=verifySepoliaHeader(frame.execution,{now:frame.at,maxAgeSeconds:1812,maxFutureSeconds:0});
  assert(execution.timestamp===stamp(slot-1)&&root(execution.stateRoot),'execution time or state');
  return {slot,root:tree(h),state:h.state_root,signatureSlot,rotations,
    height:execution.number,hash:execution.hash,stateRoot:execution.stateRoot};
}

export function retain(peer,prior,expected,received,error){
  reference(peer);
  assert(fields(expected,'slot root state')&&bound(error)&&good(received)&&
    expected.slot===peer.slot&&expected.root===peer.root&&root(expected.state),
    'read the trusted slot, root and state independently');
  original({prior,peer,local:true,error,received});
  const h=prior.bootstrap.data.header.beacon;
  assert(read(h.slot)===expected.slot&&tree(h)===expected.root&&h.state_root===expected.state&&
    received+error<stamp(peer.slot)+3600,'wrong or expired starting header');
  const a=observe(peer,prior.early,prior.transitions,received,error);
  assert(a.slot===peer.finalized&&a.root===peer.signedRoot&&a.hash===peer.hash&&
    a.height===peer.height,'wrong first finality or execution');
  return {schema:tag,network,genesisRoot:genesis.genesis_validators_root,error,
    received,peer,prior,state:expected.state};
}

export function inspect(origin){
  const {peer,prior,state,received,error}=origin;
  const rebuilt=retain(peer,prior,{slot:peer.slot,root:peer.root,state},received,error);
  assert(id(rebuilt)===id(origin),'different origin or network');
  return observe(peer,prior.early,prior.transitions,received,error);
}

function carried(old,steps){
  assert(old.length<=steps.length&&(!old.length||id(old)===id(steps)),
    'lost or replaced committee evidence');
}

// Derive a fresh proof against the same original bootstrap each time.
// Bind the exact prefix that was held when the statement was received.
export function advance(origin,previous,book,proof,received,history=null){
  const {peer,error:e}=origin,a=inspect(origin);
  const {entry}=book,{all,seen}=reopen(book,received);
  assert(entry.originEvidence===id(origin)&&entry.error===e&&
    distance(origin.received,entry.began,e)&&all.length>=4&&
    a.slot<all[0].slot&&stamp(peer.slot)+86400>received+e&&
    !seen.includes(peer.checkpoint)&&!seen.includes(peer.root.slice(2))&&
    !seen.includes(peer.signedRoot.slice(2)),'standing source, age or order');
  const {frame,transitions}=proof;
  assert(fields(proof,'frame transitions'),'supply proof bytes only');
  const x=observe(peer,frame,transitions,received,e),last=all.at(-1);
  assert(last.slot===x.slot&&last.root===x.root&&last.state===x.state&&
    distance(last.at,frame.at,e),'outside root, state or delivery disagrees');
  if(previous===null){
    assert(history===null,'unexpected later history');
    carried(origin.prior.transitions,transitions);
    assert(a.signatureSlot<x.signatureSlot,'order of confirmations');
  }else{
    const prefix={entry,rows:book.rows.slice(0,previous.length)};
    const raw={frame:previous.frame,transitions:previous.transitions};
    const old=advance(origin,null,prefix,raw,previous.received);
    assert(id(previous)===id(old)&&previous.length+2<=all.length&&
      distance(previous.received,all[previous.length].at,e)&&
      read(old.frame.tip.data.signature_slot)<x.signatureSlot,'changed or late first confirmation');
    assert(fields(history,'left right')&&history.left.source==='holder-a'&&history.right.source==='holder-b'&&
      [history.left,history.right].every(row=>
      row.peer===id(peer)&&row.head.hash===x.hash&&distance(last.at,row.began,e)&&
      distance(row.at,frame.at,e)),'collect both earlier-slot proofs after retention and before finality return');
    carried(old.transitions,transitions);
  }
  return {schema:tag,step:previous?'after':'before',previous:id(previous??origin),
    ledger:id(book),length:all.length,received,frame,transitions,...(previous?{history}:{})};
}

export function preflight({origin,before,after,first,complete,older,current,parents},now,live){
  const {peer,error:e}=origin;
  const {cut,point,tip,reserved}=current;
  assert(good(now)&&typeof live==='boolean'&&current.mode==='cold-starts'&&current.error===e&&
    point.finalized===tip.slot&&point.signedRoot===tip.root&&
    good(point.expires)&&point.expires<=stamp(tip.slot)+1800-e,'wrong run, target or margin');
  const start=inspect(origin),pins=stops(older,point).reverse();
  const last=[...older].sort((a,b)=>b.finalized-a.finalized)[0];
  assert(start.slot<pins[0].slot&&distance(origin.received,stamp(pins[0].slot),e)&&
    !older.some(p=>p.checkpoint===peer.checkpoint||p.hash===peer.hash),'reused source or late origin');
  const matches=(p,bk,prev)=>{
    const {frame,transitions,received}=p;
    assert(id(advance(origin,prev,bk,{frame,transitions},received,p.history))===id(p),'retained proof changed');
    return observe(peer,frame,transitions,received,e);
  };
  const mid=matches(before,first,null),end=matches(after,complete,before);
  const expiresExclusive=Math.min(point.expires,stamp(peer.slot)+86400-e);
  assert(mid.slot===last.finalized&&mid.root===last.signedRoot&&mid.height===last.height&&
    mid.hash===last.hash&&distance(before.received,cut,e)&&distance(cut,stamp(point.slot),e),
    'prior holder and outside client disagree or pre-cut evidence late');
  assert(end.slot===tip.slot&&end.root===tip.root&&end.hash===tip.hash&&end.height===tip.height&&
    end.stateRoot===tip.stateRoot&&good(tip.signatureSlot)&&end.signatureSlot>tip.signatureSlot&&
    distance(reserved,stamp(end.signatureSlot),e)&&Array.isArray(parents)&&parents.length===2&&
    parents.every(p=>distance(after.received,p.began,e)&&p.began<=p.at&&p.at<=now&&p.at<expiresExclusive)&&
    after.received<expiresExclusive&&(!live||now<expiresExclusive),
    'later update, execution, chronology or expiry');
  return {expected:[start,mid,end],expiresExclusive};
}

// Under the final execution state, prove the original C root, the first
// finalized C root and its execution block. Both stations must obtain their
// own history proofs. No two URLs, saved pass, or client names suffice.
export async function proveEarlier(input,now,live){
  const {origin,after,current}=input;
  const {peer,error,received}=origin;
  const {left,right}=after.history;
  assert([left,right].every(r=>distance(current.reserved,r.began,error)),
    'record the reservation before obtaining history');
  const p=await pair({peer,left,right,local:true,error,received},now,live);
  const {tip,point}=current;
  assert(p.connected&&p.slot===point.slot&&p.root===point.root&&p.finalized===tip.slot&&
    p.signedRoot===tip.root&&p.height===tip.height&&p.hash===tip.hash&&p.stateRoot===tip.stateRoot&&
    after.received<p.ends&&Math.min(point.expires,stamp(peer.slot)+86400-error)<=p.ends,'retained history or expiry disagrees');
  return p;
}

export function compareReader(expected,actual){
  const {state,...rest}=expected;
  assert(good(actual.participants)&&actual.participants>=342&&actual.participants<=512,
    'insufficient committee participation');
  assert.deepEqual(actual,{...rest,participants:actual.participants},'signed path disagrees with retained proof');
}
