import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {parseBoundedJson} from '../../../public/bounded-json.mjs';
import {verifyRotation} from './witnesses.mjs';
const sample=parseBoundedJson(readFileSync(new URL('./rotation.json',import.meta.url),'utf8'));
const root='0xdcc7abecc2a482371f05eb48370994a85ef8d8053f1789e6bbd676d2d7554b81';
const check=data=>verifyRotation(root,11780096,12323565,data,sample.now);

test('real period 1438 to 1439, corroborated start, no implicit release',()=>{
  const r=check(sample);
  assert.equal(r.rotations.length,1);
  assert.deepEqual(r.rotations[0],{from:1438,to:1439,signatureSlot:11780161,participants:483,
    finalizedSlot:11780096,finalizedRoot:root});
  assert.equal(r.executionHash,sample.execution.hash);
  assert.equal(r.initialTrustEstablished,false);
  assert.equal(r.deploymentEnabled,false);
});
for(const [reason,modify] of Object.entries({
  optimistic:d=>d.witnesses.beacon.execution_optimistic=true,
  unfinalized:d=>d.witnesses.beacon.finalized=false,
  disagreement:d=>d.witnesses.beacon.data.root=d.execution.hash,
  otherChain:d=>d.witnesses.chain='0x1',
  alteredChild:d=>d.witnesses.block.parentBeaconBlockRoot=d.execution.hash,
  wrongChild:d=>d.witnesses.block=d.execution,
  staleTip:d=>d.witnesses.finalized=d.witnesses.block,
  missing:d=>d.transitions=[],
  duplicate:d=>d.transitions.push(d.transitions[0]),
  wrongPeriod:(d,t)=>t.signature_slot=d.update.data.signature_slot,
  wrongCommittee:(d,t)=>t.next_sync_committee=d.bootstrap.data.current_sync_committee,
  substitutedProof:(d,t)=>t.next_sync_committee_branch.reverse(),
  badVote:(d,t)=>t.sync_aggregate=d.update.data.sync_aggregate,
  newCommitteeVote:(d,t)=>d.update.data.sync_aggregate=t.sync_aggregate,
  insufficient:(d,t)=>t.sync_aggregate.sync_committee_bits='0x'+'00'.repeat(64),
  wrongFinality:(d,t)=>t.finality_branch.reverse(),
  wrongFork:d=>d.transitions[0].version='fulu'
})) test('refuse '+reason,()=>{
  const d=structuredClone(sample);
  modify(d,d.transitions[0].data);
  assert.throws(()=>check(d));
});

test('two periods reach the same result and authenticate the intervening anchor',()=>{
  const p=parseBoundedJson(readFileSync(new URL('./previous-period.json',import.meta.url),'utf8'));
  const d={...sample,bootstrap:p.bootstrap,witnesses:p.witnesses,transitions:[p.transition,...sample.transitions]};
  const run=()=>verifyRotation('0xcb039f9f97e8da8b189d6640c936936c81e97c5d69f0adff6a3045664c646990',11771904,12315964,d,p.now);
  const r=run();
  assert.deepEqual(r.rotations.map(x=>x.participants),[476,483]);
  assert.equal(r.rotations[1].finalizedRoot,root);
  assert.equal(r.finalizedBeaconRoot,check(sample).finalizedBeaconRoot);
  assert.deepEqual(p.transition.data.next_sync_committee,sample.bootstrap.data.current_sync_committee);
  d.transitions.reverse();
  assert.throws(run,/committee period/);
});
