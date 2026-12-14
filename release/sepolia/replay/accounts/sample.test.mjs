import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {historicalSample} from './sample.mjs';

test('verify the browser sample at the signed descendant with the history, not a saved verdict',async t=>{
  const periods=process.env.CAW_ONBOARD_INPUTS;
  assert.ok(periods);
  const {read,report}=await historicalSample(periods+'/history');
  assert.equal(report.number,12337597);
  assert.equal(report.wei,'2725321132283840722031');
  assert.equal(report.currentBalance,false);
  assert.equal(report.publicFundedAccountVerified,false);
  assert.equal(report.signingEnabled,false);
  const raw=readFileSync(new URL('./sample-proof.json',import.meta.url));
  for(const [label,modify] of [
    ['wrong account',x=>x.address=x.address.replace('dead','beef')],
    ['wrong response account',x=>x.account.address='0x'+'ab'.repeat(20)],
    ['changed amount',x=>x.account.balance='0x1'],
    ['missing path node',x=>x.account.accountProof.pop()],
    ['wrong header',x=>x.block.hash='0x'+'fa'.repeat(32)],
    ['wrong state root',x=>x.block.stateRoot=x.block.parentHash],
    ['wrong block number',x=>x.block.number='0x1']
  ])await t.test(label,()=>{
    const copy=JSON.parse(raw);
    modify(copy);
    assert.throws(()=>read(copy));
  });
});
