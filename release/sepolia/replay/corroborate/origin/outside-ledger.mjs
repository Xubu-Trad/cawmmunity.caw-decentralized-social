// One extra retained history can reject a pair. A statement of origin
// cannot establish who operated a node, the time, or initial trust.
import assert from 'node:assert/strict';
import {fields,readHeader} from '../../beacon/header.mjs';
import {bytes,fingerprint,stamp,root,good,network,genesis,width,stops} from './parent-line.mjs';

const id=x=>fingerprint(bytes(x));
const pin=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s)&&!/^0+$/.test(s);
const period=s=>Math.floor(s/8192);
const tag='caw/sepolia/outside-ledger/1';
const bound=e=>good(e)&&e<=60;
const before=(a,b,e)=>good(a)&&good(b)&&a+e<b-e;
const unique=list=>assert(list.every(pin)&&new Set(list).size===list.length,
  'missing or shared archive, channel, custody or observation');
const shape=(v,names)=>assert(fields(v,names),'outside format');

// Retain a private record of how the observer recognized the source and
// obtained its starting point. Use the same dependency IDs as the two
// stations, including common bootstrap operators and shared upstreams.
function route(x){
  shape(x,'schema network genesisRoot method controls originEvidence channelEvidence began error');
  assert(x.schema===tag&&x.network===network&&x.genesisRoot===genesis.genesis_validators_root&&
    ['continuing-client','previously-held-client'].includes(x.method)&&
    Array.isArray(x.controls)&&x.controls.length>=1&&x.controls.length<=32&&
    good(x.began)&&x.began>=stamp(0)&&bound(x.error),'independent outside route');
  const all=[...x.controls,x.originEvidence,x.channelEvidence];
  unique(all);
  return all;
}
export function issue(method,controls,originEvidence,channelEvidence,began,error){
  const entry={schema:tag,network,genesisRoot:genesis.genesis_validators_root,
    method,controls,originEvidence,channelEvidence,began,error};
  route(entry);
  return {entry,rows:[]};
}
export function reopen(book,now){
  shape(book,'entry rows');
  const {entry,rows}=book,e=entry.error;
  const seen=route(entry);
  assert(good(now)&&now>=entry.began&&Array.isArray(rows)&&rows.length<=25,'clock or outside length');
  let prior=id(entry),slot=0,at=entry.began;
  const all=[];
  for(const row of rows){
    shape(row,'previous received statement header');
    const h=readHeader(row.header);
    const state=h.message.state_root;
    assert(h.slot%32===0&&h.slot>slot&&h.slot<1e9&&root(h.root)&&root(state)&&
      h.slot-(all[0]?.slot??h.slot)<=width&&row.previous===prior,'outside order, span or earlier record');
    assert((all.length||before(entry.began,stamp(h.slot),e))&&
      before(at,row.received,e)&&row.received<=now&&
      row.received-e>stamp(h.slot)&&row.received+e<stamp(h.slot)+1800,
      'outside delivery time or clock uncertainty');
    seen.push(row.statement,h.root.slice(2),state.slice(2));
    slot=h.slot;at=row.received;prior=id(row);
    all.push({slot,root:h.root,state,at});
  }
  unique(seen);
  return {all,prior,seen};
}

// The operator receives all three exact values through an authenticated
// path independent of the file transport. Never infer them from the file.
export function receive(book,header,statement,expected,at){
  const {prior}=reopen(book,at);
  const h=readHeader(header);
  shape(expected,'slot root state');
  assert(expected.slot===h.slot&&expected.root===h.root&&expected.state===h.message.state_root,
    'the outside readback disagrees');
  const next={entry:book.entry,rows:[...book.rows,{previous:prior,received:at,statement,header}]};
  reopen(next,at);
  return next;
}

// Only used in addition to both restarts, both verified finality returns,
// both beacon walks and BOTH execution walks. Check every extra observation,
// including occupied epochs outside the six comparison points.
export function corroborate(policy,older,current,parents,first,complete,now,live){
  const {point,tip,error:e,cut,reserved}=current;
  const early=reopen(first,now),later=reopen(complete,now);
  const {entry,rows}=complete;
  assert(entry.error===e&&current.mode==='cold-starts'&&tip.slot===point.finalized&&
    tip.root===point.signedRoot&&typeof live==='boolean'&&good(point.expires)&&
    point.expires<=stamp(tip.slot)+1800-e&&(!live||now<point.expires),
    'expiry, target or error margin');
  const length=first.rows.length;
  assert(length>=4&&rows.length>=length+2&&
    id({entry,rows:rows.slice(0,length)})===id(first),'previously retained outside history changed');
  const pins=stops(older,point).reverse();
  assert(policy.network===network&&policy.purpose==='local'&&
    before(early.all.at(-1).at,cut,e)&&before(policy.at,cut,e)&&
    before(cut,stamp(point.slot),e)&&before(cut,later.all[length].at,e)&&
    before(later.all.at(-1).at,reserved,e)&&reserved<point.expires&&reserved<=now,
    'prior custody, cutoff or later reservation');
  unique([...later.seen,...policy.excluded,...policy.a.controls,...policy.b.controls,
    policy.a.record,policy.b.record,...older.map(p=>p.checkpoint)]);
  const held=new Map(later.all.map(x=>[x.slot,x]));
  assert(early.all[0].slot===pins[0].slot&&early.all.at(-1).slot===pins[3].slot&&
    later.all.at(-1).slot===tip.slot&&pins.every(p=>held.get(p.slot)?.root===p.root),
    'six original outside observations required');
  assert(Array.isArray(parents)&&parents.length===2,'both consensus paths');
  for(const copy of parents){
    const missing=new Map(held);
    for(const v of copy.headers){
      const h=readHeader(v);
      if(!held.has(h.slot))continue;
      const r=held.get(h.slot);
      assert(missing.delete(h.slot)&&r.root===h.root&&r.state===h.message.state_root,
        'different independently retained header');
    }
    assert(!missing.size,'missing outside observation');
  }
  const recorded=later.all.map(x=>x.at-stamp(x.slot));
  return {scope:'ADDITIONAL_VETO_ONLY',method:entry.method,
    entries:rows.length,preCutoff:length,extra:rows.length-6,
    first:pins[0].slot,last:tip.slot,at:later.all.at(-1).at,
    periodsCrossed:period(tip.slot)-period(pins[0].slot),
    oldestReceiptAgeSeconds:Math.max(...recorded),targetReceiptAgeSeconds:recorded.at(-1),
    errorSeconds:e,sourceIndependenceVerified:false,channelAuthenticatedBySoftware:false,
    initialTrustEstablished:false,independentCustody:false,publicTransactions:false,release:false};
}
