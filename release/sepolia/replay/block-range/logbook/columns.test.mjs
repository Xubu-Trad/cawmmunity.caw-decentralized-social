import test from 'node:test';
import assert from 'node:assert/strict';
import {pieces} from './segment-control.mjs';
import {unpack} from './recover.mjs';
import {columns} from './columns.mjs';

function source(branch='a'){
  const [input]=pieces([17],'a',branch);
  const {settings,reference,round,held}=input;
  const set=unpack(held.slice(1,4),settings.end);
  return {...input,...set,init:()=>columns(settings,round,reference),
    block:n=>set.blocks.get(n)[0],batch:n=>set.batches.get(n)?.[0]??[]};
}
const a=source(),b=source('b');
const q=n=>'0x'+n.toString(16);
const ledger=()=>{
  const state=a.init();
  for(let n=17;n>=1;n--)state.header(n,a.block(n));
  for(let n=17;n>=1;n--)state.receipt(n,a.batch(n));
  return state;
};

test('a complete different family is refused by the held reference, including a changed middle',()=>{
  const s=a.init();
  assert.throws(()=>s.header(17,b.block(17)));
  assert.throws(()=>s.header(15,a.block(15)));
  s.header(17,a.block(17));
  const seal=s.mark();
  for(const [n,data] of [[16,b.block(16)],[17,a.block(17)],[15,a.block(15)],
      [16,{...a.block(16),stateRoot:b.block(16).stateRoot}]]){
    assert.throws(()=>s.header(n,data));
    assert.equal(s.mark(),seal);
  }
  assert.throws(()=>s.prior());
  assert.throws(()=>s.receipt(17,a.batch(17)));
  for(let n=16;n>=1;n--)s.header(n,a.block(n));
  for(let n=17;n>=1;n--){
    const before=s.mark(),batch=a.batch(n);
    for(const wrong of [batch.length?[]:a.batch(12),a.batch(n===1?2:n-1)]){
      assert.throws(()=>s.receipt(n,wrong));
      assert.equal(s.mark(),before);
    }
    if(n===5)assert.throws(()=>s.receipt(n,[...batch].reverse()));
    if(n===16)assert.throws(()=>s.receipt(n,b.batch(n)));
    s.receipt(n,batch);
  }
  assert.equal(s.mark(),ledger().mark());
  assert.throws(()=>s.prior().compare(b.held,b.settings));
  const own=b.init();
  for(let n=17;n>=1;n--)own.header(n,b.block(n));
  for(let n=17;n>=1;n--)own.receipt(n,b.batch(n));
  own.prior().confirm({...b.settings,tip:b.block(17).hash});
});

test('only the four terminal program paths can reach a state-only upstream',async()=>{
  const prior=ledger().prior(),sent=[];
  const source=prior.route(async(k,p)=>{sent.push([k,p]);return true});
  const args=['eth_getProof',[a.settings.roles[0][0],[],q(17)]];
  await source('eth_chainId',[]);
  await source(...args);
  for(let n=1;n<=17;n++){
    const b=await source('eth_getBlockByNumber',[q(n),false]);
    const batch=await source('eth_getBlockReceipts',[q(n)],b.hash);
    assert.equal(batch.length,a.batch(n).length);
    b.number='0x0';batch.length=0;
    assert.equal((await source('eth_getBlockByNumber',[q(n),false])).number,q(n));
    assert.equal((await source('eth_getBlockReceipts',[q(n)],b.hash)).length,a.batch(n).length);
  }
  for(const [method,p] of [['eth_chainId',['x']],['eth_getBlockReceipts',['0x11']],
      ['eth_getTransactionReceipt',[a.block(17).transactions[0]]],['eth_getBlockByNumber',['0x11',true]],
      ['eth_getBlockByNumber',['0x1a',false]],['eth_getProof',[args[1][0],['0x0'],q(17)]],
      ['eth_getProof',[args[1][0],[],q(16)]],['eth_getProof',['0x'+'9'.repeat(40),[],q(17)]],
      ['eth_call',[]],['eth_accounts',[]]])await assert.rejects(source(method,p));
  assert.deepEqual(sent,[['eth_chainId',[]],args]);
});

test('a restart cannot hide holes, a changed final block or an incomplete proof set',async()=>{
  const s=a.init(),missing=async()=>{throw Error('should not be contacted')};
  await assert.rejects(s.fetch('receipts',1,missing,missing),/headers required/);
  for(const stop of [0,18,1.3,'1',null])await assert.rejects(s.fetch('header',stop,missing,missing),/height bounds/);
  for(const method of ['block','proofs','account'])
    await assert.rejects(s.fetch(method,1,missing,missing),/height bounds/);
  await assert.rejects(s.fetch('header',1,async()=>'0x1',missing),/chain profile/);
  const full=ledger().prior();
  assert.throws(()=>full.confirm({...a.settings,tip:b.block(17).hash}));
  assert.throws(()=>full.confirm({...a.settings,end:16,tip:a.block(17).hash}));
  for(const i of [0,1,2,3,4]){
    const changed=a.held.with(i,Buffer.from('[]\n'));
    assert.throws(()=>full.compare(changed,a.settings));
  }
});
