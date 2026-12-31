// The selected digest predates the refetch. Public historical fixtures only.
import assert from 'node:assert/strict';
import test from 'node:test';
import {examplePair,replayMissing} from './boundary-example.mjs';
import {getBoundary,scheduledSlot} from './boundary-public.mjs';
import {recoverPrior} from './boundary-restore.mjs';
import {routes} from './public-committee.mjs';
import {decode} from '../../independent/anchor.mjs';
import {hash,stamp,encode} from './collect.mjs';

const {left,right,s,held}=examplePair();
const a=decode(left),b=decode(right),t=Math.max(a.end,b.end);
const prior=s.prior;
const flip=x=>x.slice(0,-1)+(x.endsWith('1')?'2':'1');
const altered=(bytes,change)=>{const v=decode(bytes);change(v);return encode(v)};

test('all collectors use just the clock boundary and the service header, never a reader selection',async()=>{
  for(const p of [a,b]){
    const base=routes[p.label][0]+'/eth/v1/beacon/';
    const requests=[[base+'headers/'+prior.slot,p.header],
      [base+'light_client/bootstrap/'+prior.root,p.bootstrap]];
    const times=[p.began,p.end];
    const result=await getBoundary(p.label,async(...args)=>{
      const [url,value]=requests.shift();
      assert.deepEqual(args,[url]);
      return value;
    },()=>times.shift());
    assert.deepEqual(result,p);
    assert(!requests.length&&!times.length);
  }
  await assert.rejects(getBoundary('other',()=>assert.fail()));
  let probes=0;
  await assert.rejects(getBoundary('publicnode',async()=>{probes++;return b.header},()=>t+8192*12));
  assert.equal(probes,1);
});

test('the public period is unambiguous only outside the clock margin',()=>{
  const edge=stamp(prior.slot+3*8192);
  assert.equal(scheduledSlot(edge-16),prior.slot);
  for(const at of [edge-15,edge-1,edge,edge+14])assert.throws(()=>scheduledSlot(at));
  assert.equal(scheduledSlot(edge+15),prior.slot+8192);
  for(const at of [t-1,edge-15,edge+16])assert.throws(()=>recoverPrior(held,left,right,at));
});

test('equivalent presentations agree on the SSZ state but only an exact prior encoding is restored',()=>{
  const one=encode(a.bootstrap),two=encode(b.bootstrap);
  assert.deepEqual(a.bootstrap,b.bootstrap);
  assert(!one.equals(two));
  assert.equal(hash(two),prior.digest);
  assert(recoverPrior(held,left,right,t).equals(two));
  const other=altered(held,x=>x.prior.digest=hash(one));
  assert(recoverPrior(other,left,right,t).equals(one));
  const bothDifferent=altered(right,x=>x.bootstrap=a.bootstrap);
  assert.throws(()=>recoverPrior(held,left,bothDifferent,t),/earlier bytes unavailable/);
  for(const update of [
    x=>x.prior.digest=flip(prior.digest),x=>x.prior.root=flip(prior.root),x=>x.prior.slot+=32,
    x=>x.heldAt=a.began,x=>x.heldAt=stamp(prior.slot)+3585,x=>x.chain=1,x=>x.name='unwanted']){
    assert.throws(()=>recoverPrior(altered(held,update),left,right,t),String(update));
  }
});

test('one sound copy cannot cover an absent, relabeled, optimistic, delayed or inconsistent route',()=>{
  for(const candidate of [left,Buffer.alloc(0),Buffer.concat([right,Buffer.from(' ')]),
    altered(right,x=>x.header.execution_optimistic=true),
    altered(right,x=>x.header.finalized=false),
    altered(right,x=>x.began=x.end-91),
    altered(right,x=>x.end=t+1),
    altered(right,x=>x.label='publicnode'),
    altered(right,x=>x.header.data.root=flip(prior.root)),
    altered(right,x=>x.bootstrap.data.current_sync_committee.pubkeys.reverse()),
    altered(right,x=>x.bootstrap.data.current_sync_committee_branch.reverse())]){
    assert.throws(()=>recoverPrior(held,left,candidate,t));
  }
});

test('recovered earlier committee reaches both public points but never replaces the trust decision',async()=>{
  const result=await replayMissing();
  assert.equal(result.scope,'HISTORICAL_ONLY');
  assert.deepEqual([result.prior.slot,result.rotationCount,result.start.slot,result.end.slot,result.end.height,result.historyRows],
    [11894784,2,11918048,11918112,12451322,4]);
  assert.equal(result.start.root,s.reference.root);
  assert.equal(result.end.root,'0x2709e040ed4339aa4857fc41821a123bab5d692801907ea8ae9e1aa1f37ab70c');
  assert.equal(result.externalConfirmations,0);
  assert(!result.initialTrustEstablished&&!result.independentCustody&&!result.freshResult&&!result.releaseEnabled);
});
