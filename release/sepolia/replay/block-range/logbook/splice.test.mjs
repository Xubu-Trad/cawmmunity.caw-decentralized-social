import {Buffer} from 'node:buffer';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {encode,rebuild} from './range-reader.mjs';
import {fixture} from './splice-fixture.mjs';
import {splice,reopen} from './splice.mjs';

const file=n=>readFileSync(new URL('./example/'+n,import.meta.url));
const {earlier,later,tail}=fixture(file('blocks.ndjson'),file('receipts.ndjson'),
  ['before.json','after.json'].map(file));
// Explicitly withhold the complete second history from the splice.
const next={settings:later.settings,round:later.round,reference:later.reference};
const proof=splice(earlier,next,tail);
const saved=encode(proof.receipt);
const local=(d,parts)=>rebuild(parts,d.settings,d.round,d.reference);

test('recover from only the new block, its receipt, and the second state after losing the first source',()=>{
  const v=reopen(earlier,next,tail,saved);
  assert.deepEqual(v.report,JSON.parse(readFileSync(new URL('./splice-example.json',import.meta.url))));
  const old=local(earlier,earlier.held),recovered=local(next,v.parts),full=local(next,later.held);
  assert.deepEqual(recovered.book,full.book);
  assert.deepEqual(recovered.receipt.result,full.receipt.result);
  for(const name of ['mist','fern'])assert.deepEqual(recovered.byName(name),full.byName(name));
  assert.throws(()=>recovered.byName('absent'));
  const previous=old.byName('mist'),current=recovered.byName('mist');
  assert.deepEqual(previous.account.posts,current.account.posts);
  assert.notEqual(previous.account.owner,current.account.owner);
  assert.equal(current.account.posts[0].Writer,previous.account.owner);
  const credit=current.activity.incoming[0];
  assert.equal(credit.kind,'like');
  assert.equal(credit.recipientHolder,previous.account.owner);
  assert.notEqual(credit.recipientHolder,current.activity.holderAtView);
  assert.equal(credit.recipientEpoch,'1');assert.equal(current.account.Epoch,'2');
  assert.deepEqual(previous.activity.incoming,current.activity.incoming);
  for(const k of ['Credit','Stake','Rewards','Pending','Direct']){
    assert(BigInt(previous.account[k])>0n);
    assert.equal(previous.account[k],current.account[k]);
  }
});

test('either independently retained reference, origin, order or the earlier seal can stop reopening',()=>{
  const other='9'.repeat(64);
  for(const k of ['round','reference']){
    assert.throws(()=>splice({...earlier,[k]:other},next,tail));
    assert.throws(()=>splice(earlier,{...next,[k]:other},tail));
  }
  assert.throws(()=>splice(earlier,{...next,round:earlier.round},tail),/fresh pins/);
  assert.throws(()=>splice(earlier,{...next,settings:{...next.settings,origin:'0x'+other}},tail));
  assert.throws(()=>splice(earlier,{...next,settings:earlier.settings},tail));
  assert.throws(()=>splice({...earlier,seal:later.seal},next,tail),/earlier archive/);
  assert.throws(()=>reopen(earlier,next,tail,earlier.seal),/retained split/);
});

test('lost earlier history, missing storage, a second copy of a header and an unrelated receipt stop the read',()=>{
  const none=Buffer.from('[]\n');
  for(let i=0;i<5;++i){
    assert.throws(()=>splice({...earlier,held:earlier.held.with(i,none)},next,tail));
    assert.throws(()=>splice(earlier,next,tail.with(i,none)));
  }
  for(const index of [1,2]){
    assert.throws(()=>splice(earlier,next,tail.with(index,Buffer.concat([tail[index],tail[index]]))));
    assert.throws(()=>splice(earlier,next,tail.with(index,later.held[index])));
  }
  const tip=JSON.parse(tail[1]);
  tip.parentHash=tip.hash;
  assert.throws(()=>splice(earlier,next,tail.with(1,encode(tip))),/disconnected/);
  const batch=JSON.parse(tail[2]);
  batch[0].logs=[];
  assert.throws(()=>splice(earlier,next,tail.with(2,encode(batch))));
  assert.throws(()=>splice(earlier,next,tail.with(3,earlier.held[3])));
  assert.throws(()=>splice(earlier,next,tail.with(4,earlier.held[4])));
});

test('even a valid reserialization is a different copy after the outside pin is kept',()=>{
  const extra=tail.with(1,Buffer.concat([tail[1],Buffer.from('\n')]));
  const altered=splice(earlier,next,extra);
  assert.equal(altered.receipt.after.result,proof.receipt.after.result);
  assert.notEqual(altered.receipt.suffix,proof.receipt.suffix);
  assert.throws(()=>reopen(earlier,next,extra,saved),/retained split/);
  assert.deepEqual(reopen(earlier,next,tail,saved).receipt,proof.receipt);
});
