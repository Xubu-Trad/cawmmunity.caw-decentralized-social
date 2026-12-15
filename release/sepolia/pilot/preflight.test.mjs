import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evaluate} from './preflight.mjs';
import {addressSample,secondSample} from './restore.mjs';
const {block:number,hash,stateRoot,timestamp,...rest}=JSON.parse(readFileSync(new URL('./results/preflight.json',import.meta.url)));
const tip={number,hash,stateRoot,timestamp};
test('retained account and three projections bind to one selected state',()=>{
  const v=evaluate(tip,addressSample());
  assert.deepEqual(secondSample(),addressSample());
  assert.deepEqual(evaluate(tip,secondSample()),v);
  assert.equal(v.address,rest.address);
  assert.deepEqual(v.targets,rest.targets);
  assert.equal(v.gasLimitSum,rest.gasLimitSum);
  assert.equal(v.reserveAtLimitsWei,'692200000000000000');
  assert.equal(v.pendingNonceVerified,false);
  assert.equal(v.approvedWei,'0');
});
for(const [label,edit] of [
  ['chain',x=>x.chainId='0x1'],['genesis',x=>x.genesis=x.block],['block',x=>x.block=x.genesis],
  ['extra proof',x=>x.proofs.push(x.proofs[1])],['missing proof',x=>x.proofs.pop()],
  ['nonce',x=>x.nonce='0x1'],['balance',x=>x.balance='0x0'],
  ['substituted destination path',x=>x.proofs[1]=x.proofs[2]],
  ['substituted account nodes',x=>x.proofs[1].accountProof=x.proofs[0].accountProof]
])test('stop on different '+label,()=>{
  const data=addressSample();
  edit(data);
  assert.throws(()=>evaluate(tip,data));
});
