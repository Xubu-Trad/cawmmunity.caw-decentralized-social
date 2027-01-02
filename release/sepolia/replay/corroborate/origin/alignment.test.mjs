// Public records and deliberate changes only. No participant material.
import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {hash} from './collect.mjs';
import {decode} from '../../independent/anchor.mjs';
import {alignment,checkRecord,clockRefusal,priorRecords,sample} from './alignment/public.mjs';
import {route} from './alignment/capture.mjs';

const flip=s=>s.slice(0,-1)+(s.endsWith('0')?'1':'0');

test('even a one-slot execution gap cannot cure an observed two-second signature age',()=>{
  const bytes=readFileSync(new URL('./alignment/clock-edge.json',import.meta.url));
  assert.equal(hash(bytes),'df6f397da6b5c898684ea7df6114d057c511b4670f6b5c7e4ef999d999585f63');
  const b=decode(bytes);
  assert.equal(b.responses[0].head.value.data.finalized.epoch,'372753');
  for(const p of b.responses){
    assert.equal(+p.header.value.data.header.message.slot,11928096);
    assert.equal(Number(p.execution.slotNumber),11928095);
  }
  assert.throws(()=>alignment(b),/signature too close/);
});

test('frozen head, order, clocks and both routes are mandatory',()=>{
  const raw=sample(0);
  assert.equal(alignment(raw).slot,11928000);
  const reject=(edit)=>{const b=structuredClone(raw);edit(b.responses,b);assert.throws(()=>alignment(b))};
  reject((a,b)=>b.chain=1);
  reject(a=>a.pop());
  reject(a=>a.reverse());
  reject(a=>a[1]=a[0]);
  for(const i of [0,1]){
    for(const change of [
      p=>p.head.value.execution_optimistic=true,
      p=>p.header.value.data.canonical=false,
      p=>p.header.value.execution_optimistic=true,
      p=>p.header.value.data.header.message.state_root=flip(p.header.value.data.header.message.state_root),
      p=>p.head.value.data.finalized.root=flip(p.head.value.data.finalized.root),
      p=>p.head.value.data.finalized.epoch='372751',
      p=>p.finality.value.data.finality_branch[0]=flip(p.finality.value.data.finality_branch[0]),
      p=>p.finality.value.data.signature_slot='11928089',
      p=>p.update.value.push(p.update.value[0]),
      p=>p.header.at=p.head.at-1,
      p=>p.end=p.began+91,
      p=>p.execution.hash=flip(p.execution.hash)
    ])reject(a=>change(a[i]));
  }
  // A consistent record may be too old at the time of presentation.
  reject(a=>a.forEach(p=>{
    p.began+=900;p.end+=900;
    for(const k of ['head','header','finality','update'])p[k].at+=900;
  }));
});

test('public request shape never carries an observed root, height or account',async()=>{
  for(const [i,p] of sample(0).responses.entries()){
    let step=0;
    const get=async (url,body)=>{
      const u=new URL(url);
      assert.equal(u.protocol,'https:');
      assert(!u.hash&&!u.username&&!u.password);
      const paths=['/eth/v1/beacon/states/head/finality_checkpoints','/eth/v1/beacon/headers/finalized',
        '/eth/v1/beacon/light_client/finality_update','/eth/v1/beacon/light_client/updates?start_period=1455&count=1'];
      const j=step++;
      if(j<4){
        assert.equal(body,undefined);
        assert.equal(u.pathname+u.search,paths[j]);
        return p[['head','header','finality','update'][j]].value;
      }
      assert(j===4||j===5);
      assert.equal(u.search,'');
      assert.deepEqual(body,j===4?{jsonrpc:'2.0',id:1,method:'eth_chainId',params:[]}:
        {jsonrpc:'2.0',id:2,method:'eth_getBlockByNumber',params:['finalized',false]});
      return {jsonrpc:'2.0',id:body.id,result:j===4?'0xaa36a7':p.execution};
    };
    // The injected response is historical by design. A wall clock must
    // never let these test responses become a new live observation.
    await route(i,get).catch(err=>{assert.match(err.message,/stale|age|timestamp|time window/i)});
    assert.equal(step,6);
    await assert.rejects(route(i,async()=>{throw Error('interrupted')}),/interrupted/);
  }
});

test('two rotations from each retained root still leave an unproved parent link',async()=>{
  const prior=await priorRecords();
  const b=sample(0),v=checkRecord(prior,b);
  assert.deepEqual(prior.held.map(p=>p.slot),[11918368,11918816]);
  assert.equal(v.gap,3);
  assert.equal(v.outcome,'INCOMPLETE_PARENT_LINK');
  assert.deepEqual(v.routes.map(r=>[r.rotationVotes,r.signature,r.votes]),
    [[441,11928087,448],[441,11928066,448]]);
  assert.equal(v.height,12460071);
  assert.throws(()=>checkRecord(prior,sample(1)),/signature too close/);
  const r=clockRefusal(prior);
  assert.deepEqual(r.ages,[11,24]);
  assert.equal(r.outcome,'INCOMPLETE_CLOCK');
  assert.equal(r.historicalSecondRouteOnly.slot,11928128);
  assert.equal(r.historicalSecondRouteOnly.signature,11928193);
  // Matching services are insufficient. Change both responses identically.
  for(const edit of [
    p=>p.update.value[0].data.next_sync_committee_branch[2]=flip(p.update.value[0].data.next_sync_committee_branch[2]),
    p=>p.finality.value.data.finality_branch[2]=flip(p.finality.value.data.finality_branch[2]),
    p=>p.finality.value.data.sync_aggregate.sync_committee_signature=flip(p.finality.value.data.sync_aggregate.sync_committee_signature),
    p=>p.execution.stateRoot=flip(p.execution.stateRoot)
  ]){
    const fake=structuredClone(b);
    fake.responses.forEach(edit);
    assert.equal(alignment(fake).slot,11928000);
    assert.throws(()=>checkRecord(prior,fake));
  }
});
