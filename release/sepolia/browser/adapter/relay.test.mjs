import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {getBytes,hexlify,id,keccak256,toBeHex,toQuantity} from 'ethers';
import {buildIntent,packIntent} from './intent.mjs';
import {createRelay} from './relay.mjs';

const keys=generateKeyPairSync('ml-dsa-65');
const publicKey=hexlify(keys.publicKey.export({format:'der',type:'spki'}).subarray(-1952));
const address=n=>toBeHex(n,20);
const record={chainId:11155111,deploymentDomain:id('disposable'),keyHash:keccak256(publicKey),
  contracts:{TestCaw:{address:address(1)},CawUsernameRegistration:{address:address(2)},
    FundedNames:{address:address(3)},FundedWallet:{address:address(4)}}};
const head={number:'0x5',timestamp:toQuantity(1900000000),hash:id('head')};
const hash=id('sent'),from=address(5);
const block={number:'0x6',hash:id('included'),transactions:[hash]};
const receipt={transactionHash:hash,blockHash:block.hash,blockNumber:block.number,
  transactionIndex:'0x0',status:'0x1'};

function signed(overrides={}){
  const request={op:'register',name:'nightjar',fee:'1000000000000000000000000',
    nonce:'0',start:'1900000000',end:'1900000900',...overrides};
  const {digest}=buildIntent(record,request);
  const signature=hexlify(sign(null,getBytes(digest),keys.privateKey));
  return {packet:{request,signature,publicKey},digest};
}
const {packet,digest}=signed();
const call=packIntent(record,packet.request,publicKey,packet.signature);
function setup(){
  const fixture={count:0,time:head.timestamp,nonce:0n,ready:true,chain:'0xaa36a7',
    simulation:'0x',canonical:head,block,receipt,journal:new Map()};
  const checkDeployment=async()=>fixture.ready;
  const send=async tx=>{
    fixture.count++;
    fixture.tx={...tx,input:tx.data,hash,blockHash:block.hash,blockNumber:block.number,transactionIndex:'0x0'};
    if(fixture.lost)throw Error('private diagnostic '+packet.signature);
    return hash;
  };
  async function rpc(method,args){
    switch(method){
      case 'eth_chainId':return fixture.chain;
      case 'eth_getBlockByNumber':
        if(args[0]==='latest')return {...head,timestamp:fixture.time};
        if(args[0]===head.number)return fixture.canonical;
        if(args[0]===block.number)return fixture.block;
        break;
      case 'eth_call':
        assert.deepEqual(args[1],{blockHash:head.hash,requireCanonical:true});
        if(args[0].data===id('nonce()').slice(0,10))return toBeHex(fixture.nonce,32);
        fixture.simulated=args[0];
        return fixture.simulation;
      case 'eth_getTransactionByHash':return fixture.tx;
      case 'eth_getTransactionReceipt':return fixture.receipt;
    }
    assert.fail('Unexpected relay RPC');
  }
  fixture.config={rpc,checkDeployment,send,from,record,journal:fixture.journal};
  fixture.relay=createRelay(fixture.config);
  return fixture;
}

test('sponsor pays gas on a pinned, simulated call and observes canonical inclusion',async()=>{
  const f=setup();
  assert.deepEqual(await f.relay.status(digest),{id:digest,state:'unknown',hash:null});
  assert.deepEqual(await f.relay.submit(packet),{id:digest,hash});
  assert.deepEqual(f.simulated,{...call,from,gas:toQuantity(15000000),chainId:'0xaa36a7'});
  assert.equal(f.tx.input,call.data);
  assert.equal(JSON.stringify([...f.journal]).includes(packet.signature),false);
  f.receipt=null;
  assert.deepEqual(await f.relay.status(digest),{id:digest,state:'submitted',hash});
  f.receipt=receipt;
  assert.deepEqual(await f.relay.status(digest),{id:digest,state:'mined',hash});
  f.block={...block,hash:id('replaced')};
  await assert.rejects(f.relay.status(digest),/unverified/);
  f.block=block;
  f.receipt={...receipt,status:'0x0'};
  assert.equal((await f.relay.status(digest)).state,'reverted');
});

test('concurrent retries, new signatures for the same digest, and repeated delivery send once',async()=>{
  const f=setup();
  const results=await Promise.all([packet,packet,signed().packet].map(p=>f.relay.submit(p)));
  for(const item of results)assert.deepEqual(item,{id:digest,hash});
  await assert.rejects(f.relay.submit(signed({name:'anothername'}).packet),/reserved/);
  f.nonce=1n;
  assert.deepEqual(await createRelay(f.config).submit(packet),{id:digest,hash});
  assert.equal(f.count,1);
});

test('ambiguous submission is never resent and a hash needs verified call linkage',async()=>{
  const f=setup();
  f.lost=true;
  await assert.rejects(f.relay.submit(packet),{message:'Delivery unresolved. Reconcile the transaction without resending.'});
  assert.deepEqual(await f.relay.status(digest),{id:digest,state:'ambiguous',hash:null});
  const reloaded=createRelay(f.config);
  await assert.rejects(reloaded.submit(packet),/unresolved/);
  await assert.rejects(reloaded.reconcile(digest,id('other')),/unverified/);
  const sent=f.tx;
  for(const changed of [{from:address(9)},{to:address(6)},{input:'0x'},{chainId:'0x1'},{value:'0x1'}]){
    f.tx={...sent,...changed};
    await assert.rejects(reloaded.reconcile(digest,hash),/unverified/);
  }
  f.tx=sent;
  assert.equal((await reloaded.reconcile(digest,hash)).state,'mined');
  assert.deepEqual(await reloaded.submit(packet),{id:digest,hash});
  assert.equal(f.count,1);
});

test('wrong packet, modified request, invalid signature or unexpected transaction fields never reach the signer',async()=>{
  const f=setup();
  for(const change of [{gas:'0x1'},{to:from},{data:'0x1234'},{request:{...packet.request,name:'othername'}},
    {signature:'0x'+'00'.repeat(3309)},{publicKey:'0x'+'11'.repeat(1952)}]){
    await assert.rejects(f.relay.submit({...packet,...change}),/Invalid signed authorization/);
  }
  assert.equal(f.count,0);
  assert.equal(f.simulated,undefined);
});

test('check network, deployment, time, nonce, simulation and canonical block before dispatch',async()=>{
  for(const change of [{chain:'0x1'},{ready:false},{time:toQuantity(1899999999)},
    {time:toQuantity(1900000901)},{nonce:1n},{simulation:'0x01'},{canonical:{hash:id('changed')}}]){
    const f=Object.assign(setup(),change);
    await assert.rejects(f.relay.submit(packet),/Relay check failed/);
    assert.equal(f.count,0);
    assert.equal(f.journal.size,0);
  }
  const f=setup();
  f.time=toQuantity(1900000900);
  await f.relay.submit(packet);
  assert.equal(f.count,1);
  assert.throws(()=>createRelay({...f.config,maxGas:17000000n}),/policy/);
});
