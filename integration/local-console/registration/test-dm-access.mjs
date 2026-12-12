// Controlled local authority fixture. Real registry handoff is exercised by test-social-browser.py.
import assert from 'node:assert/strict';
import {mkdtemp,readdir,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Wallet,Interface,id} from 'ethers';
import {challengeClock} from './dm-reads.mjs';
import {openHistory} from './dm-history.mjs';
import {makeReader,sealMessage,readKey,wrapKey,openMessage} from './dm-crypto.mjs';
import {chatIdentity,invitationDuration,reversed,statement} from './direct-protocol.mjs';
import {binding,digest,messageSigner,signPacket,signGrant,unlockText} from './dm-protocol.mjs';

const original=Wallet.createRandom(),successor=Wallet.createRandom();
const home=await mkdtemp(join(tmpdir(),'caw-history-test-'));
const abi=new Interface(['function authority(uint256) view returns(address,uint256)','function ownerOf(uint256) view returns(address)']);
const base={registry:Wallet.createRandom().address,genesis:id('local-dm'),actions:{posts:Wallet.createRandom().address}};
let owner=original.address,tokenOwner=owner,epoch=1n,head=id('mint');
let gaps=0;
async function request(method,params){
  if(method==='eth_chainId' && gaps>0){
    gaps--;
    throw new DOMException('Lost read','TimeoutError');
  }
  if(method==='eth_chainId')return '0x539';
  if(method==='eth_getBlockByNumber')return {hash:params[0]==='latest'?head:base.genesis};
  assert.equal(method,'eth_call');
  assert.equal(params[0].to,base.registry);
  assert.deepEqual(params[1],{blockHash:head,requireCanonical:true});
  const {name,args}=abi.parseTransaction(params[0]);
  assert.equal(args[0],BigInt(id('evergreen')));
  return abi.encodeFunctionResult(name,name==='ownerOf'?[tokenOwner]:[owner,epoch]);
}

let service;
try{
  service=await openHistory(base,request,home);
  const config={...base,history:service.publicConfig};
  assert.deepEqual(config.history,{mode:'participants-v3'});
  assert.deepEqual(await readdir(home),['participants-v3']);
  assert.deepEqual(await readdir(join(home,'participants-v3')),['dm-history.sqlite']);
  const device=await makeReader(),reader=device.key;
  async function sign(wallet,before,scope=config){
    const challenge=await service.access('challenge',{name:'evergreen',reader,before});
    const text=unlockText(scope,challenge.who,{...challenge,reader,before});
    return {challenge:challenge.challenge,signature:await wallet.signMessage(text)};
  }
  const read=proof=>service.access('history',proof);
  const realClock=Date.now;
  const skewed=await sign(original);
  const starts=realClock();
  try{
    Date.now=()=>starts-12000;
    assert.equal((await read(skewed)).who.epoch,'1');
    await assert.rejects(read(skewed));
  }finally{Date.now=realClock;}
  let wall=starts,tick=13;
  const clock=challengeClock(()=>wall,()=>tick);
  wall-=12000;tick+=59999;
  assert.equal(clock.expires-clock.now(),1);
  tick++;
  assert.equal(clock.now(),clock.expires);
  wall=starts+60001;
  assert.ok(clock.now()>clock.expires);
  const expired=await sign(original);
  try{
    Date.now=()=>realClock()+61000;
    await assert.rejects(read(expired));
  }finally{Date.now=realClock;}
  await assert.rejects(read(expired));
  console.log('PASS relay clock rollback, monotonic expiry at 60 s, wall expiry and one-use challenge.');
  const outage=await sign(original);
  gaps=2;
  await assert.rejects(read(outage),{name:'TimeoutError'});
  assert.equal(gaps,0);
  await assert.rejects(read(outage));
  const first=await sign(original);
  gaps=1;
  assert.deepEqual((await read(first)).messages,[]);
  await assert.rejects(read(first));
  await assert.rejects(read(await sign(successor)));
  await assert.rejects(read(await sign(original,undefined,{...config,registry:successor.address})));
  await assert.rejects(read(await sign(original,undefined,{...config,genesis:id('other-genesis')})));
  const stale=await sign(original),returned=await sign(original);
  tokenOwner=successor.address;
  await assert.rejects(sign(original));
  owner=tokenOwner;epoch++;head=id('transfer');
  await assert.rejects(read(stale));
  const correct=await sign(successor);
  assert.equal((await read(correct)).who.epoch,'2');
  const changing=await sign(successor);
  gaps=1;
  const moving=read(changing);
  owner=tokenOwner=original.address;epoch++;head=id('return');
  await assert.rejects(moving);
  await assert.rejects(read(changing));
  console.log('PASS one-shot history read recovery, repeated outage and owner change fail closed.');
  await assert.rejects(read(returned));
  const refreshed=await sign(original);
  assert.equal((await read(refreshed)).who.epoch,'3');
  const previous=await sign(original);
  service.close();
  service=await openHistory(base,request,home);
  assert.deepEqual(service.publicConfig,config.history);
  await assert.rejects(read(previous));
  assert.equal((await read(await sign(original))).who.epoch,'3');
  console.log('PASS DM access: ownerOf and authority agree, owner/epoch change, return transfer, scoped signature, one page once, restart.');
  service.close();
  service=null;
  await checkGrants(config,device);
}finally{
  service?.close();
  await rm(home,{recursive:true,force:true});
}

// A retained device can share only its own conversation with the verified
// successor. A second transfer of the other name exercises chained recovery.
async function checkGrants(config,oldDevice){
  const other=Wallet.createRandom(),nextOther=Wallet.createRandom();
  const [otherDevice,newDevice,nextDevice]=await Promise.all([makeReader(),makeReader(),makeReader()]);
  const blocks=new Map([
    [id('original'),[[original.address,1n],[other.address,1n]]],
    [id('handoff'),[[successor.address,2n],[other.address,1n]]],
    [id('next-handoff'),[[successor.address,2n],[nextOther.address,2n]]]
  ]);
  let anchor=id('original');
  async function chain(method,params){
    if(method==='eth_chainId')return '0x539';
    if(method==='eth_getBlockByNumber')return {hash:params[0]==='latest'?anchor:base.genesis};
    assert.equal(method,'eth_call');
    assert.equal(params[1].requireCanonical,true);
    const {name,args}=abi.parseTransaction(params[0]);
    const index=[BigInt(id('evergreen')),BigInt(id('nightowl'))].indexOf(args[0]);
    const who=blocks.get(params[1].blockHash)[index];
    return abi.encodeFunctionResult(name,name==='authority'?who:[who[0]]);
  }
  async function invite(context,wallet,vault){
    const signer=await messageSigner();
    const offer={key:(await messageSigner()).publicKey,signer:signer.publicKey,
      vault:vault.key,expires:Date.now()+invitationDuration};
    offer.signature=await wallet.signMessage(statement(context,offer));
    return {offer,key:signer.privateKey};
  }
  async function session(name,left,leftVault,right,rightVault){
    const context=await chatIdentity(chain,config,name,name==='evergreen'?'nightowl':'evergreen');
    return {context,...await invite(context,left,leftVault),peer:await invite(reversed(context),right,rightVault)};
  }
  async function page(name,wallet,device){
    const reader=device.key;
    const challenge=await service.access('challenge',{name,reader});
    const text=unlockText(config,challenge.who,{...challenge,reader});
    const signature=await wallet.signMessage(text);
    const result=await service.access('history',{challenge:challenge.challenge,signature});
    assert.equal(result.messages.length,1);
    return result.messages[0];
  }
  service=await openHistory(base,chain,home);
  const first=await session('evergreen',original,oldDevice,other,otherDevice);
  const aad=binding(first.context,first.offer,first.peer.offer,1,anchor),messageId=digest(aad);
  const body='A participant-only history fixture.';
  const {sealed,raw}=await sealMessage(oldDevice.key,aad,body);
  sealed.peerWrapped=await wrapKey(otherDevice.key,aad,raw);
  raw.fill(0);
  const sig=await signPacket(first.key,aad,sealed);
  await service.save(first,1,{anchor,sealed,sig},()=>true);
  const saved=await page('nightowl',other,otherDevice);
  assert.deepEqual(saved.archive.sealed,sealed);
  assert(!('wrapped' in saved) && !('grant' in saved));
  async function rewrap(client,device,source){
    const content=await readKey(device.privateKey,aad,source);
    try{
      const grant={anchor,wrapped:await wrapKey(client.peer.offer.vault,aad,content)};
      grant.sig=await signGrant(client.key,client.context,client.offer,client.peer.offer,messageId,grant);
      return grant;
    }finally{content.fill(0);}
  }
  anchor=id('handoff');
  const chat=await session('nightowl',other,otherDevice,successor,newDevice);
  const grant=await rewrap(chat,otherDevice,saved.archive.sealed.peerWrapped);
  const share=(client,payload)=>service.grant(client,messageId,payload,()=>true);
  await assert.rejects(share(chat,{...grant,anchor:id('original')}));
  await assert.rejects(service.grant(chat,messageId,grant,()=>false));
  assert(!(await page('evergreen',successor,newDevice)).grant);
  await share(chat,grant);
  await share(chat,await rewrap(chat,otherDevice,saved.archive.sealed.peerWrapped));
  service.close();
  service=await openHistory(base,chain,home);
  assert(!(await page('evergreen',successor,oldDevice)).grant);
  const inherited=await page('evergreen',successor,newDevice);
  assert.equal(inherited.grant.wrapped,grant.wrapped);
  await assert.rejects(readKey(oldDevice.privateKey,aad,grant.wrapped));
  anchor=id('next-handoff');
  await assert.rejects(share(chat,grant));
  const retained=await page('evergreen',successor,newDevice);
  const next=await session('evergreen',successor,newDevice,nextOther,nextDevice);
  await share(next,await rewrap(next,newDevice,retained.grant.wrapped));
  const delivered=await page('nightowl',nextOther,nextDevice);
  const clear=await readKey(nextDevice.privateKey,aad,delivered.grant.wrapped);
  try{assert.equal(await openMessage(clear,aad,delivered.archive.sealed),body);}
  finally{clear.fill(0);}
  console.log('PASS participant grants: both usernames transferred, historical anchors, closed chat, device isolation and durable chain of handoffs.');
}
