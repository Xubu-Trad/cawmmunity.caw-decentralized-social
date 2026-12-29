import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compare,expected,inspect,transfer} from './carry-order.mjs';

test('same stakers and payer, only the initial order changes',()=>{
  const a=inspect('ABP',1,2,5000,3),b=inspect('APB',1,2,5000,3),c=inspect('BPA',1,2,5000,3);
  assert.deepEqual([a.carry,b.carry,c.carry],[true,false,false]);
  assert.deepEqual([a,b,c].map(x=>x.comparedWithOneFloorA),['0','-2','1']);
  for(const x of [a,b,c])assert.equal(BigInt(x.A)+BigInt(x.B),15000n*10n**18n);
  assert.deepEqual(inspect('APB',1,2,5000,3,true),b);
});

test('without a remainder, reversing the slots does not change a payout',()=>{
  const orders=['AB','APBQ','BPAQ','QPBA','PQAB','QABP'];
  for(const x of orders){
    assert.equal(inspect(x,1,1,400,17).A,String(3400n*10n**18n));
    assert.equal(inspect(x,1,2,6000,17).B,String(68000n*10n**18n));
  }
});

test('old rewards survive ownership change, exclusion, withdrawal of stake and re-entry',()=>{
  const v=transfer();
  assert.equal(v.earlierEarnings,'1666666666666666666666');
  assert.equal(v.duringPayerOwnership,'0');
  assert.equal(BigInt(v.transferableExitCredit),BigInt(v.earlierEarnings)+10n**18n);
  assert.equal(v.newEarningsAfterReentry,'1666666666666666666667');
});

test('reject unsupported cases instead of extrapolating to an arbitrary tree',()=>{
  for(const x of ['A','ABPQR','ABB','ABQ','ab','QQ'])assert.throws(()=>inspect(x,1,2,400,3));
  assert.throws(()=>inspect('APB',0,2,400,1));
  assert.throws(()=>inspect('APB',1,2,400,129));
  assert.throws(()=>inspect('APB',1,2,0,2));
  assert.throws(()=>expected('AB',1n,0n,400n,1));
});

test('every fixed population is permuted and compared under both settlement schedules',()=>{
  const v=compare();
  assert.equal(v.histories,13824);
  assert.equal(v.allocationsPerPass,96768);
  assert.equal(v.samePopulationComparisons,1296);
  assert.equal(v.groupsWithDifferentTotalsForA,848);
  assert.equal(v.largestWithinGroupSpread,'17');
  assert.equal(v.contractExecuted||v.independentOperator||v.generalProof||v.roundingAgreed||v.release,false);
  assert.deepEqual(v,JSON.parse(readFileSync(new URL('carry-order.local.json',import.meta.url),'utf8')));
});
