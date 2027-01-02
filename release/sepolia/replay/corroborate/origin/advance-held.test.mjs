import assert from 'node:assert/strict';
import {refusedByExecution} from '../reader-failure.mjs';
import test from 'node:test';
import {mkdtempSync,rmSync,existsSync,statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {open,store,encode,stamp} from './collect.mjs';
import {validate} from './advance-source.mjs';
import {pair,checkBefore,sealed,verify,viaGeth,run,forRoots} from './advance-held.mjs';
import {resume,restart} from './advance-restart.mjs';
import {file,capture,simulated,id,historicalNow as when} from './advance-test-data.mjs';

test('recheck public diagnostic using both readers without reserving or exporting it',async()=>{
  const c=capture();
  const {report}=await verify(c,false);
  assert.deepEqual(report,open(file('renewal-check/historical.json'),
    '426faf80f9a760a0cde8ffabb36dd79a3a1a36443430032cf07fb6d407b03138'));
  assert.equal(report.priorProofDigestChecked,false);
  assert.equal(report.independentCustody,false);
  assert.equal(report.initialTrustEstablished,false);
  const p=await pair(c,when,true);
  assert.throws(()=>sealed(c,p,p.collected+45));
  await assert.rejects(pair({...c,local:true},when,true));
  await assert.rejects(pair({...c,right:c.left},when,true));
  await assert.rejects(pair(c,p.ends,true));
  assert.deepEqual(await pair(c,p.ends,false),p);
  await assert.rejects(pair(c,p.collected-1,false));
});

test('each of six occupied beacon words and the earlier execution hash must verify',async()=>{
  const c=capture();
  const p=await pair(c,when,true);
  for(const which of ['left','right']){
    for(const kind of ['roots','blocks']){
      const row=c[which];
      for(const [i] of row[kind].storageProof.entries()){
        const x=structuredClone(row);
        x[kind].storageProof[i].value='0x0';
        await assert.rejects(validate(c.peer,x,when,true));
      }
    }
  }
  c.right.roots.storageProof[3].value='0x0';
  assert.throws(()=>viaGeth(c.peer,c.left,c.right,p,false),refusedByExecution);
});

test('prior receipt order, state roots, client sessions and local finality bind the pair',async()=>{
  for(const mutate of [
    c=>c.left.head.stateRoot=c.peer.root,
    c=>c.right.blocks.accountProof.pop(),
    c=>c.left.client.after.data.is_optimistic=true,
    c=>c.right.client.first.finalized=false,
    c=>c.right.client.selected.data.canonical=false,
    c=>c.right.client=null,
    c=>c.right.source='tenderly',
    c=>c.received=stamp(c.peer.finalized),
    c=>c.received=c.left.began,
    c=>c.error=0,c=>c.error=61,
    c=>c.right.client.began=c.right.client.at=c.left.client.at,
    c=>c.left.at=c.left.began+91,
    c=>c.left.client.chain.data.genesis_time='0',
    c=>c.peer.root=c.peer.signedRoot
  ]){
    const c=simulated();mutate(c);
    await assert.rejects(pair(c,when,true),undefined,String(mutate));
  }
});

test('bind reservation before proof and require original proof on the actual holder path',async()=>{
  const c=simulated();
  const p=await pair(c,when,true);
  assert.throws(()=>sealed(c,p,p.collected+2));
  c.seal=sealed(c,p,p.collected+3);
  checkBefore(c,p,when,true);
  for(const change of [
    x=>x.seal=null,x=>x.seal.at=x.next.frame.at-2,
    x=>x.seal.first=x.seal.second,x=>x.prior.early.at++,
    x=>delete x.prior.transitions,x=>x.peer.checkpoint='1'.repeat(64),
    x=>x.next.frame.at=p.ends,x=>x.next.frame.at=when+1,
    x=>x.next.frame.tip.data.finalized_header.beacon.state_root=x.peer.root,
    x=>x.next.transitions=[{},{}],x=>x.seal.previousReceived--,x=>x.right.began--
  ]){
    const x=structuredClone(c);change(x);
    assert.throws(()=>checkBefore(x,p,when,true),undefined,String(change));
  }
  assert.throws(()=>checkBefore(c,p,p.ends,true));
  const changed=structuredClone(c);
  changed.next.frame.tip.data.sync_aggregate.sync_committee_signature='0x'+'00'.repeat(96);
  await assert.rejects(verify(changed,false));
  const conflict=structuredClone(c);
  conflict.next.start.data.header.beacon.state_root=c.peer.signedRoot;
  await assert.rejects(verify(conflict,false));
});

test('use an outgoing bridge only when a specific starting point needs it',()=>{
  const from={slot:16000},old={slot:16128},next={slot:16448};
  const one=(slot,bridge)=>[{update:{data:{finalized_header:{beacon:{slot:String(slot)}}}},bridge}];
  const bridge={root:'earlier',bootstrap:{}};
  assert.deepEqual(forRoots(from,old,one(16032,bridge)),{
    before:one(16032,null),steps:one(16032,bridge)});
  assert.deepEqual(forRoots(from,next,one(15968,bridge)),{before:one(15968,bridge),steps:[]});
  assert.throws(()=>forRoots(from,next,[]));
  assert.throws(()=>forRoots(from,next,one(16128,bridge)));
  assert.throws(()=>forRoots(from,old,one(15968,null)));
});

test('simulated two clients, retention, cold restart and stale/rollback refusals',async t=>{
  const c=simulated();
  const p=await pair(c,when,true);
  const dir=mkdtempSync(join(tmpdir(),'test-renew-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const add=(n,value)=>[join(dir,n),store(join(dir,n),encode(value))];
  const base=[String(c.received),String(c.error),...add('p',c.peer),...add('l',c.left),...add('r',c.right)];
  t.mock.timers.enable({apis:['Date'],now:(p.collected+4)*1000});
  const seal=join(dir,'hold');
  const h=await run(['prepare',...base,seal]);
  assert.equal(h.initialTrustEstablished,false);
  const path=join(dir,'private');
  const bundle=[...base,seal,h.pin,...add('prior',c.prior),...add('later',c.next)];
  t.mock.timers.setTime(when*1000);
  await assert.rejects(run(['historical',...bundle,path]));
  assert(!existsSync(path));
  const r=await run(['current',...bundle,path]);
  assert.equal(r.priorProofDigestChecked,true);
  assert.equal(r.independentCustody,false);
  assert.equal(statSync(path).mode&0o777,0o600);
  const args=[path,r.retained,r.previous,r.nextReference,String(r.received),'1'];
  const dest=join(dir,'resumed');
  const reply=restart(['current',...args,dest]);
  assert.equal(reply.reference,r.nextReference);
  assert.deepEqual(open(join(dest,'reference.json'),reply.reference),
    open(path,r.retained).subsequent);
  assert.equal(id(open(join(dest,'proof.json'),reply.proof)),reply.proof);
  assert.throws(()=>restart(['current',...args,dest]));
  const record=open(path,r.retained);
  for(const change of [x=>x.previous='1'.repeat(64),x=>x.at++,x=>x.error++,x=>x.subsequent.height--,
    x=>x.packet.early.at--,x=>x.wallet=true,x=>x.packet.transitions.push({})]){
    const a=structuredClone(record);change(a);
    assert.throws(()=>resume(a,r.previous,r.nextReference,r.received,1,when,true));
  }
  assert.throws(()=>resume(record,r.previous,r.nextReference,r.received,2,when,true));
  assert.throws(()=>resume(record,r.previous,'3'.repeat(64),r.received,1,when,true));
  t.mock.timers.setTime(reply.expiresExclusive*1000);
  assert.throws(()=>restart(['current',...args,dest+'2']));
  assert(!existsSync(dest+'2'));
  assert.equal(restart(['historical',...args]).scope,'HISTORICAL_NO_OUTPUT');
  await assert.rejects(run(['current',...bundle,path+'2']));
  assert(!existsSync(path+'2'));
});
