// Offline only. The small earlier receipt is the authority for this
// comparison. Downloads are untrusted candidates, never votes on a root.
import assert from 'node:assert/strict';
import {networkInterfaces} from 'node:os';
import {fields} from '../../beacon/header.mjs';
import {decode} from '../../independent/anchor.mjs';
import {hash,stamp,encode} from './collect.mjs';
import {bootstrapPin} from './common-reader.mjs';
import {uint,chain} from './common-window.mjs';
import {matchPackets,scheduledSlot} from './boundary-public.mjs';

function canonical(bytes,limit){
  assert(Buffer.isBuffer(bytes)&&bytes.length>0&&bytes.length<=limit);
  const value=decode(bytes);
  assert(encode(value).equals(bytes));
  return value;
}
export function recoverPrior(held,left,right,now){
  assert(Object.values(networkInterfaces()).flat().every(n=>n.internal));
  const note=canonical(held,1024);
  assert(fields(note,'schema chain heldAt prior')&&note.schema==='caw/sepolia/retained-boundary/1'&&
    note.chain===chain&&uint(note.heldAt));
  const {prior,heldAt}=note;
  assert(fields(prior,'slot root digest')&&prior.slot===scheduledSlot(now));
  const a=canonical(left,262144),b=canonical(right,262144);
  assert(heldAt>=stamp(prior.slot)+15&&heldAt+15<stamp(prior.slot)+3600&&
    heldAt+30<Math.min(a.began,b.began)&&Math.max(a.end,b.end)<=now);
  const publicPoint=matchPackets(a,b);
  assert.deepEqual(publicPoint,{slot:prior.slot,root:prior.root});
  // Field order can differ. Keep the exact matching encoding. Never sort
  // keys or mint a replacement receipt to make a near match work.
  const options=[a,b].map(p=>encode(p.bootstrap));
  const matched=options.filter(bytes=>hash(bytes)===prior.digest);
  assert(matched.length>0&&matched.every(x=>x.equals(matched[0])),'earlier bytes unavailable');
  assert.deepEqual(bootstrapPin(decode(matched[0])),prior);
  return matched[0];
}
