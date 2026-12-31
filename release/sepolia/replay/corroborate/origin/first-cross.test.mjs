// Old public fixtures. These checks neither authorize a receipt nor
// assert that any endpoint, reader, clock or custodian is independent.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readSaved,original} from './first-evidence/replay.mjs';
import {historicalLink,historicalMaterial} from './first-archive.mjs';
import {independentExecution,javascriptExecution,corroborate,readLater,
  verifyHistoryRow} from './first-cross.mjs';
import {bootstrapPin} from './common-reader.mjs';

const saved=original();

test('the old comparison stopped and the later signed record can only corroborate it',async()=>{
  assert(!saved.proofAccepted&&saved.originalOutcome==='INCOMPLETE');
  const v=await corroborate();
  assert.equal(v.scope,'POST_CUTOFF_SIGNED_HISTORY_ONLY');
  assert.deepEqual(v.first,saved.first);
  assert.equal(v.execution.hash,saved.later.hash);
  assert.equal(v.execution.height,saved.later.height);
  assert.equal(v.signedState.height,12451951);
  assert.equal(v.signedState.slot,11918816);
  assert.deepEqual(v.signatures,[11918882,11918881]);
  assert.deepEqual(v.participants,[441,454]);
  assert.equal(v.priorRotations,2);
  assert.equal(v.priorSlot,11918368);
  assert.equal(v.externalConfirmations,0);
  for(const k of ['independentCustody','initialTrustEstablished','releaseEnabled',
    'originalCompleted','timestampAuthenticated','originalFailureCauseKnown'])assert.equal(v[k],false);
  assert.deepEqual(original(),saved);
});

test('timestamp positions and actually occupied slots stay distinct',async()=>{
  const a=await historicalLink(historicalMaterial());
  assert.deepEqual(a.positions.map(v=>v.occupied),[11918752,11918720,11918688,11918655]);
  assert.equal(a.positions[3].lookup,11918656);
  assert(!a.allPositionsOccupied&&!a.originalCompleted&&!a.signatureCheckedHere);
  assert(!a.originalFailureCauseKnown&&!a.initialTrustEstablished);
});

test('a missing or substituted header, time overlap or single route stops the earlier comparison',async()=>{
  for(const change of [a=>a.began=saved.cutoff+15,a=>a.reports.pop(),a=>a.reports.reverse(),
    a=>a.reports[0].headers.pop(),
    a=>a.reports[0].headers[1]=a.reports[0].headers[0],
    a=>a.reports[0].headers[3].data.header.message.slot='11918656',
    a=>a.reports[1].proof.storageProof.pop()]){
    const v=historicalMaterial();change(v);await assert.rejects(historicalLink(v));
  }
});

function input(){
  const {blocks,packet:{execution:tip},next,end}=readLater('publicnode');
  const state={hash:tip.hash,height:Number(tip.number),stateRoot:tip.stateRoot};
  return [state,tip,readSaved('execution').block,next,blocks,end];
}

test('both execution readers separately reject changed headers and missing or substituted proof data',async()=>{
  const x=input();
  const ok=await javascriptExecution(...x);
  assert.deepEqual(ok,independentExecution(...x));
  assert.equal(ok[0],saved.later.hash);
  assert.equal(ok[1],x[3].hash);
  for(const alter of [
    ([s,t])=>s.hash=t.parentHash,
    ([,t])=>t.stateRoot=t.receiptsRoot,
    ([,,a])=>a.hash=a.parentHash,
    ([,,a])=>a.number='0x2',
    ([,,,b])=>b.parentHash=b.hash,
    ([,,,,p])=>p.accountProof.pop(),
    ([,,,,p])=>p.storageProof.pop(),
    ([,,,,p])=>p.storageProof[1]=p.storageProof[0],
    ([,,,,p])=>p.storageProof[1].value='0x0'
  ]){
    const args=input();alter(args);
    await assert.rejects(javascriptExecution(...args));
    assert.throws(()=>independentExecution(...args),e=>e.status===1&&
      String(e.stderr).includes('INCOMPLETE. Check execution parent'));
  }
});

test('the later batch needs its own clock order, label, prior point, committee and signatures',async()=>{
  for(const change of [a=>a.began=saved.cutoff+15,a=>a.end=a.began+91,
    a=>a.packet.began=a.began-1,a=>a.packet.schema='caw/sepolia/window-linked/1',
    a=>a.packet.label='lodestar',a=>a.packet.arrived=a.packet.seen,
    (a,p)=>p.slot++, (a,p)=>p.root=saved.first.root,
    (a,p,b)=>b.data.current_sync_committee.pubkeys[0]=b.data.current_sync_committee.pubkeys[1],
    a=>a.packet.update.data.sync_aggregate.sync_committee_signature='0x'+'00'.repeat(96),
    a=>a.packet.proof.storageProof.pop(),
    a=>a.packet.preceding=a.packet.tip]){
    const a=readLater('publicnode'),{bootstrap}=readLater('earlier');
    const point={...bootstrapPin(bootstrap)};
    change(a,point,bootstrap);
    await assert.rejects(verifyHistoryRow(a,'publicnode',point,bootstrap));
  }
  assert.throws(()=>readLater('other'));
});
