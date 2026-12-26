// A second continuity check under the final root already selected by the
// holders. Ordinary beacon headers can veto that choice. A header chain
// alone authenticates neither the initial root nor the consensus signatures.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {fields,readHeader} from '../../beacon/header.mjs';

export const width=768;
export const network=11155111;
export const genesis={genesis_time:'1655733600',
  genesis_validators_root:'0xd8ea171f3c94aea21ebc42a1ed61052acf3f9209c00e4efbaaddac09ed9b8078',
  genesis_fork_version:'0x90000069'};
export const stamp=n=>1655733600+12*n;
export const good=n=>Number.isSafeInteger(n)&&n>0;
export const root=h=>typeof h==='string'&&/^0x[0-9a-f]{64}$/.test(h)&&h!=='0x'+'0'.repeat(64);
export const fingerprint=bytes=>createHash('sha256').update(bytes).digest('hex');
export const bytes=x=>Buffer.from(JSON.stringify(x)+'\n');

// Descend by parent_root, never by subtracting one from the slot.
// A skipped slot may have no header. An occupied block may not be omitted.
export function descend(records,pins){
  assert(Array.isArray(records)&&records.length>=2&&records.length<=width+1&&
    Array.isArray(pins)&&pins.length>=2&&pins.length<=6,'bounded parent proof');
  let previous=Infinity;
  const outside=new Map();
  for(const p of pins){
    assert(fields(p,'slot root')&&good(p.slot)&&p.slot<1e9&&p.slot<previous&&
      root(p.root)&&!outside.has(p.slot),'order pins most recent first');
    previous=p.slot;outside.set(p.slot,p.root);
  }
  const {slot:start,root:head}=pins[0],end=previous;
  assert(start-end<=width&&new Set(outside.values()).size===pins.length,'proof span');
  const roots=[],seen=new Set();
  let required=head,last=start+1;
  for(const item of records){
    const {slot,root:h,message}=readHeader(item);
    assert(h===required&&!seen.has(h)&&slot<last&&slot>=end&&
      (roots.length!==0||slot===start),'different chain or missing parent');
    if(outside.has(slot)){
      assert(outside.get(slot)===h,'different root at retained slot');
      outside.delete(slot);
    }
    last=slot;required=message.parent_root;
    seen.add(h);roots.push([slot,h]);
  }
  assert(last===end&&!outside.size&&!seen.has(required),'retained slot missing or cycle');
  return {newest:start,oldest:end,headers:records.length,skipped:start-end+1-records.length,
    boundaries:Math.floor(start/8192)-Math.floor(end/8192),line:fingerprint(bytes(roots))};
}

export function stops(older,point){
  assert(Array.isArray(older)&&older.length===2,'two different prior roots');
  const rows=[...older].sort((a,b)=>a.slot-b.slot);
  rows.push(point);
  let prior=0;
  const pins=[];
  for(const {slot,root:initial,finalized,signedRoot} of rows){
    assert(good(slot)&&slot%32===0&&slot>prior&&finalized===slot+64&&finalized<1e9&&
      root(initial)&&root(signedRoot),'six occupied checkpoints required');
    pins.push({slot,root:initial},{slot:finalized,root:signedRoot});
    prior=finalized;
  }
  assert(pins.at(-1).slot-pins[0].slot<=width&&new Set(pins.map(p=>p.root)).size===6,
    'older points too far apart or reused');
  return pins.reverse();
}

// Both observations must finish before the archive first saw the target.
// Never compress this ordering by changing an already observed clock margin.
export function acceptLines(older,current,copies,now,live){
  const {at,comparedAt,point,tip,error:e}=current;
  assert(current.mode==='cold-starts'&&good(now)&&typeof live==='boolean'&&
    good(e)&&e<=60&&Array.isArray(comparedAt)&&comparedAt.length===2&&comparedAt.every(good)&&
    Math.max(...comparedAt)===at&&good(at)&&point.finalized===tip.slot&&point.signedRoot===tip.root&&
    good(point.expires)&&point.expires<=stamp(tip.slot)+1800-e&&(!live||now<point.expires),
    'outside check or expiry');
  const pins=stops(older,point);
  assert(Array.isArray(copies)&&copies.length===2,'two separate lines required');
  const [a,b]=copies.map((copy,i)=>{
    assert(fields(copy,'schema network side genesis began at headers last')&&
      copy.schema==='caw/sepolia/parent-line/1'&&copy.network===network&&copy.side==='ab'[i],
      'separate local observations');
    assert.deepEqual(copy.genesis,{data:genesis},'wrong genesis');
    assert(good(copy.began)&&good(copy.at)&&at+e<copy.began-e&&copy.began-e>=stamp(tip.slot)&&
      copy.began<=copy.at&&copy.at-copy.began<=120&&copy.at<=now&&copy.at<point.expires,
      'clock order or age');
    const last=readHeader(copy.last);
    assert(last.slot===tip.slot&&last.root===tip.root,'local finality moved');
    return descend(copy.headers,pins);
  });
  assert.deepEqual(a,b,'different occupied histories');
  return {...a,retainedPoints:pins.length,at:Math.max(...copies.map(c=>c.at))};
}
