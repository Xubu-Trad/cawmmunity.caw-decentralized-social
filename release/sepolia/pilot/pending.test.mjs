import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hints,annotate} from './pending.mjs';
import {address} from './roots.mjs';
const ref=JSON.parse(readFileSync(new URL('./results/preflight.json',import.meta.url)));
const n='12339945';
const money=()=>({nonce:'0',wei:ref.wei});
const row=()=>({first:n,latest:money(),pending:money(),last:n});
const fake=async(method,params)=>{
  if(method==='eth_chainId')return '0xaa36a7';
  if(method==='eth_getBlockByNumber')return {number:'0x0',hash:ref.genesis};
  if(method==='eth_blockNumber')return '0x'+Number(n).toString(16);
  assert.ok(['latest','pending'].includes(params[1])&&params[0]===address);
  if(method==='eth_getTransactionCount')return '0x0';
  if(method==='eth_getBalance')return '0x'+BigInt(ref.wei).toString(16);
  throw Error('unexpected read');
};

test('matching RPC hints never prove absence or authorize signing',async()=>{
  const sample=await hints(fake);
  assert.deepEqual(sample,row());
  const r=annotate(ref,{panda:sample,tenderly:sample});
  assert.equal(r.anyMissingOrChanged,false);
  for(const k of ['consensusProof','pendingNonceVerified','rootTrustEstablished','signingEnabled',
    'broadcastEnabled','privateOrderFlowVisible','independentOperatorProven'])assert.equal(r[k],false);
  assert.equal(r.approvedWei,'0');
});

test('reject a different chain or genesis before asking about an address',async()=>{
  await assert.rejects(hints(async()=>'0x1'),/Sepolia/);
  await assert.rejects(hints(async m=>m==='eth_chainId'?'0xaa36a7':{number:'0x0',hash:ref.hash}),/chain mismatch/);
});

test('missing or malformed quantities stay unavailable',async()=>{
  for(const value of [null,0,'0x00','-1',{},'unavailable']){
    const observed=await hints(async(m,p)=>m==='eth_getBalance'&&p[1]==='pending'?value:fake(m,p));
    assert.equal(observed.pending.wei,null);
    assert.equal(annotate(ref,{panda:observed,tenderly:row()}).checks.panda.status,'INCOMPLETE');
  }
});

test('one unknown, changed or moving view is retained and calls for another observation',()=>{
  for(const edit of [v=>v.last='12339946',v=>v.first=v.last='1',v=>v.pending.nonce='1',
    v=>v.latest.wei='0',v=>v.pending.wei='1',v=>v.latest.nonce=null]){
    const panda=row();edit(panda);
    const report=annotate(ref,{panda,tenderly:row()});
    assert.equal(report.anyMissingOrChanged,true);
    assert.equal(report.checks.tenderly.status,'SAME_REPORTED_VALUES');
  }
  assert.equal(annotate(ref,{panda:row()}).anyMissingOrChanged,true);
  assert.throws(()=>annotate({...ref,approvedWei:'1'},{}));
});

test('rebuild the saved RPC comparison separately from both finalized account proofs',()=>{
  const read=name=>JSON.parse(readFileSync(new URL('./results/'+name+'.json',import.meta.url)));
  const account=read('recheck');
  const {startedAt,finishedAt,...record}=read('pending');
  assert.equal(account.block,12340203);
  assert.equal(account.wei,ref.wei);
  assert.equal(account.nonce,ref.nonce);
  assert.ok(account.timestamp<startedAt&&startedAt<=finishedAt);
  const rebuilt=annotate(account,Object.fromEntries(Object.entries(record.checks).map(([id,v])=>[id,v.sample])));
  assert.deepEqual(rebuilt,record);
  assert.equal(rebuilt.consensusProof,false);
  assert.equal(rebuilt.pendingNonceVerified,false);
  assert.equal(rebuilt.anyMissingOrChanged,false);
});
