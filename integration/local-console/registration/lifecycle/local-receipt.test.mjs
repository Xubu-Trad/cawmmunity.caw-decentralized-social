// Deterministic simulated transport. Never starts a node or touches an account.
import test from 'node:test';
import assert from 'node:assert/strict';
import {waitLocalReceipt} from './local-receipt.mjs';

const tx='0x'+'38'.repeat(32);
const mined=Object.freeze({transactionHash:tx,status:'0x1'});
const policy={attempts:3,interval:1};
function readings(...values){
  const calls=[];
  return {calls,read:(method,params)=>{
    calls.push([method,params]);
    return values.shift();
  }};
}
const exact=(calls,n)=>assert.deepEqual(calls,Array.from({length:n},()=>['eth_getTransactionReceipt',[tx]]));
test('ready on first read or after two nulls, including the final allowed read',async()=>{
  for(const n of [0,1,2]){
    const {read,calls}=readings(...Array(n).fill(null),mined);
    assert.equal(await waitLocalReceipt(read,tx,policy),mined);
    exact(calls,n+1);
  }
});
test('stop on the fixed attempt limit without sending again',async()=>{
  const {read,calls}=readings(null,null,null,mined);
  await assert.rejects(waitLocalReceipt(read,tx,policy),e=>{
    assert.match(e.message,/INCOMPLETE.*still missing after 3 checks/);
    assert.match(e.message,/fresh example.*private.*on hold/);
    assert(!e.message.includes(tx));
    return true;
  });
  exact(calls,3);
});
test('a never-settling read also has a finite stop',async()=>{
  const {read,calls}=readings(new Promise(()=>{}),mined);
  await assert.rejects(waitLocalReceipt(read,tx,{...policy,timeout:30}),/Timed out/);
  exact(calls,1);
});
test('a transport failure stops once and does not expose its message',async()=>{
  let calls=0;
  const read=()=>{calls++;throw Error('private route '+tx)};
  await assert.rejects(waitLocalReceipt(read,tx,policy),e=>
    /lookup failed/.test(e.message)&&!/private route|0x/.test(e.message));
  assert.equal(calls,1);
});
test('never wait past malformed, reverted or mismatched receipts',async()=>{
  for(const receipt of [undefined,false,{}, {...mined,status:'0x0'},
    {...mined,transactionHash:'0x'+'ff'.repeat(32)}]){
    const {read,calls}=readings(null,receipt,mined);
    await assert.rejects(waitLocalReceipt(read,tx,policy),/Unexpected local receipt/);
    exact(calls,2);
  }
});
test('invalid hash and extended or unbounded wait policies stop before lookup',async()=>{
  const {read,calls}=readings(mined);
  for(const override of [{attempts:0},{attempts:41},{attempts:NaN},{interval:0},{interval:51},{timeout:Infinity},{timeout:5001}]){
    await assert.rejects(waitLocalReceipt(read,tx,override),/Invalid local/);
  }
  await assert.rejects(waitLocalReceipt(read,'bad',policy),/Invalid local/);
  exact(calls,0);
});

test('the default policy stops after 40 lookups even if read 41 would succeed',async()=>{
  const {read,calls}=readings(...Array(40).fill(null),mined);
  await assert.rejects(waitLocalReceipt(read,tx),e=>{
    assert.match(e.message,/missing after 40 checks/);
    assert.match(e.message,/may already have been submitted\. Do not submit it again\./);
    assert(!e.message.includes(tx));
    return true;
  });
  exact(calls,40);
});

test('the default five-second budget is shared across partial waits',async t=>{
  const {performance}=await import('node:perf_hooks');
  let clock=1234;
  t.mock.method(performance,'now',()=>clock);
  const {read,calls}=readings(null,mined);
  const delayed=(method,params)=>{
    clock+=2500; // Neither lookup takes five seconds, but together they reach it.
    return read(method,params);
  };
  await assert.rejects(waitLocalReceipt(delayed,tx),/Timed out.*Do not submit it again/);
  exact(calls,2);
});

test('a late answer cannot restart a stopped wait',async()=>{
  let finish;
  const {read,calls}=readings(new Promise(resolve=>{finish=resolve}),mined);
  const stopped=waitLocalReceipt(read,tx,{timeout:25});
  await assert.rejects(stopped,/Timed out/);
  finish(null);
  await new Promise(resolve=>setImmediate(resolve));
  await assert.rejects(stopped,/Timed out/);
  exact(calls,1);
});
