import assert from 'node:assert/strict';
import test from 'node:test';
import {pieces} from './segment-control.mjs';
import {routeFor,inputPin,validatePlan} from './interval-route.mjs';
import {levelsOf,different} from './segment-files.mjs';
import {unpack} from './recover.mjs';

const a=pieces(),b=pieces(undefined,'a','b');
const points=a.map(({settings,round,reference})=>({settings,round,reference}));
const latest=points.at(-1).reference;
const past=a.slice(0,3).map(l=>l.held);
const route=routeFor(points,latest,past);
const head=lot=>({ ...lot.settings,tip:unpack([lot.held[1]],lot.settings.end).blocks.get(16)[0].hash });

test('the earlier pin rejects an otherwise consistent alternative at height 16',()=>{
  const plan=validatePlan(points,latest);
  route.confirm(head(a[3]));
  assert.throws(()=>route.confirm(head(b[3])),/different terminal/);
  const branch=b.map(({settings,round,reference})=>({settings,round,reference}));
  const fork=routeFor(branch,branch.at(-1).reference,past);
  fork.confirm(head(b[3]));
  assert.notEqual(route.id,fork.id);
  assert.notEqual(plan,validatePlan(branch,branch.at(-1).reference));
  assert.throws(()=>validatePlan(branch,latest));
  assert.throws(()=>validatePlan(points,points[3].reference));
  for(const bad of [[],points.slice(-1),points.toReversed(),
    points.with(3,{...points[3],round:points[0].reference}),
    points.with(2,{...points[2],settings:{...points[2].settings,origin:'0x'+'f'.repeat(64)}}),
    points.with(1,{...points[1],settings:{...points[1].settings,roles:points[1].settings.roles.toReversed()}})])
    assert.throws(()=>validatePlan(bad,latest));
  assert.throws(()=>inputPin(points,latest,a.map(l=>l.held)));
  assert.equal(inputPin(points,latest,past),route.id);
  for(let k=0;k<3;++k)for(let j=0;j<5;++j){
    const cut=past.with(k,past[k].with(j,Buffer.from('null\n')));
    assert.notEqual(inputPin(points,latest,cut),route.id);
    assert.throws(()=>routeFor(points,latest,cut));
  }
});

test('earlier data stays on disk and an invalid request never falls through',async()=>{
  const contacts=[];
  const read=route.route(async(...parameters)=>{contacts.push(parameters);return 'remote'});
  const earlier=await read('eth_getBlockByNumber',['0xf',false]);
  assert.equal(earlier.number,'0xf');
  const activity=await read('eth_getBlockReceipts',['0xf'],earlier.hash);
  assert(activity.length>0);
  await assert.rejects(read('eth_getBlockReceipts',['0xf'],'0x'+'1'.repeat(64)));
  await assert.rejects(read('eth_getBlockByNumber',['0x11',false]));
  await assert.rejects(read('eth_getBlockByNumber',['0x10',true]));
  await assert.rejects(read('eth_getProof',[points[0].settings.roles[0][0],[],'0xf']));
  await assert.rejects(read('eth_getBalance',['0x'+'1'.repeat(40),'latest']));
  assert.equal(contacts.length,0);
  assert.equal(await read('eth_getBlockByNumber',['0x10',false]),'remote');
  assert.equal(contacts.length,1);
});

test('bounded stop list and disjoint inputs',()=>{
  assert.deepEqual(levelsOf('5,9,4096'),['5','9','4096']);
  for(const invalid of ['','1,2','11','11,11','12,11','05,11','11,4097','11,12,13,14,15,16,17,18,19','11,\n12'])
    assert.throws(()=>levelsOf(invalid));
  for(const p of ['/a','/a/b','/b','/b/tmp','/b/../c','/b//x','/b/.','./b','/x\n/f'])
    assert.throws(()=>different(['/a','/b',p]));
});
