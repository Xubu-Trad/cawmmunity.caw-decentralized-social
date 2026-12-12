// Synthetic signature and relay checks. Browser + EVM coverage is separate.
import assert from 'node:assert/strict';
import {Readable} from 'node:stream';
import {Interface,Wallet,hexlify,id} from 'ethers';
import {serveDirect} from './direct-relay.mjs';
import {chatIdentity,invitationDuration,reversed,statement,verifyOffer} from './direct-protocol.mjs';

const alice=Wallet.createRandom(),bob=Wallet.createRandom();
const config={genesis:id('chat-genesis'),registry:Wallet.createRandom().address,actions:{}};
const abi=new Interface(['function authority(uint256) view returns(address,uint256)']);
let epoch=1n,read=request,preflight;
async function request(method,params=[]){
  if(method==='eth_chainId')return '0x539';
  if(method==='eth_getBlockByNumber')return {hash:params[0]==='latest'?id('head'):config.genesis};
  assert.equal(method,'eth_call');
  assert.deepEqual(params[1],{blockHash:id('head'),requireCanonical:true});
  assert.equal(params[0].to,config.registry);
  const [token]=abi.decodeFunctionData('authority',params[0].data);
  const [owner,generation]=token===BigInt(id('alice'))?[alice.address,1n]:[bob.address,epoch];
  return abi.encodeFunctionResult('authority',[owner,generation]);
}

const identity=await chatIdentity(request,config,'alice','bob');
async function invite(signer,context){
  const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},false,['deriveBits']);
  const key=hexlify(new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey)));
  const offer={from:context.self.name,to:context.peer.name,key,expires:Date.now()+invitationDuration};
  return {...offer,signature:await signer.signMessage(statement(context,offer))};
}
const a=await invite(alice,identity),b=await invite(bob,reversed(identity));
verifyOffer(identity,a);
verifyOffer(reversed(identity),b);
for(const altered of [
  {...identity,genesis:id('different-chain')},{...identity,registry:bob.address},
  {...identity,self:{...identity.self,epoch:'2'}},{...identity,peer:{...identity.peer,name:'other'}}
])assert.throws(()=>verifyOffer(altered,a));
for(const altered of [
  {...a,key:b.key},{...a,expires:Date.now()-1},{...a,signature:b.signature}
])assert.throws(()=>verifyOffer(identity,altered));

async function call(action,input,code=200,origin='http://127.0.0.1:34736'){
  const req=Readable.from([Buffer.from(JSON.stringify(input))]);
  req.url='/direct/'+action;
  req.method='POST';
  req.headers={host:'127.0.0.1:34736',origin,'content-type':'application/json'};
  const response={
    code:200,setHeader(){},writeHead(c){this.code=c;return this;},end(value){this.body=JSON.parse(value);}
  };
  await serveDirect(req,response,config,{send:read},null,null,preflight);
  assert.equal(response.code,code);
  return response.body;
}
await call('hello',a,403,'http://127.0.0.1:1');
await call('hello',{...a,key:b.key},400);
const left=await call('hello',a);
await call('hello',a,400);
assert.deepEqual(await call('poll',{...left,cursor:0}),{});
const right=await call('hello',b);
const body='0x'+'12'.repeat(26);
await call('send',{...left,seq:0,body});
await call('send',{...left,seq:0,body},400);
await call('send',{...left,seq:2,body},400);
const delivery=await call('poll',{...right,cursor:0});
assert.deepEqual(delivery.messages,[{seq:0,body}]);
assert.equal(delivery.offer.key,a.key);
assert.deepEqual((await call('poll',{...right,cursor:1})).messages,[]);
// Repeat the same pair of failed ownership reads seen in the regression fixture.
const timeout=()=>{throw new DOMException('Local read timed out','TimeoutError');};
let failures=2,checks=0;
preflight=async()=>{checks++;};
read=(method,...rest)=>method==='eth_chainId' && failures-- > 0?timeout():request(method,...rest);
const recovered=await Promise.all([call('poll',{...left,cursor:0}),call('poll',{...right,cursor:0})]);
assert.equal(checks,4);
assert.deepEqual(recovered[0].messages,[]);
assert.deepEqual(recovered[1],delivery);
read=request;
let attempts=0;
preflight=async()=>{if(++attempts===1)timeout();};
assert.deepEqual(await call('poll',{...right,cursor:0}),delivery);
assert.equal(attempts,2);
attempts=0;
preflight=async()=>{attempts++;timeout();};
assert.deepEqual(await call('poll',{...right,cursor:0},503),{});
assert.equal(attempts,2);
for(const action of ['grant','send','deliver']){
  attempts=0;
  await call(action,left,400);
  assert.equal(attempts,1);
}
attempts=0;
preflight=async()=>{attempts++;throw Error('Unexpected chain');};
await call('poll',{...right,cursor:0},400);
assert.equal(attempts,1);
preflight=undefined;
read=(method,...rest)=>{
  if(method==='eth_call' && epoch===1n){epoch++;timeout();}
  return request(method,...rest);
};
assert.deepEqual(await call('poll',{...right,cursor:0}),{ended:true});
assert.equal(epoch,2n);
read=request;
console.log('PASS two interrupted polls, same cursor, preflight retry, bounded outage, no repeated writes and changed ownership during retry.');
await call('send',{...left,seq:1,body},400);
assert.deepEqual(await call('poll',{...right,cursor:1}),{ended:true});
assert.deepEqual(await call('end',right),{ended:true});
await call('send',{...right,seq:1,body},400);
await call('poll',{ticket:'invalid',cursor:0},400);
await call('hello',await invite(alice,identity),400);
console.log('PASS direct chat invitations, chain and peer binding, duplicate rejection, changed NFT epoch and chat closure.');
