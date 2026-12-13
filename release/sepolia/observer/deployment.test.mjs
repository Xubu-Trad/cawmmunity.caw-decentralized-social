import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {verifyDeployment} from './deployment.mjs';

// A header fixture only. The following placeholder anchors intentionally do
// not claim any public deployment exists at this block.
const header = JSON.parse(readFileSync(new URL('./sample-header.json',import.meta.url)));
const now = Number(header.timestamp);
const hash = n => '0x'+n.toString(16).padStart(64,'0');
function example() {
  const block = Number(header.number);
  const roles = ['TestCaw','CawUsernameRegistration','FundedNames','FundedWallet'];
  return {chainId:11155111,checkpoint:{number:block,hash:header.hash},keyHash:hash(80),deploymentDomain:hash(81),
    contracts:Object.fromEntries(roles.map((name,i)=>[name,{block,blockHash:header.hash,
      address:'0x'+(i+1).toString().padStart(40,'0'),tx:hash(i+11),runtimeKeccak256:hash(i+21)}]))};
}
const fail = async()=>assert.fail('Invalid input reached RPC');
for (const [name,edit,reason] of [
  ['chain', a=>a.chainId=1,/chain or wallet binding/],
  ['missing contract', a=>delete a.contracts.TestCaw,/expected four/],
  ['unknown roles', a=>a.contracts.posts={},/expected four/],
  ['checkpoint height', a=>a.checkpoint.number=0,/checkpoint/],
  ['zero domain', a=>a.deploymentDomain=hash(0),/wallet binding/],
  ['missing key hash', a=>delete a.keyHash,/anchor fields/],
  ['extra RPC fields', a=>a.rpcUrls=[],/anchor fields/],
  ['duplicate address', a=>a.contracts.FundedWallet.address=a.contracts.FundedNames.address,/identity/],
  ['duplicate transaction', a=>a.contracts.FundedWallet.tx=a.contracts.FundedNames.tx,/identity/],
  ['zero runtime hash', a=>a.contracts.FundedWallet.runtimeKeccak256=hash(0),/identity/],
  ['same height, different hashes', a=>a.contracts.FundedWallet.blockHash=hash(50),/block/],
  ['later than checkpoint', a=>a.contracts.FundedWallet.block++,/block/],
  ['out-of-order deployments', a=>a.contracts.FundedNames.block-=2,/block/]
]) test('Reject invalid '+name+' before RPC',async()=>{
  const anchors = example();
  edit(anchors);
  await assert.rejects(verifyDeployment({views:[fail,async()=>fail()],anchors,now}),reason);
});

test('A second reference to the same function is insufficient',async()=>{
  await assert.rejects(verifyDeployment({views:[fail,fail],anchors:example(),now}),/two RPC views required/);
});
function views(modify = x=>x) {
  return [0,1].map(asyncIndex=>async(method,params)=>{
    if (method==='eth_chainId') return '0xaa36a7';
    if (method==='eth_getBlockByNumber') {
      assert.deepEqual(params,[header.number,false]);
      return modify({...header,transactions:[]},asyncIndex);
    }
    if (method==='eth_getRawTransactionByHash') return '0x';
    assert.fail('Unexpected method '+method);
  });
}
test('Amsterdam header accepted before unpinned creation bytes are rejected',async()=>{
  await assert.rejects(verifyDeployment({views:views(),anchors:example(),now}),/raw transaction/);
});
test('Mismatched unanimous RPC headers do not override the operator',async()=>{
  const sources = views(b=>({...b,hash:hash(42)}));
  await assert.rejects(verifyDeployment({views:sources,anchors:example(),now}),/canonical block/);
});
test('Header body and time must match even with the expected hash label',async()=>{
  const sources = views(b=>({...b,stateRoot:hash(42)}));
  await assert.rejects(verifyDeployment({views:sources,anchors:example(),now}),/HASH_MISMATCH/);
  await assert.rejects(verifyDeployment({views:views(),anchors:example(),now:now+3601}),/AGE/);
});
test('A second RPC on another chain is rejected',async()=>{
  await assert.rejects(verifyDeployment({views:[views()[0],async()=> '0x1'],anchors:example(),now}),/chain ID/);
});
test('JSON strings cannot switch on local mode',async()=>{
  await assert.rejects(verifyDeployment({views:views(),anchors:example(),now,localAnvil:'true'}),/header policy/);
});
