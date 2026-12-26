// Both references have to be independently held and authenticated outside
// the history service. These comparisons can veto a declaration. They
// cannot attest to distinct operators, when a disk went offline or UTC.
import assert from 'node:assert/strict';
import {fields} from '../../beacon/header.mjs';
import {hash,encode,stamp,beacon} from './collect.mjs';
import {provenance} from './entry-proof.mjs';
import {reference} from './holder-window.mjs';
import {original,sealed} from './advance-held.mjs';

const id=x=>hash(encode(x));
const positive=x=>Number.isSafeInteger(x)&&x>0;
const period=x=>Math.floor(x/8192);
const samePoint=p=>[p.slot,p.root,p.finalized,p.signedRoot,p.height,p.hash,p.stateRoot];

// Roster is locked before the declared outage. Each record identifies an
// actual retained statement, not the address of a remote checkpoint API.
export function retained(policy,rows,error,now,live){
  const key=provenance(policy,true);
  assert([error,now].every(positive)&&error<=60&&typeof live==='boolean'&&
    policy.at<=now&&Array.isArray(rows)&&rows.length===2,'pair policy');
  const bounds=[];
  for(const [i,c] of rows.entries()){
    const row=policy['ab'[i]],p=reference(c.peer);
    assert(c.local===true&&c.error===error&&row.method==='held-checkpoint'&&
      row.received===c.received&&row.record===id(p),'retained station');
    original(c);
    const boot=stamp(p.slot),signed=stamp(p.finalized);
    const cutoff=boot+86400-error;
    assert(c.received-error>signed&&c.received+error<boot+3600&&
      c.received+error<policy.at-error&&policy.at<cutoff&&(!live||now<cutoff),
      'late initial receipt, missing prior custody or expired history');
    bounds.push(cutoff);
  }
  const reserved=[...policy.excluded,...policy.a.controls,...policy.b.controls,
    ...rows.flatMap(c=>[id(c.peer),c.peer.checkpoint])];
  assert(new Set(reserved).size===reserved.length,'reused dependency or prior proof');
  const [a,b]=rows.map(c=>c.peer).sort((x,y)=>x.slot-y.slot);
  assert(a.finalized<b.slot&&a.height<b.height&&
    new Set([a.hash,b.hash,a.root,b.root,a.signedRoot,b.signedRoot]).size===6&&
    a.checkpoint!==b.checkpoint,'require separate earlier periods of observation');
  return {policy:key,priorExpiry:Math.min(...bounds)};
}

// Called with both validated pair() results. The earlier of the clocks
// and of the two history expiries remains binding on subsequent reads.
export function reservation(policy,rows,points,error,cut,at,now,live){
  const base=retained(policy,rows,error,now,live);
  assert([at,cut].every(positive)&&points.length===2&&at<=now&&
    policy.at+error<cut-error,'outage order');
  const [p,q]=points;
  assert.deepEqual(samePoint(p),samePoint(q),'inconsistent target');
  const first=Math.min(p.began,q.began),last=Math.max(p.collected,q.collected);
  const expires=Math.min(base.priorExpiry,stamp(p.slot)+3600-error,stamp(p.finalized)+1800-error);
  assert(p.connected===true&&q.connected===true&&beacon(p.signedRoot)&&
    p.slot+64===p.finalized&&p.finalized%32===0&&
    cut+error<stamp(p.slot)-error&&first-error>=stamp(p.finalized)&&
    last-first<=120&&last+error<at-error&&at<expires&&(!live||now<expires),
    'pre-cutoff target, late capture or stale sample');
  const holds=rows.map((c,i)=>{
    const point=points[i];
    assert(point.began===Math.min(c.left.began,c.right.began)&&
      point.collected===Math.max(c.left.at,c.right.at)&&
      point.began<=point.collected&&point.ends>=expires&&
      c.left.peer===id(c.peer)&&c.right.peer===id(c.peer)&&
      c.left.source==='holder-a'&&c.right.source==='holder-b'&&
      p.slot>c.peer.finalized,'station order or prior');
    return sealed(c,point,at);
  });
  const records=holds.flatMap(s=>[s.first,s.second]);
  assert(new Set(records).size===4,'one capture used twice');
  return {schema:'caw/sepolia/two-starts/1',network:11155111,policy:base.policy,
    cut,at,error,first,expires,starts:rows.map(c=>c.peer.slot),holds};
}

export function packet(lock,side,raw,now,live){
  assert(fields(raw,'schema side reservation began next')&&raw.schema==='caw/sepolia/return/1'&&
    (side==='a'||side==='b')&&raw.side===side&&raw.reservation===id(lock),'wrong proof return');
  const {tip,at}=raw.next.frame;
  const slot=tip.data.signature_slot;
  assert(typeof slot==='string'&&/^[1-9][0-9]{0,8}$/.test(slot),'signature slot');
  const signed=stamp(Number(slot)),e=lock.error;
  assert([raw.began,at,now].every(positive)&&typeof live==='boolean'&&
    lock.at+e<raw.began-e&&lock.at+e<signed&&signed+e<=at&&
    raw.began<=at&&at-raw.began<=90&&at<=now&&at<lock.expires&&(!live||now<lock.expires),
    'old signature, ambiguous order or late return');
  return Number(slot);
}

// Never accept a stored comparison report as proof. The command obtains
// these two reports only by fully reopening the raw inputs in verify().
export function intersection(lock,packets,results,began,now,live){
  assert([began,now].every(positive)&&now>=began&&typeof live==='boolean'&&
    packets.length===2&&results.length===2&&(!live||now<lock.expires),'clock or pair count');
  const point=lock.holds[0].point;
  const paths=results.map(({report:r,subsequent:s,packet:data},i)=>{
    const raw=packets[i],side='ab'[i],prev=lock.holds[i];
    const sig=packet(lock,side,raw,began,live);
    reference(s);
    assert(r.schema==='caw/sepolia/checked-advance/1'&&
      r.scope===(live?'CURRENT_RELATIVE_TO_OUTSIDE_REFERENCE':'HISTORICAL_LOCAL_RECORDS')&&
      r.previous===prev.previous&&r.previousSlot===lock.starts[i]&&r.previousSlot<point.slot&&
      point.slot===Number(data.bootstrap.data.header.beacon.slot)&&
      r.slot===point.slot&&r.root===point.root&&r.signedSlot===point.finalized&&
      r.signedRoot===point.signedRoot&&r.execution===point.height&&r.hash===point.hash&&
      r.previousSlot%32===0&&s.slot===point.slot&&s.root===point.root&&
      s.finalized===point.finalized&&s.signedRoot===point.signedRoot&&
      s.height===point.height&&s.hash===point.hash&&id(data)===s.checkpoint&&
      id(data.early)===id(raw.next.frame)&&r.signatureSlot===sig&&sig>point.finalized&&
      r.rotations===period(sig)-period(r.previousSlot)&&[0,1].includes(r.rotations)&&
      r.newStartRotations===period(sig)-period(point.slot)&&
      Number.isSafeInteger(r.participants)&&r.participants>=342&&r.participants<=512&&
      r.readerAgreement===true&&
      r.priorProofDigestChecked===true&&r.localClientSamples===2&&
      r.expiresExclusive>=lock.expires&&r.initialTrustEstablished===false&&
      r.independentCustody===false&&r.signingEnabled===false,'one return failed');
    return {side,previousSlot:r.previousSlot,previousReceived:prev.previousReceived,
      previousAgeAtReceipt:prev.previousReceived-stamp(r.previousSlot),
      signatureSlot:sig,participants:r.participants,rotations:r.rotations,
      at:raw.next.frame.at};
  });
  assert(paths[0].signatureSlot!==paths[1].signatureSlot,'same signed observation twice');
  const [later]=paths.slice().sort((a,b)=>b.signatureSlot-a.signatureSlot);
  return {mode:'two-starts',first:lock.first,at:Math.max(...paths.map(x=>x.at)),error:lock.error,paths,
    point:{...point,expires:lock.expires},tip:{slot:point.finalized,root:point.signedRoot,
      signatureSlot:later.signatureSlot,participants:later.participants,height:point.height,
      hash:point.hash,stateRoot:point.stateRoot}};
}
