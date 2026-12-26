import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempDisposableSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {tree} from '../../beacon/header.mjs';
import {store,encode} from './collect.mjs';
import {file,point,record,origin,short,later} from './operator-fixture.mjs';
import {agree,compare} from './observers.mjs';

const edit=(x,fn)=>{const y=structuredClone(x);fn(y);return y};
const second=edit(record,x=>{x.at++;x.began++});
const external=[
  file('origins.json'),'eccd24e86df5751ed798aec86a776b6970a984370ab450e35bd9e0a4fb7d5648',
  file('renewal/origin.json'),'be3e989de88dded8d61811916c5c214ab8a85073571f01061d1287921856558d',
  file('header-source.json'),'bb6bc0c0b30caaed9fe7c78f41e2ae30fe21da4e3cc2d8f3b1e547af4ed0d053',
  file('renewal/header.json'),'38098ba0ea7ceaaa2326ad89fb206c23871955bc10e184312ec0739d791cdd5f',
  file('renewal/short.json'),'e31e77f686cf0fa7da7a65835cb1ad59e8c4fb56225a16c1937dd1afa66c116b'];
const write=(w,k,x)=>{
  const path=join(w.path,k);
  return [path,store(path,encode(x))];
};
function files(t){
  const w=mkdtempDisposableSync(join(tmpdir(),'observer-check-'));
  t.after(()=>w.remove());
  return {w,a:write(w,'a',record),b:write(w,'b',second)};
}
test('two simulated node captures, real headers and exact signed head checked without any archive',async t=>{
  const {a,b}=files(t);
  const x=await compare(['historical',...a,...b,...external]);
  assert.deepEqual(x,await compare(['historical',...b,...a,...external]));
  assert.equal(x.slot,11839616);
  assert.equal(x.root,point.root);
  assert.equal(x.exactFinalizedSlot,11839680);
  assert.equal(x.executionHeight,12379341);
  assert.equal(x.scope,'HISTORICAL_ONLY');
  for(const k of ['archiveOpened','previousHistoryCompared','observerIdentitiesProved',
    'independentOperationProved','independentCustody','initialTrustEstablished','publicTransactions','signingEnabled'])
    assert.equal(x[k],false);
  assert(!('checkedAt' in x)&&!('secondsRemaining' in x));
});
test('refuse same observation, conflicting start, conflicting finality or sample outside collection window',()=>{
  const check=x=>agree(record,x,origin.began,later.at,true);
  assert.throws(()=>check(record),/indistinguishable/);
  assert.throws(()=>check(edit(record,x=>x.first.data.header.signature='0x'+'01'.repeat(96))),/indistinguishable/);
  for(const name of ['first','selected']){
    const branch=edit(second,x=>{
      const h=x[name].data;
      h.header.message.proposer_index='431';
      h.root=tree(h.header.message);
      if(name==='first')x.last=x.first;
    });
    assert.throws(()=>check(branch),/observer conflict/);
  }
  assert.throws(()=>check(edit(second,x=>x.at=origin.began+1)),/sequence/);
  assert.throws(()=>agree(record,second,record.at+121,later.at,true),/sequence/);
  assert.throws(()=>check(edit(second,x=>x.after.data.is_optimistic=true)),/behind/);
  assert.throws(()=>check(edit(second,x=>x.chain.data.genesis_time='0')),/genesis/);
});
test('pre-archive reader rejects substituted pins, missing party and later but valid head',async t=>{
  const {w,a,b}=files(t);
  const invoke=(left,right,args=external)=>compare(['historical',...left,...right,...args]);
  await assert.rejects(invoke(a,a),/repeated/);
  await assert.rejects(invoke(a,[]),/two observations/);
  await assert.rejects(invoke(a,b,[...external,'other']));
  const replaced=[...external];replaced[5]=a[1];
  await assert.rejects(invoke(a,b,replaced),/fingerprint/);
  await assert.rejects(invoke(a,b,[...external.slice(0,-2),...write(w,'later',later)]),/exact local/);
  writeFileSync(b[0],encode(record));
  await assert.rejects(invoke(a,b),/fingerprint/);
  const run=spawnSync(process.execPath,[file('observers.mjs'),'historical',...a,...b,...external],{encoding:'utf8'});
  assert.equal(run.status,2);
  assert.equal(run.stdout,'');
  assert(!run.stderr.includes(w.path)&&!run.stderr.includes(a[1]));
});
test('a conflicting clock cannot convert the observer record to a current or renewed receipt',async t=>{
  const {a,b}=files(t);
  const invoke=()=>compare(['current',...a,...b,...external]);
  t.mock.method(Date,'now',()=>point.expires*1000);
  const result=await invoke();
  assert.equal(result.secondsRemaining,0);
  assert.equal(result.expires,point.expires);
  assert.equal(result.scope,'PRE_ARCHIVE_RELATIVE_TO_OBSERVER_PINS');
  t.mock.method(Date,'now',()=>(point.expires+1)*1000);
  await assert.rejects(invoke(),/one-hour/);
  t.mock.method(Date,'now',()=>(short.at-1)*1000);
  await assert.rejects(invoke(),/order|time/);
});
