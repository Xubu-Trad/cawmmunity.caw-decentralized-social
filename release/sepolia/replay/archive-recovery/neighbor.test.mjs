import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {relocate,extractNeighbor} from './neighbor.mjs';
import {restore} from './recover.mjs';
import {anchor} from '../onboard/history.mjs';

const {keccak256,encodeRlp}=createRequire(new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const leaf=(n,k='33')=>encodeRlp(['0x'+k+'ab'.repeat(31),encodeRlp(n)]);
const candidate=leaf('0x0245'),result=leaf('0x0245','20'),required=keccak256(result);

test('the donor contributes bytes only after matching the earlier commitment',()=>{
  assert.deepEqual(relocate([candidate],required),{sourceHash:keccak256(candidate),node:result});
  assert.throws(()=>relocate([candidate,candidate],required));
  assert.throws(()=>relocate([candidate],keccak256(candidate)));
  assert.throws(()=>relocate([],required));
  assert.throws(()=>relocate([candidate],'0x01'));
});
test('an insertion, altered amount or wrong compact path cannot stand in for the leaf',()=>{
  for(const wrong of [leaf('0x0345'),leaf('0x0245','30'),leaf('0x0245','13'),leaf('0x0245','03'),
    candidate.slice(0,-2),result]){
    assert.throws(()=>relocate([wrong],required));
  }
});
test('an empty or non-canonical value cannot be promoted even with a matching hash',()=>{
  for(const v of ['0x','0x00','0x0001']){
    assert.throws(()=>relocate([leaf(v)],keccak256(leaf(v,'20'))));
  }
});
test('no automatic neighbor selection or expansion of eligible heights',async()=>{
  await assert.rejects(extractNeighbor(12333044,null,null),{name:'AssertionError'});
  for(const opt of [{archiveOnly:true},{proofs:['records']},{batch:'true'}]){
    const r=await restore({start:anchor,source:'a',destination:'b',batch:true,...opt});
    assert.equal(r.result,'INCOMPLETE');
    assert.equal(r.stages.parentState,'NOT_RUN');
    assert.equal(r.executionVerified,false);
    assert.equal(r.publicActivation,false);
  }
});
