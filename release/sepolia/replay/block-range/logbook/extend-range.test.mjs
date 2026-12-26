import test from 'node:test';
import assert from 'node:assert/strict';
import {rawData} from './custody-archive-fixture.mjs';
import {shifted} from './range-check.mjs';
import {encode} from './range-reader.mjs';
import {splitAt,overlap,extend} from './extend-range.mjs';

const sample=rawData('example');
const head=n=>sample.parts.blocks.get(n)[0];
const raw=(map,n)=>Buffer.concat([...map].filter(([h])=>h<=n).map(([,v])=>encode(v[0])));
const earlier=[null,raw(sample.parts.blocks,11),raw(sample.parts.batches,11)];
const full=[null,sample.raw[0],sample.raw[1]];

test('older reads stay local even for missing or contradictory data',async()=>{
  let sent=0;
  const next=async()=>{sent++;return 'contacted'};
  const read=splitAt(11,earlier,12,next);
  const got=await read('eth_getBlockByNumber',['0x2',false]);
  assert.equal(got.hash,head(2).hash);
  got.hash='mutated in memory';
  assert.equal((await read('eth_getBlockByNumber',['0x2',false])).hash,head(2).hash);
  assert.equal((await read('eth_getBlockReceipts',['0x2'],head(2).hash)).length,1);
  await assert.rejects(read('eth_getBlockReceipts',['0x2'],head(3).hash));
  const trunc=splitAt(11,[null,earlier[1],raw(sample.parts.batches,1)],12,next);
  await assert.rejects(trunc('eth_getBlockReceipts',['0x2'],head(2).hash));
  await assert.rejects(read('eth_getBlockByNumber',['latest',false]));
  await assert.rejects(read('eth_getBlockByNumber',['0xc',true]));
  await assert.rejects(read('eth_getBlockByNumber',['0xd',false]));
  await assert.rejects(read('eth_getProof',[sample.roles[0][0],[],'0xb']));
  await assert.rejects(read('eth_getTransactionReceipt',[head(3).hash]));
  await assert.rejects(read('eth_getBlockByNumber',['0xc',false,'name']));
  assert.equal(sent,0);
  for(const args of [['eth_chainId',[]],['eth_getBlockByNumber',['0xc',false]],
    ['eth_getBlockReceipts',['0xc'],head(12).hash],['eth_getProof',[sample.roles[0][0],[],'0xc']]])
    assert.equal(await read(...args),'contacted');
  assert.equal(sent,4);
});

test('matching heights and a common prefix length cannot hide a different history',()=>{
  overlap(earlier,full,11,12);
  const other=shifted(sample);
  assert.throws(()=>overlap(earlier,[null,raw(other.blocks,20)],11,20),/conflicting prefix/);
  const changed=structuredClone(sample.parts.blocks);
  changed.get(12)[0].parentHash=head(10).hash;
  assert.throws(()=>overlap(earlier,[null,raw(changed,12)],11,12),/disconnected/);
  changed.delete(5);
  assert.throws(()=>overlap(earlier,[null,raw(changed,12)],11,12),/growth/);
  assert.throws(()=>overlap(earlier,earlier,11,11),/growth/);
});

test('comparison has no online fallback, selector argument or implied height',async()=>{
  const args=['compare','offline',...Array(11).fill('input')];
  await assert.rejects(extend([...args,'4444']),/exact arguments/);
  await assert.rejects(extend(['start','single',...args.slice(2),'4444','extra']),/exact arguments/);
  await assert.rejects(extend(['compare','block',...args.slice(2)]),/exact arguments/);
});
