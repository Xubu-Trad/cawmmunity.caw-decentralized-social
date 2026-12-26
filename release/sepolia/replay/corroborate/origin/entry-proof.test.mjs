import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {example} from './entry-example.mjs';
import {provenance,observation,freeze,checkOrder,verifyEntry} from './entry-proof.mjs';
import {stamp} from './collect.mjs';
function sample(dir='reopened/short'){
  const file=s=>JSON.parse(readFileSync(new URL(dir+'/'+s+'.json',import.meta.url),'utf8'));
  return example(file('origin'),file('header'),file('follow'));
}
const zero='0x'+'00'.repeat(32);

test('two private station shapes and one genuine retained execution proof, simulated times only',async()=>{
  const {policy,a,b,lock,proof,now,error}=await sample(),{point}=lock;
  assert.equal(point.slot,11875680);
  assert.equal(point.finalized,11875744);
  assert.equal(point.height,12412842);
  assert.equal(point.root,'0x16e3d90f14ac6d470ece95bfde7a3aadb43a29861b4d3b7aa7344e244d7c1432');
  assert.equal(point.expires,stamp(point.finalized)+1800-error);
  assert.equal(point.expires,1798244313);
  checkOrder(lock,proof,now,false);
  assert.throws(()=>provenance(policy,true));
  await assert.rejects(freeze(policy,a,b,error,lock.held.at,now,true));
});

test('do not promote a repeated witness, a shared origin, archive influence or an absent dependency record',async()=>{
  const {policy,a,b,lock,now,error}=await sample();
  for(const change of [
    p=>p.b.record=p.a.record,p=>p.a.controls=p.b.controls,p=>p.b.controls.push(p.excluded[0]),
    p=>p.a.controls=[],p=>p.b.controls.push(p.b.record),p=>p.a.received=p.at+1,
    p=>p.a.controls.push('unknown'),p=>p.a.method='server',p=>p.network=1,p=>p.excluded=[]]){
    const v=structuredClone(policy);change(v);assert.throws(()=>provenance(v,false));
  }
  await assert.rejects(freeze(policy,a,a,error,lock.held.at,now,false));
  await assert.rejects(freeze(policy,b,a,error,lock.held.at,now,false));
  const c=structuredClone(b);
  c.client=structuredClone(a.client);
  c.began=a.began;c.at=a.at;
  await assert.rejects(freeze(policy,a,c,error,lock.held.at,now,false));
});

test('a faulty station, unproved timestamp, substituted state or different network stops before consensus',async()=>{
  const {policy,a,b,lock,now,error}=await sample();
  for(const change of [
    x=>x.policy='8'.repeat(64),x=>x.side='a',x=>x.network=1,x=>x.began=policy.at,
    x=>x.client.before.data.is_syncing=true,x=>x.client.after.data.el_offline=true,
    x=>x.client.before.data.is_optimistic=true,x=>x.client.chain.data.genesis_time='1',
    x=>x.client.selected.data.root=zero,x=>x.client.last.finalized=false,
    x=>x.proof.storageProof[0].value='0x1',x=>x.proof.storageProof[1].value='0x1',
    x=>x.proof.storageProof.pop(),x=>x.proof.accountProof.pop(),x=>x.head.stateRoot=zero,
    x=>x.head.hash=zero,x=>x.client.at=x.at+1,x=>x.at=now+1]){
    const dst=structuredClone(b);change(dst);
    await assert.rejects(freeze(policy,a,dst,error,lock.held.at,now,false));
  }
  await assert.rejects(observation(policy,b,'b',now,false,61));
  await assert.rejects(freeze(policy,a,b,error,b.at+2*error,now,false));
});

test('a warm copy cannot pass in place of the earlier reservation, exact signature target or a current sample',async()=>{
  const {policy,a,b,lock,proof,now,error}=await sample();
  const limit=lock.point.expires;
  checkOrder(lock,proof,limit-1,true);
  assert.throws(()=>checkOrder(lock,proof,limit,true));
  checkOrder(lock,proof,limit+1,false);
  for(const change of [
    x=>x.began=lock.held.at+2*error,x=>x.frame.at=limit,x=>x.frame.at=x.began-1,
    x=>x.lock='1'.repeat(64),x=>x.frame.execution.hash=zero,x=>x.frame.execution.stateRoot=zero,
    x=>x.start.data.header.beacon.parent_root=zero,x=>x.frame.tip.data.finalized_header.beacon.slot='11875776',
    x=>x.transitions=[{},{}],x=>x.summary=true]){
    const v=structuredClone(proof);change(v);assert.throws(()=>checkOrder(lock,v,limit+1,false));
  }
  const altered=structuredClone(lock);altered.held.error=error-1;
  await assert.rejects(verifyEntry(policy,a,b,altered,proof,now,false));
  await assert.rejects(verifyEntry(policy,a,b,lock,proof,now,true));
});

test('the saved 14 second observation fails after both readers check the original evidence',async()=>{
  const {policy,a,b,lock,proof,now,error}=await sample();
  assert.equal(error,15);
  assert.equal(proof.frame.at-stamp(11875809),14);
  await assert.rejects(verifyEntry(policy,a,b,lock,proof,now,false),
    {code:'ERR_ASSERTION',message:'signature time overlaps clock uncertainty'});
});

test('both consensus implementations check the recorded signed header and execution binding offline',async()=>{
  const {policy,a,b,lock,proof,now}=await sample('rotation-five/earlier');
  const result=await verifyEntry(policy,a,b,lock,proof,now,false);
  assert.equal(result.mode,'local-pair');
  assert.equal(result.tip.signatureSlot,11880578);
  assert.equal(proof.frame.at-stamp(result.tip.signatureSlot),110);
  assert.equal(result.tip.participants,487);
  assert.equal(result.tip.slot,11880512);
  assert.equal(result.tip.height,12417300);
  assert.equal(result.tip.hash,lock.point.hash);
  assert.equal(result.tip.stateRoot,lock.point.stateRoot);
  const later=structuredClone(proof);
  later.frame.tip.data.signature_slot=String(result.tip.signatureSlot-1);
  await assert.rejects(verifyEntry(policy,a,b,lock,later,now,false));
});
