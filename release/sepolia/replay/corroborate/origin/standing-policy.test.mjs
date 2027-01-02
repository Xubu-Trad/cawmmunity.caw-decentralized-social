import test from 'node:test';
import assert from 'node:assert/strict';
import {example} from './standing-fixture.mjs';
import {stamp} from './parent-line.mjs';
import {retain,preflight,compareReader,proveEarlier} from './standing-source.mjs';

test('recompute three historical Sepolia header pairs and preserve expiry',()=>{
  const {input,now}=example();
  const {expected,expiresExclusive}=preflight(input,now,false);
  assert.deepEqual(expected.map(r=>r.slot),[11840384,11843488,11843776]);
  assert.deepEqual(expected.map(r=>r.signatureSlot),[11840450,11843553,11843849]);
  assert.deepEqual(expected.map(r=>r.rotations),[0,0,0]);
  assert.equal(expiresExclusive,stamp(11843776)+1798);
  assert.deepEqual(preflight(input,expiresExclusive-1,true).expected,expected);
  assert.throws(()=>preflight(input,expiresExclusive,true));
  assert.throws(()=>preflight(input,now+86400,true));
  assert.deepEqual(preflight(input,now+86400,false).expected,expected);
});

test('reopen both histories against all three earlier roots, timestamps and the original execution hash',async()=>{
  const {input,now}=example();
  const result=await proveEarlier(input,now,false);
  assert.equal(result.hash,input.current.tip.hash);
  assert.equal(result.signedRoot,input.current.tip.root);
  assert.equal(result.height,input.current.tip.height);
  assert.equal(result.root,input.current.point.root);
});

const copy=x=>JSON.parse(JSON.stringify(x));
const replacement='0x'+'a'.repeat(64);
const {input:base,now}=example();

test('starting root and state must both match, including receipt order and network',()=>{
  const {peer,prior,state,received,error}=base.origin;
  const expected={slot:peer.slot,root:peer.root,state};
  for(const change of [{slot:peer.slot+32},{root:replacement},{state:replacement},{fake:true}]){
    assert.throws(()=>retain(peer,prior,{...expected,...change},received,error));
  }
  assert.throws(()=>retain({...peer,network:1},prior,expected,received,error));
  assert.throws(()=>retain(peer,{...prior,success:true},expected,received,error));
  assert.throws(()=>retain(peer,prior,expected,prior.early.at+2*error,error));
  assert.throws(()=>retain(peer,prior,expected,stamp(peer.slot)+3600-error,error));
  assert.throws(()=>retain(peer,prior,expected,received,0));
});

test('substitutions between the retained origin, ledger, proof prefix and later observation fail',()=>{
  for(const change of [
    x=>x.origin.state=replacement,
    x=>x.origin.prior.early.tip.data.finalized_header.beacon.body_root=replacement,
    x=>x.origin.genesisRoot=replacement,
    x=>x.first.entry.originEvidence='a'.repeat(64),
    x=>x.complete.entry.controls.push('b'.repeat(64)),
    x=>x.before.length++,
    x=>x.before.previous=x.after.previous,
    x=>x.after.ledger=x.before.ledger,
    x=>x.before.received++,
    x=>x.after.frame.tip.data.finalized_header.beacon.state_root=replacement,
    x=>x.after.frame.execution.gasUsed='0x1',
    x=>x.after.frame.tip.data.signature_slot=String(11843890),
    x=>x.after.transitions.push({}),
    x=>x.after.history.left.head.hash=replacement,
    x=>delete x.after.history.right
  ]){
    const x=copy(base);change(x);assert.throws(()=>preflight(x,now,false));
  }
});

test('no archive-first ordering, repeated update, marginal cutoff, missing parent or later operator override',()=>{
  for(const change of [
    x=>x.current.cut=x.before.received+4,
    x=>x.current.reserved=stamp(11843849)-4,
    x=>x.current.tip.signatureSlot=11843849,
    x=>x.parents.pop(),
    x=>x.parents[1].began=x.after.received+4,
    x=>x.parents[0].at=x.current.point.expires,
    x=>x.older[0].checkpoint=x.origin.peer.checkpoint,
    x=>x.older[1].hash=replacement,
    x=>x.current.tip.height++,
    x=>x.current.tip.stateRoot=replacement,
    x=>x.current.error++,
    x=>x.current.point.expires++
  ]){
    const x=copy(base);change(x);assert.throws(()=>preflight(x,now,false));
  }
});

test('verify history on both sides even if the other client has intact evidence',async()=>{
  for(const side of ['left','right']){
    for(const change of [
      z=>z.blocks.storageProof[0].value='0x1',
      z=>z.roots.storageProof[1].proof.pop(),
      z=>z.roots.storageProof[3].value='0x1',
      z=>z.roots.storageProof[4].proof=[],
      z=>z.roots.storageProof.pop(),
      z=>z.source='publicnode',
      z=>z.client=null,
      z=>z.began=base.current.reserved+4
    ]){
      const x=copy(base);change(x.after.history[side]);
      await assert.rejects(()=>proveEarlier(x,now,false));
    }
  }
});

test('compare the actual result of every reader, not a caller-supplied vote',()=>{
  for(const row of preflight(base,now,false).expected){
    const {state,...result}=row;
    compareReader(row,{...result,participants:342});
    for(const change of [{participants:341},{participants:513},{slot:row.slot+32},
      {rotations:1},{signatureSlot:row.signatureSlot+1},{stateRoot:state},{root:state},
      {hash:state},{claimedAgreement:true}]){
      assert.throws(()=>compareReader(row,{...result,participants:342,...change}));
    }
  }
});
