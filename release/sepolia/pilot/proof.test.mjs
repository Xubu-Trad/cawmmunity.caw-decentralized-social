import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {eth,root,wire,reconstruct,compareFunding,quantity,paid} from './roots.mjs';
import {account,tipFor} from './funding.mjs';
import {append} from './history.mjs';
const dir=process.env.CAW_FUNDING_SNAPSHOT;
const archived={skip:dir?false:'Set CAW_FUNDING_SNAPSHOT to an extracted funding proof.'};
const read=name=>JSON.parse(readFileSync(join(dir,name+'.json')));
test('freshness, future observations and history distance are separate requirements',()=>{
  const base={descendant:{block:12339373},completedAt:1030,observedAt:1010};
  assert.throws(()=>tipFor(base,{},true,1029),/new checkpoint/);
  assert.throws(()=>tipFor(base,{},true,4611),/new checkpoint/);
  assert.throws(()=>tipFor({...base,descendant:{block:12339359+8192}},{},true,1031),/window/);
  assert.throws(()=>tipFor({...base,descendant:{block:12339359}},{},false),/window/);
});
test('extend a partial batch by an exact adjacent committee',()=>{
  const step=n=>({data:{signature_slot:String(8192*n+5),next_sync_committee:{},finalized_header:{},sync_aggregate:{}}});
  const old=Array.from({length:7},(_,i)=>step(1432+i));
  assert.equal(append(old,[step(1439)],1439,1).length,8);
  assert.equal(old.length,7);
  for(const items of [[],[step(1438)],[step(1440)],[step(1439),step(1439)]])
    assert.throws(()=>append(old,items,1439,1));
});
test('ordered trie compact keys and quantity syntax',()=>{
  for(const x of ['0x','0x00','0x01','0xfF','0x'+'1'.repeat(65),false,1])assert.throws(()=>quantity(x));
  const first=eth.keccak256(eth.encodeRlp(['0x2080','0x01']));
  assert.equal(root(['0x01']),first);
  assert.throws(()=>root([]));
  assert.notEqual(root(['0x01','0x02']),root(['0x02','0x01']));
});
test('published funding, MPT absence and presence, raw transactions and receipts',archived,()=>{
  const b=read('block'),rs=read('receipts'),p=read('proof');
  assert.equal(account(p.previous.stateRoot,p.before).exists,false);
  assert.equal(account(b.stateRoot,p.after).wei,String(paid));
  assert.throws(()=>account(b.stateRoot,p.before));
  assert.equal(root(b.transactions.map(wire)),b.transactionsRoot);
  const f=compareFunding(b,rs);
  assert.equal(f.receipts,162);
  assert.equal(f.receiptBytes,133064);
  assert.equal(f.deposit.index,5);
  assert.equal(f.logs,459);
  assert.equal(f.reverts,13);
  assert.notEqual(f.headerGas,f.cumulativeReceiptGas);
});
test('only the exact mined order and receipt bytes match',archived,()=>{
  const b=read('block'),rs=read('receipts');
  const fail=edit=>{
    const body=structuredClone(b),receipts=structuredClone(rs);
    edit(body,receipts);
    assert.throws(()=>reconstruct(body,receipts));
  };
  fail((_,r)=>r.pop());
  fail((_,r)=>r.reverse());
  fail((_,r)=>r[5].status='0x0');
  fail((_,r)=>r[5].transactionHash=r[4].transactionHash);
  fail((_,r)=>r.find(x=>x.logs.length).logs[0].data+='01');
  fail(x=>x.transactions[5].value='0x0');
  fail(x=>x.transactions[5].from=x.transactions[6].from);
  fail(x=>x.transactions[5].chainId='0x1');
  fail(x=>x.transactionsRoot=eth.ZeroHash);
  fail(x=>x.receiptsRoot=eth.ZeroHash);
});
