import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyFinality} from './finality.mjs';
const data=JSON.parse(readFileSync(new URL('./finality.json',import.meta.url)));
const root='0x9f43aa96c6e04cfb51cf5292de6d0ffd82d3b0bb7728504713cbc55bbabd6210';
const now=1797194800;
const flip=h=>h.slice(0,-1)+(h.endsWith('0')?'1':'0');
test('public Gloas proof links to the parent execution block',()=>{
  const r=verifyFinality(root,data,now);
  assert.equal(r.participants,495);
  assert.equal(r.finalizedSlot,11788352);
  assert.equal(r.finalizedBeaconRoot,'0xcedff3467358d5aa1aab8fe670c871bf1a55d6893dfacc3b01ffbe81848b66fa');
  assert.equal(r.executionBlock,12331340);
  assert.equal(r.deploymentEnabled,false);
  assert.equal(r.initialTrustEstablished,false);
});
test('requires the right root and time window',()=>{
  assert.throws(()=>verifyFinality(flip(root),data,now),/trusted root/);
  for(const t of [now-300,now+3601]) assert.throws(()=>verifyFinality(root,data,t),/time window/);
});
for(const [name,change] of Object.entries({
  fork:(_,__,d)=>d.update.version='fulu',
  committee:b=>b.current_sync_committee.pubkeys.reverse(),
  membership:b=>b.current_sync_committee_branch.reverse(),
  participation:(_,u)=>u.sync_aggregate.sync_committee_bits='0x'+'ff'.repeat(42)+'1f'+'00'.repeat(21),
  voters:(_,u)=>u.sync_aggregate.sync_committee_bits='0x'+'ff'.repeat(64),
  signature:(_,u)=>u.sync_aggregate.sync_committee_signature=flip(u.sync_aggregate.sync_committee_signature),
  signedHeader:(_,u)=>u.attested_header.beacon.proposer_index='11',
  finality:(_,u)=>u.finality_branch.reverse(),
  finalHeader:(_,u)=>u.finalized_header.beacon.parent_root=flip(u.finalized_header.beacon.parent_root),
  bid:(_,u)=>u.finalized_header.execution_branch.pop(),
  attestedBid:(_,u)=>u.attested_header.execution_branch.reverse(),
  execution:(_,u,d)=>d.execution.gasUsed='0x0',
  ordering:(_,u)=>u.signature_slot=u.attested_header.beacon.slot
})) test('rejects changed '+name,()=>{
  const copy=structuredClone(data);
  change(copy.bootstrap.data,copy.update.data,copy);
  assert.throws(()=>verifyFinality(root,copy,now));
});
