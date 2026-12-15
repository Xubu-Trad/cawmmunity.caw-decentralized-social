import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validate,checkEconomics} from './compare.mjs';

const bytes=readFileSync(new URL('./grants.json',import.meta.url));
test('both final grant orders and complete token accounting',()=>validate(bytes));
for(const [label,change] of [
  ['one more grant',r=>{r.accepted++}],
  ['reopening by returning tokens',r=>{r.receiverClaimed=true}],
  ['lifetime receipt counted twice',r=>{r.receivedAtExit=String(BigInt(r.receivedAtExit)+BigInt(r.lifetimeEarnings))}],
  ['recording a returned grant as a burn',r=>{r.stockAfterReturn='0'}],
  ['one extra smallest unit at destination',r=>{r.registrationSink=String(BigInt(r.registrationSink)+1n)}],
  ['residual stake',r=>{r.remainingStake='1'}],
  ['reused actor',r=>{r.lastGrantActor=r.receiverActor}],
  ['missing refusal',r=>{r.refused.pop()}],
  ['one excess supply unit',r=>{r.finalSum=String(BigInt(r.finalSum)+1n)}]
])test(label,()=>{
  for(const i of [0,1]){
    const d=JSON.parse(bytes);
    change(d.branches[i]);
    assert.throws(()=>checkEconomics(d),assert.AssertionError);
  }
});
test('one synthetic root cannot stand in for both results',()=>{
  const d=JSON.parse(bytes);
  d.branches[0].endRoot=d.branches[1].endRoot;
  assert.throws(()=>checkEconomics(d),assert.AssertionError);
});
test('a new state commitment needs separate review even with the same displayed amounts',()=>{
  const d=JSON.parse(bytes);
  d.sharedRoot='0x'+'1'.repeat(64);
  checkEconomics(d);
  assert.throws(()=>validate(JSON.stringify(d)),/different recorded EVM output/);
});
