import {test} from 'node:test';
import assert from 'node:assert/strict';
import {example,serve} from './rehearsal.mjs';
import {recover,unpack} from './recover.mjs';
import {collect,reader,Missing} from './acquire.mjs';
import {individual} from './individual.mjs';

const [files,pins]=example();
const copy=()=>unpack(files,pins.end);

test('single-receipt endpoint alone reproduces every normalized record',async()=>{
  const byTx=await serve(copy(),0,undefined,true);
  const bulk=await serve(copy(),1);
  try{
    const a=await collect([bulk.rpc],pins);
    const b=await collect([byTx.rpc],pins);
    assert.equal(a.report.receipts,17);
    assert.equal(byTx.counts.receipts,17);
    assert.equal(bulk.counts.receipts,11);
    assert.deepEqual(a.files,b.files);
    assert.deepEqual(recover(b.files,pins),recover(files,pins));
    assert.equal(b.report.transactionAssociation,false);
    assert(!b.files[1].includes('transactionHash'));
    assert(!b.files[1].includes('from'));
  }finally{await byTx.stop();await bulk.stop()}
});

test('a truncated source cannot pass alone and a complete candidate replaces it',async()=>{
  const broken=copy();
  broken.batches.get(8)[0].pop();
  const a=await serve(broken,0,undefined,true),b=await serve(copy(),1);
  try{
    await assert.rejects(collect([a.rpc],pins),e=>e instanceof Missing&&e.part==='receipts'&&e.index===8);
    const {report}=await collect([a.rpc,b.rpc],pins);
    assert.equal(report.metrics[0].receipts.unavailable,1);
    assert.equal(report.metrics[1].receipts.used,1);
    assert.equal(report.metrics[1].header.used,0);
  }finally{await a.stop();await b.stop()}
});

test('refuse an inconsistent position, wrong label, empty list, duplicate or extra hint',async()=>{
  const src=copy();
  const b=src.blocks.get(8)[0];
  const batch=src.batches.get(8)[0].map((v,i)=>({...v,transactionHash:b.transactions[i]}));
  const good=async(k,i)=>batch[i];
  assert.deepEqual(await individual(b,good),batch);
  for(const mutate of [
    x=>x[0].transactionHash=b.transactions[1],x=>x[0].transactionIndex='0x1',
    x=>x[1].blockHash=b.parentHash,x=>x[1].blockNumber='0x7',
    x=>x[1].logs[0].transactionHash=b.transactions[0],x=>x.pop(),
    x=>x[1].extra='x'.repeat(1048576)
  ]){
    const a=structuredClone(batch);mutate(a);
    await assert.rejects(individual(b,async(k,i)=>a[i]));
  }
  let calls=0;
  for(const transactions of [[],['0x7'],[b.transactions[1],b.transactions[1]],Array(129).fill(b.transactions[0])])
    await assert.rejects(individual({...b,transactions},async()=>calls++));
  assert.equal(calls,0);
});

test('a standby obtains only its own hash hints and the full receipt root still has to agree',async()=>{
  const first=copy(),other=copy(),wrong=copy();
  // Both lists are unauthenticated lookup metadata and may differ.
  // Only the actual receipt contents can be verified here.
  first.batches.delete(8);
  other.blocks.get(8)[0].transactions=['0x'+'9'.repeat(64),'0x'+'8'.repeat(64)];
  const row=wrong.batches.get(8)[0][0];
  row.type=row.type==='0x0'?'0x1':'0x0';
  const a=await serve(first,0),b=await serve(other,1,undefined,true),c=await serve(wrong,2,undefined,true);
  try{
    const out=await collect([a.rpc,c.rpc,b.rpc],pins);
    assert.equal(out.report.metrics[1].receipts.invalid,1);
    assert.equal(out.report.metrics[2].receipts.used,1);
    assert.equal(b.counts.receipts,2);
    assert.equal(b.counts.headers,1);
    assert.equal(out.report.transactionAssociation,false);
    assert.deepEqual(recover(out.files,pins),recover(files,pins));
  }finally{await a.stop();await b.stop();await c.stop()}
});

test('the opt-in adapter never exposes arbitrary lookups or consults another endpoint',async()=>{
  for(const endpoint of ['tx+https://example.invalid','tx+http://127.0.0.1:7888/path',
    'tx+http://localhost:4444','tx+tx+http://127.0.0.1:1111'])assert.throws(()=>reader(endpoint));
  const a=await serve(copy(),0,undefined,true);
  try{
    await assert.rejects(a.rpc('eth_getTransactionReceipt',[pins.tip]));
    await assert.rejects(a.rpc('eth_getBlockReceipts',['0x8']));
    await assert.rejects(a.rpc('eth_getBlockReceipts',['latest'],pins.tip));
    assert.equal(a.requests,0);
    await assert.rejects(a.rpc('eth_getBlockReceipts',['0x8'],pins.tip));
    assert.equal(a.requests,1);assert.equal(a.counts.receipts,0);
  }finally{await a.stop()}
});
