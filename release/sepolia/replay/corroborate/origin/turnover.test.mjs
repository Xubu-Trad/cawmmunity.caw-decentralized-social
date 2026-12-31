// No private inputs. No committee listed here grants authority to a release.
import test from 'node:test';
import assert from 'node:assert/strict';
import {beforeHandover} from './turnover-download.mjs';
import {verifyRetained,readRetained,inspectPrior,crossCheck} from './turnover-guard.mjs';
import {supplied,savedPair,verifyEarlier} from './period-1455/earlier.mjs';
import {stamp} from './collect.mjs';
import {routes} from './public-committee.mjs';

const roots=['0x9b25c83f6952ec5d236394f0dcbdd3a7235eb797cfadcbcfabdb38565aab65b3',
  '0x92f1c6560350741e8531133d79fea89e9f668106e4aafacb434820ac1fd92775'];
const expected=()=>supplied().answers[0].step.data.next_sync_committee;

test('retained commitments bind both rosters even if the old signed update is not the first epoch',async()=>{
  const {report:r}=await verifyEarlier();
  assert.deepEqual(r.slots,[11918368,11918816]);
  assert.deepEqual(r.roots,roots);
  assert.deepEqual(r.changes[0],r.changes[1]);
  const change=r.changes[0];
  assert.equal(change.finalizedSlot,11914112);
  assert.equal(change.finalizedSlot-8192*1454,92*32);
  assert(change.participants===454&&change.signatureSlot===11914192);
  assert.equal(r.externalConfirmations,0);
  assert(!r.independentCustody&&!r.initialTrustEstablished&&!r.releaseEnabled);
});

test('JS and Geth each veto an altered held state, wrong period, stale order or substituted successor',()=>{
  assert.deepEqual(verifyRetained(savedPair(),expected()),roots);
  assert.deepEqual(readRetained(savedPair(),expected()),roots);
  for(const edit of [
    a=>a.reverse(),a=>a[1]=a[0],a=>a[0].slot-=8192,a=>a[1].root=a[0].root,
    a=>a[0].bootstrap.data.current_sync_committee_branch[1]=a[0].root,
    a=>a[1].bootstrap.data.current_sync_committee_branch.pop(),
    a=>a[1].bootstrap.data.current_sync_committee_branch[0]=a[1].root,
    a=>a[0].bootstrap.data.header.execution_block_hash=a[0].root,
    a=>a[1].bootstrap.data.header.execution_branch.pop(),
    (a,next)=>next.aggregate_pubkey=next.pubkeys[1],
    (a,next)=>next.pubkeys[511]=next.pubkeys[0],
    (a,next)=>next.pubkeys.reverse(),
    (a,next)=>next.pubkeys.pop()
  ]){
    const held=savedPair(),next=expected();edit(held,next);
    assert.throws(()=>verifyRetained(held,next));
    assert.throws(()=>readRetained(held,next),e=>e.status===1&&
      String(e.stderr).includes('INCOMPLETE. Check retained committee evidence.'));
  }
});

test('public proof cannot choose a new roster or change the signed step after a match',()=>{
  for(const edit of [
    a=>a.chain=1,a=>a.period++,a=>a.end=a.began+91,
    a=>a.end=a.began=stamp(8192*1455)-15,
    a=>a.answers.pop(),a=>a.answers.reverse(),a=>a.answers[0].user='fictional',
    a=>a.answers[0].base=a.answers[0].step,
    a=>a.answers[0].step.data.next_sync_committee_branch[0]=roots[0],
    a=>a.answers[0].step.data.next_sync_committee.pubkeys.reverse(),
    a=>a.answers[0].step.data.finality_branch.pop(),
    a=>a.answers[0].step.data.sync_aggregate.sync_committee_bits='0x'+'00'.repeat(64),
    a=>a.answers[1].step.data.sync_aggregate.sync_committee_signature='0x'+'00'.repeat(96),
    a=>a.answers[1].step.data.signature_slot='11918881'
  ]){
    const set=supplied();edit(set);assert.throws(()=>inspectPrior(savedPair(),set));
  }
  assert.throws(()=>crossCheck(savedPair(),supplied(),{slot:1455*8192},[]));
});

test('outgoing requests are fixed, limited to two public answers per route and stop before the change',async()=>{
  const s=supplied(),seen=[];
  const get=async(url,options)=>{
    assert.equal(options,undefined);
    const a=s.answers.find(v=>url.startsWith(routes[v.label][0]+'/eth/v1/beacon/light_client/'));
    assert(a);
    seen.push(url);
    if(url.endsWith('/updates?start_period=1454&count=1'))return [a.step];
    assert(url.endsWith('/bootstrap/0x6de6ce259f1857dc1d3f384a218f674fd6312f8ccdfbc5ea6fb3c5c215f41be8'));
    return a.base;
  };
  let i=0;
  const answer=await beforeHandover(get,()=>i++?s.end:s.began);
  assert.deepEqual(answer,s);
  assert.equal(new Set(seen).size,4);
  assert.equal(seen.length,4);
  await assert.rejects(beforeHandover(get,()=>stamp(1455*8192)-15));
  assert.equal(seen.length,4);
  await assert.rejects(beforeHandover(async()=>[],()=>s.began));
});
