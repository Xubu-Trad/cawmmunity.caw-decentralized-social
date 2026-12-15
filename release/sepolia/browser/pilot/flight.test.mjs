import test from 'node:test';
import assert from 'node:assert/strict';
import {journal,directId} from './flight.mjs';
const h=n=>'0x'+n.repeat(64),a=n=>h(n).slice(0,42);
const tok=h('3'), tx=h('6'), hash=h('4');
const row={kind:'intent',digest:tok,hash,block:33,tx};
function rig(){
  const values=new Map();
  let held=false,changed=false;
  const locks={async request(key,opts,fn){
    if(held)return fn(null);
    held=true;
    try{return await fn({});}finally{held=false;}
  }};
  const storage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};
  const rpc=async m=>m==='eth_chainId'?'0xaa36a7':{number:'0x21',hash:changed?h('5'):hash,transactions:[tx]};
  return {store:()=>journal({domain:h('1'),wallet:a('1'),rpc,storage,locks}),
    reorg:()=>{changed=true;},storage,values};
}
test('lost reply, new page, no packet, no resend, no unrelated acknowledgement',async()=>{
  const {store,values}=rig();
  let attempts=0;
  const send=()=>{attempts++;throw Error('lost');};
  await assert.rejects(store().deliver('intent',tok,send),/lost/);
  assert.deepEqual(JSON.parse([...values.values()][0]),{kind:'intent',digest:tok,state:'pending'});
  assert.equal(await store().acknowledge({...row,digest:h('8')}),false);
  await assert.rejects(store().deliver('intent',h('7'),send),/Resolve/);
  assert.equal(attempts,1);
  assert.equal(await store().acknowledge(row),true);
  await assert.rejects(store().deliver('intent',tok,send),/Already/);
  assert.equal(attempts,1);
});
test('cross-tab race and disappearance of an included block both hold delivery',async()=>{
  const {store,reorg}=rig();
  let ready,done;
  const start=new Promise(r=>ready=r),wait=new Promise(r=>done=r);
  const one=store().deliver('intent',tok,()=>{ready();return wait;});
  await start;
  await assert.rejects(store().deliver('intent',h('2'),()=>assert.fail()),/Another tab/);
  done();await one;
  await store().acknowledge(row);reorg();
  assert.equal((await store().status()).state,'uncertain');
  await assert.rejects(store().acknowledge(row),/Block changed/);
  await assert.rejects(store().deliver('direct',h('8'),()=>assert.fail()),/Resolve/);
});
test('unavailable or corrupt browser storage blocks sending',async()=>{
  const {store,values,storage}=rig();
  values.set(store().key,'{}');
  await assert.rejects(store().deliver('intent',tok,()=>assert.fail()),/Damaged/);
  values.clear();storage.setItem=()=>{};
  await assert.rejects(store().deliver('intent',tok,()=>assert.fail()),/remember/);
});
test('direct recovery binds sender, target, bytes, chain, nonce, gas and price',()=>{
  const req={from:a('1'),to:a('2'),nonce:'0x1',gas:'0x5555',gasPrice:5n,chainId:11155111,value:0,data:'0x1122'};
  const x=directId(req);
  assert.equal(x,directId({...req,gas:undefined,gasLimit:21845n}));
  for(const change of [{from:a('4')},{to:a('4')},{nonce:2},{gas:11},{gasPrice:9},{data:'0x22'}])
    assert.notEqual(x,directId({...req,...change}));
  for(const change of [{chainId:1},{value:1}])assert.throws(()=>directId({...req,...change}));
});
test('a failed preflight never creates a pending attempt or masks an older entry',async()=>{
  const {store,values}=rig();
  const failure=async()=>{throw Error('review expired');};
  const send=()=>assert.fail('should not send');
  await assert.rejects(store().deliver('direct',tok,send,failure),/expired/);
  assert.equal(values.size,0);
  await store().deliver('intent',tok,()=>{});
  await store().acknowledge(row);
  const last=values.get(store().key);
  await assert.rejects(store().deliver('direct',h('4'),send,failure),/expired/);
  assert.equal(values.get(store().key),last);
  await assert.rejects(store().deliver('direct',h('4'),send,async()=>values.clear()),/changed during preflight/);
});
test('the lock includes preflight and the marker is visible before the network call',async()=>{
  const {store}=rig();
  const steps=[];
  await store().deliver('intent',tok,async()=>{
    assert.equal((await store().status()).state,'pending');steps.push('sent');
  },async()=>{
    await assert.rejects(store().deliver('direct',h('8'),()=>assert.fail()),/Another tab/);
    assert.equal(await store().status(),null);steps.push('checked');
  });
  assert.deepEqual(steps,['checked','sent']);
});
test('one reverted relay transaction is not proof of a spent signed intent',async()=>{
  const {store}=rig();
  await store().deliver('intent',tok,()=>{});
  await assert.rejects(store().acknowledge({...row,reverted:true}),/failed sponsor/);
  assert.equal((await store().status()).state,'pending');
  const d=rig();
  await d.store().deliver('direct',tok,()=>{});
  assert.equal(await d.store().acknowledge({...row,kind:'direct',reverted:true}),true);
  assert.equal((await d.store().status()).state,'reverted');
  await assert.rejects(d.store().deliver('direct',tok,()=>assert.fail()),/Already/);
  d.reorg();
  assert.equal((await d.store().status()).state,'uncertain');
});
