// A paired restart can disqualify a trial. Machine labels and clock
// readings cannot establish who operated the equipment or supplied roots.
import assert from 'node:assert/strict';
import {stamp,beacon,digest,encode,hash} from './collect.mjs';
import {retained} from './separate-policy.mjs';

const id=x=>hash(encode(x));
const tag=(...args)=>id(['caw/sepolia/cold/1',...args]);
const positive=x=>Number.isSafeInteger(x)&&x>0;
const role=s=>s==='a'||s==='b';
const separate=xs=>assert(xs.every(digest)&&new Set(xs).size===xs.length,'reused private value');
const pair=xs=>assert(Array.isArray(xs)&&xs.length===2&&xs[0]&&xs[1],'both stations');
const later=(before,after,e)=>before+e<after-e;

// The two sides deliberately use the same private domain here. Adding
// the side to the hash would hide a repeated guest in the same round.
export function guest(policy,boot){
  assert(digest(policy)&&typeof boot==='string'&&boot.length===37&&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\n$/.test(boot)&&/[1-9a-f]/.test(boot),'guest boot record');
  return tag('boot',policy,boot);
}

export function origins(policy,rows,error,now,live){
  const {policy:roster,priorExpiry}=retained(policy,rows,error,now,live);
  return {roster,priorExpiry,earliest:policy.at,error,
    anchors:rows.map(r=>({peer:id(r.peer),packet:id(r.prior),slot:r.peer.slot,at:r.received})),
    kept:rows.map(r=>tag('start',id(r.peer),id(r.prior),r.received))};
}
export function record(o,side,boot,at){
  assert(role(side)&&digest(boot)&&positive(at)&&later(o.earliest,at,o.error)&&
    at<o.priorExpiry,'station must follow both prior receipts');
  return {schema:'caw/sepolia/held-start/1',roster:o.roster,side,boot,at,
    starts:o.kept,error:o.error};
}
function arrivals(o,first){
  pair(first);
  for(const [i,c] of first.entries())assert.deepEqual(c,record(o,'ab'[i],c.boot,c.at),'changed starting record');
  separate([o.roster,...o.kept,...first.map(r=>r.boot)]);
}
export function restarted(o,first,side,boot,at){
  arrivals(o,first);
  assert(role(side)&&positive(at)&&first.every(c=>later(c.at,at,o.error))&&
    at<o.priorExpiry,'both receipts must precede reboot');
  separate([o.roster,...o.kept,...first.map(r=>r.boot),boot]);
  return {schema:'caw/sepolia/reopened-start/1',previous:tag('arrivals',first),side,boot,at};
}
export function prepared(o,first,again,cut){
  pair(again);
  for(const [i,c] of again.entries())assert.deepEqual(c,restarted(o,first,'ab'[i],c.boot,c.at),'restart mismatch');
  separate([...first,...again].map(c=>c.boot));
  assert(positive(cut)&&again.every(c=>later(c.at,cut,o.error))&&cut<o.priorExpiry,'cut must follow both restarts');
  return tag('pre-cut',first,again,cut);
}

// Input to this step is the return value of outsideStarts on the current
// raw files, never a parsed success report. Recompute on every invocation.
export function expectation(o,first,again,observed,pins,expected){
  const {point,tip,cut,first:start,reserved,at,paths}=observed;
  const prior=prepared(o,first,again,cut);
  pair(paths);
  const {slot,root}=expected;
  assert(positive(slot)&&positive(point.slot)&&beacon(point.root)&&positive(tip.height)&&slot%32===0&&beacon(root)&&slot===tip.slot&&
    root===tip.root&&point.finalized===slot&&point.signedRoot===root&&
    point.slot+64===slot&&point.height===tip.height&&point.hash===tip.hash&&
    point.stateRoot===tip.stateRoot&&beacon(tip.hash)&&beacon(tip.stateRoot),
    'outside finality point changed');
  const e=o.error;
  const expiry=Math.min(o.priorExpiry,stamp(point.slot)+3600-e,stamp(slot)+1800-e);
  assert(point.expires===expiry&&[cut,start,reserved,at].every(positive)&&later(cut,stamp(point.slot),e)&&
    start-e>=stamp(slot)&&later(start,reserved,e)&&later(reserved,at,e)&&at<expiry,
    'inconsistent lifetime or witness order');
  assert(Array.isArray(pins)&&pins.length===12,'all raw evidence digests');
  separate(pins);
  assert(pins[0]===o.roster&&paths[0].signatureSlot!==paths[1].signatureSlot&&
    at===Math.max(...paths.map(p=>p.at)),'different roster or signatures');
  for(const [i,p] of paths.entries()){
    const base=o.anchors[i],n=4*i+1;
    assert(pins[n]===base.peer&&pins[n+1]===base.packet&&
      p.previousSlot===base.slot&&p.previousReceived===base.at,'different retained start');
    assert(p.side==='ab'[i]&&positive(p.signatureSlot)&&positive(p.at)&&p.signatureSlot>slot&&stamp(p.signatureSlot)+e<=p.at&&
      positive(p.participants)&&p.participants>=342&&p.participants<=512&&
      p.previousSlot<point.slot&&p.rotations===Math.floor(p.signatureSlot/8192)-Math.floor(p.previousSlot/8192)&&
      [0,1].includes(p.rotations),'missing transition or wrong side');
  }
  const anchor=tag('result',prior,pins,{slot,root},point,paths,tip,cut,start,reserved,at);
  return {again,anchor,slot,root,at,expiry,error:e};
}
export function compared(target,side,boot,at){
  assert(role(side)&&boot===target.again[side==='a'?0:1].boot&&positive(at)&&
    later(target.at,at,target.error)&&at<target.expiry,'wrong restarted guest or old result');
  return {schema:'caw/sepolia/comparison/1',side,boot,at,anchor:target.anchor};
}
export function finishCold(target,receipt,now,live){
  pair(receipt);
  assert(typeof live==='boolean'&&positive(now)&&(!live||now<target.expiry),'stale restart');
  for(const [i,r] of receipt.entries()){
    assert.deepEqual(r,compared(target,'ab'[i],r.boot,r.at),'station comparison differs');
    assert(r.at<=now,'future confirmation');
  }
  return {scope:live?'TIMELY_RELATIVE_TO_TWO_RESTARTS':'HISTORICAL_ONLY',
    confirmation:tag('both-confirmed',receipt),slot:target.slot,root:target.root,
    expiresExclusive:target.expiry,ageAtLaterConfirmation:Math.max(...receipt.map(r=>r.at))-stamp(target.slot),
    ageNow:live?now-stamp(target.slot):null,stationsCompared:2,earlierPackets:2,
    independentCustody:false,operatorIdentityVerified:false,initialTrustEstablished:false,
    authenticatedClock:false,builderOutageProved:false,publicFinalityEstablished:false,
    archiveAccessAuthorized:false,signingEnabled:false,release:false};
}
