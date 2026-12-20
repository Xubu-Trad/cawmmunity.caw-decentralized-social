// Local integration controls using the two public copies from --fetch.
// This command never acquires evidence and cannot assert finality.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {checkCopies,checkParts,withEngine} from './settled.mjs';

const [source,digest,...other]=process.argv.slice(2);
assert.equal(other.length,0);
const h={height:12373674,timestamp:1655733600+12*(11833600-1),
  hash:'0x2686d4621bcd4810dd53840f6cc31867837f2ffc94ca1d31cb0fef34a88a0912',
  stateRoot:'0x870ce576e058177b5e364c6d16c3d135cb487e03cf4158d1bc37a24bdaa2dc91'};
const names=['publicnode','tenderly'];
const dirs=names.map(name=>join(source,name));
const b=snapshot(join(dirs[0],'block.json'));
const r=snapshot(join(dirs[1],'receipts.json'));
const edit=(bytes,update)=>{
  const v=decode(bytes);
  update(v);
  return Buffer.from(JSON.stringify(v));
};

assert.throws(()=>withEngine('',()=>{}));
let executed=false;
assert.throws(()=>withEngine(digest==='0'.repeat(64)?'1'.repeat(64):'0'.repeat(64),
  ()=>{executed=true}),/different local verifier/);
assert.equal(executed,false);

const report=withEngine(digest,read=>{
  const checked=checkCopies(h,[source,source],true,read);
  const mixed=checkCopies(h,dirs,false,read);
  assert.equal(checked.combinations,4);
  assert.equal(mixed.combinations,1);
  for(const k of ['transactionRoot','receiptRoot','transactionCount','successful','reverted','logs'])
    assert.equal(checked[k],mixed[k]);
  assert.equal(mixed.transactionCount,152);
  assert.equal(mixed.reverted,1);
  const failures=[];
  function reject(label,fn){
    assert.throws(fn,undefined,label);
    failures.push(label);
  }
  reject('wrong checkpoint hash',()=>checkParts({...h,hash:'0x'+'00'.repeat(32)},b,r,read));
  reject('wrong checkpoint height',()=>checkParts({...h,height:h.height+1},b,r,read));
  reject('wrong state root',()=>checkParts({...h,stateRoot:'0x'+'01'.repeat(32)},b,r,read));
  reject('partial JSON',()=>checkParts(h,b.subarray(0,-1),r,read));
  reject('duplicate key',()=>checkParts(h,Buffer.from('{"number":"0x1",'+b.toString().slice(1)),r,read));
  reject('missing receipt',()=>checkParts(h,b,edit(r,v=>v.pop()),read));
  reject('missing transaction',()=>checkParts(h,edit(b,v=>v.transactions.pop()),r,read));
  reject('receipt order',()=>checkParts(h,b,edit(r,v=>v.reverse()),read));
  reject('wrong receipt block',()=>checkParts(h,b,edit(r,v=>{v[0].blockHash=h.stateRoot}),read));
  reject('receipt status',()=>checkParts(h,b,edit(r,v=>{
    const row=v.find(x=>x.status==='0x0');row.status='0x1';
  }),read));
  reject('different transaction at same index',()=>checkParts(h,
    edit(b,v=>{[v.transactions[0],v.transactions[1]]=[v.transactions[1],v.transactions[0]]}),r,read));
  let second=0;
  const go=(...args)=>{second++;return read(...args)};
  reject('matching but false source labels',()=>checkParts(h,
    edit(b,v=>{v.transactions[0].hash=h.stateRoot}),edit(r,v=>{v[0].transactionHash=h.stateRoot}),go));
  assert.equal(second,1,'the independent transaction reader must reject matching false labels');
  reject('wrong original sender',()=>checkParts(h,edit(b,v=>{
    const f=v.transactions[0].from;
    v.transactions[0].from=v.transactions.find(t=>t.from!==f).from;
  }),r,go));
  assert.equal(second,2);
  reject('receipt reader disagreement',()=>checkParts(h,b,r,(...args)=>({...read(...args),Successful:152})));
  return {scope:'PUBLIC_DATA_FIXED_HEADER_CONTROL',height:h.height,pairings:checked.combinations,
    transactions:checked.transactionCount,successful:checked.successful,reverted:checked.reverted,
    logs:checked.logs,changedRecordChecks:failures,changedRecordRefusals:failures.length,
    missingBuildDigestRefused:true,otherBuildDigestRefused:true,noExecutionWithWrongBuild:true,
    verifiesFinality:false,executionReplayed:false,fundedAccountVerified:false,signingEnabled:false};
});
console.log(JSON.stringify(report,null,2));
