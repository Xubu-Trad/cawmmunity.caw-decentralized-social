// Run against a disposable --portal instance. Only read RPCs are needed.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {id,ZeroHash} from 'ethers';
import {createLocalRpc} from '../local-rpc.mjs';
import {readSocial} from './social-reader.mjs';

export async function testSocialReader(rpc){
  // Record real responses once, then exercise missing or conflicting data on
  // that exact branch without changing any account or mining a new block.
  const captured=new Map();
  const key=(method,args)=>JSON.stringify([method,args]);
  const snapshot=await readSocial(async(method,args)=>{
    const result=await rpc(method,args);
    captured.set(key(method,args),result);
    return result;
  });
  const reader=snapshot.profiles.find(p=>p.name==='reader01');
  const author=snapshot.profiles.find(p=>p.name==='hunter01');
  assert.equal(reader.tokenId,BigInt(id(reader.name)).toString());
  assert.equal(reader.epoch,'2');
  assert.ok(reader.following.includes(author.name));
  const recaw=snapshot.items.find(i=>i.post.kind==='recaw' && i.post.name===reader.name);
  const original=snapshot.items.find(i=>i.post.hash===recaw.post.originalHash);
  assert.equal(original.post.name,author.name);
  assert.equal(original.post.author,author.owner);
  assert.equal(original.post.body,recaw.post.body);
  assert.ok(original.post.timestamp>0);
  assert.ok(original.height<recaw.height);
  assert.ok(snapshot.likes.some(l=>l.name===reader.name && l.hash===original.post.hash));
  for(const item of snapshot.items){
    assert.ok(Number.isSafeInteger(item.index) && Number.isSafeInteger(item.height));
  }
  const pinned=await readSocial(rpc,{height:snapshot.height,hash:snapshot.head});
  assert.deepEqual(pinned,snapshot);
  function replay(edit){
    return async(method,args)=>{
      const k=key(method,args);
      assert.ok(captured.has(k),'Unrecorded RPC '+method);
      return edit(method,args,captured.get(k));
    };
  }
  for(const signature of [
    'Transfer(address,address,uint256)','Published(uint256,address,string,string,uint256)',
    'Followed(string,string,address,address,uint256)','Liked(bytes32,address,address,string,uint256)',
    'ReCAWed(bytes32,address,address,string,uint256)'
  ]){
    await assert.rejects(readSocial(replay((method,args,result)=>
      method==='eth_getLogs' && args[0].topics[0]===id(signature) ? [] : result
    )),/node omitted/);
  }
  await assert.rejects(readSocial(replay((method,args,result)=>
    method==='eth_call' && args[0].data.startsWith(id('ownerOf(uint256)').slice(0,10)) ? ZeroHash : result
  )),/transfer history/);
  let reads=0;
  await assert.rejects(readSocial(replay((method,args,result)=>
    method==='eth_getBlockByNumber' && args[0]==='latest' && ++reads===2 ? {...result,hash:ZeroHash} : result
  )),/Head changed/);
  await assert.rejects(readSocial(rpc,{height:snapshot.height,hash:ZeroHash}),/supplied checkpoint/);
  console.log('PASS social reader: public profiles, ownership transfer, paid posts, reCAWs, likes, follows, pinned and inconsistent snapshots');
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const portal=new URL(process.argv[2]??'http://127.0.0.1:34736');
  assert.equal(portal.protocol,'http:');
  assert.equal(portal.hostname,'127.0.0.1');
  const config=await fetch(new URL('/config',portal),{redirect:'error'});
  assert.ok(config.ok);
  await testSocialReader(createLocalRpc((await config.json()).endpoint));
}
