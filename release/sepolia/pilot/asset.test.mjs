import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {assetSample,verifyAsset,exerciseAsset} from './asset.mjs';

// Fixture anchor, not a source of trust for live use.
const root='0xee2e8f6c512ea1039e35ca6c30e540b7452264ca09e65ea212dc3be37370f55c';
const flip=s=>s.slice(0,-1)+(s.endsWith('1')?'2':'1');
test('two committee signatures bind the checkpoint, execution header, supply and code',()=>{
  const result=exerciseAsset(root);
  assert.deepEqual(result,JSON.parse(readFileSync(new URL('./results/asset.json',import.meta.url))));
  assert.equal(result.facts.externalRootAuthenticated,false);
  assert.equal(result.behavior.tiersCheckedWholeCAW.length,8);
  assert.equal(result.behavior.supplyAfter,result.facts.supply);
  assert.equal(result.behavior.secondDebitRejected,true);
});
test('the certificate is not its own trust anchor',()=>{
  const s=assetSample();
  for(const r of [undefined,s.header.hash,flip(root)])assert.throws(()=>verifyAsset(s,r),/external root/);
});
for(const [label,edit,expected] of [
  ['committee',b=>b.current_sync_committee.pubkeys.reverse(),/committee branch/],
  ['wrong fork',(_,u)=>u.version='gloas',/two updates/],
  ['missing second update',(_,u,s)=>s.updates.pop(),/two updates/],
  ['repeated evidence',(_,u,s)=>s.updates[1]=u,/distinct matching/],
  ['body branch',b=>b.header.execution_branch.reverse(),/execution payload branch/],
  ['payload',(_,u)=>u.data.finalized_header.execution.block_number='26632655',/execution payload branch/],
  ['finality path',(_,u)=>u.data.finality_branch.reverse(),/finality branch/],
  ['insufficient votes',(_,u)=>u.data.sync_aggregate.sync_committee_bits='0x'+'00'.repeat(64),/participation/],
  ['wrong signing slot',(_,u)=>u.data.signature_slot=u.data.attested_header.beacon.slot,/signature slot/],
  ['different valid signature',(_,u,s)=>u.data.sync_aggregate=s.updates[1].data.sync_aggregate,/committee signature/],
  ['other header',(_,u,s)=>s.header.stateRoot=flip(s.header.stateRoot)],
  ['different token',(_,u,s)=>s.proof.address=flip(s.proof.address)],
  ['different supply',(_,u,s)=>s.proof.storageProof[0].value=flip(s.proof.storageProof[0].value)],
  ['missing proof',(_,u,s)=>s.proof.storageProof=[]],
  ['different runtime',(_,u,s)=>s.code=flip(s.code)]
]) test('reject '+label,()=>{
  const s=assetSample();
  edit(s.bootstrap.data,s.updates[0],s);
  assert.throws(()=>verifyAsset(s,root),expected);
});
