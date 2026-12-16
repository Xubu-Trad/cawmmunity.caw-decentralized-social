import test from 'node:test';
import assert from 'node:assert/strict';
import {check,inputs} from './proof.mjs';

test('both two-word proofs, adjoining headers, SSZ bootstrap and historical BLS update',async()=>{
  const r=await check(inputs());
  assert.equal(r.responsesChecked,2);
  assert.equal(r.historicalSignatureVerified,true);
  assert.equal(r.participants,495);
  assert.deepEqual(r.route,[12342693,12334502,12332134]);
  for(const k of ['initialTrustEstablished','longHistoryChecked','operatorIndependenceEstablished',
    'archiveCustodyVerified','executionReplayed','publicCawDeploymentVerified','deploymentEnabled','signingEnabled'])
    assert.equal(r[k],false,k);
});
const flip=s=>s.slice(0,-1)+(s.endsWith('1')?'2':'1');
const cases={
  'one response':x=>x.pairs.pop(),
  'one word missing':x=>x.pairs[0].storageProof.pop(),
  'duplicate key':x=>x.pairs[1].storageProof[1]=x.pairs[1].storageProof[0],
  'wrong key':x=>x.pairs[0].storageProof[0].key=flip(x.pairs[0].storageProof[0].key),
  'changed target value':x=>x.pairs[1].storageProof[1].value=flip(x.pairs[1].storageProof[1].value),
  'wrong child proof':x=>x.pairs[0].storageProof[0].proof=x.pairs[0].storageProof[1].proof,
  'incomplete account branch':x=>x.pairs[1].accountProof.pop(),
  'changed first hop':x=>x.plan.proofs[0].storageProof[0].proof.pop(),
  'wrong target list':x=>x.plan.targets=[12332196],
  'reordered headers':x=>x.plan.headers.reverse(),
  'wrong child slot':x=>x.plan.slot-=32,
  'wrong child root':x=>x.plan.headers[2].parentBeaconBlockRoot=flip(x.plan.headers[2].parentBeaconBlockRoot),
  'changed intervening header':x=>x.parent.stateRoot=flip(x.parent.stateRoot),
  'wrong bootstrap':x=>x.bootstrap=x.plan.bootstrap,
  'wrong committee branch':x=>x.bootstrap.data.current_sync_committee_branch.pop(),
  'different historical clock':x=>x.tipRecord.at+=86400,
  'invalid committee signature':x=>{
    const a=x.tipRecord.update.data.sync_aggregate;
    a.sync_committee_signature=flip(a.sync_committee_signature);
  }
};
for(const [name,modify] of Object.entries(cases))test('reject '+name,async()=>{
  const v=inputs();
  modify(v);
  await assert.rejects(check(v));
});
