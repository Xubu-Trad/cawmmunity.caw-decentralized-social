import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {id,parseEther,ZeroHash,ZeroAddress} from 'ethers';
import {singlePostProof} from '../single-post-proof.mjs';

export async function testPaidLike({funder,relayer,registry,likes,wallet,token,post,author,authorize,registerType,invalid}) {
  const keys=generateKeyPairSync('ml-dsa-65');
  const pk=keys.publicKey.export({format:'der',type:'spki'}).subarray(-1952);
  const actor=(await wallet(pk)).connect(relayer);
  const name='quantum02', nameHash=id(name), fee=parseEther('2000');
  const [price,available]=await registry.lookup(name);
  assert.equal(available,ZeroAddress);
  await (await token.transfer(actor.target,price+fee)).wait();
  const regSig=authorize(keys.privateKey,registerType,actor.target,0,['bytes32','uint256'],[nameHash,price]);
  await (await actor.register(name,price,pk,regSig)).wait();
  const [owner,epoch]=await registry.authority(BigInt(nameHash));
  assert.equal(owner,actor.target);
  const rpc=funder.provider.send.bind(funder.provider);
  const target=post.receipt.hash;
  const proof=await singlePostProof(rpc,{hash:target,block:post.receipt.blockNumber,blockHash:post.receipt.blockHash},await rpc('eth_blockNumber',[]));
  const [one,three]=post.stakers;
  const members=[one,three].sort((a,b)=>BigInt(a)<BigInt(b)?-1:1);
  const type='CommunityCawLikeV1(uint256 chainId,address custody,address registry,uint256 nonce,address likes,uint256 tokenId,uint256 epoch,bytes32 post,uint256 fee)';
  const signature=authorize(keys.privateKey,type,actor.target,1,['address','uint256','uint256','bytes32','uint256'],
    [likes.target,BigInt(nameHash),epoch,target,fee]);
  await assert.rejects(actor.like.staticCall(name,ZeroHash,members,proof,pk,signature),invalid);
  assert.equal(await likes.liked(target,nameHash),false);
  const tx=await actor.like(name,target,members,proof,pk,signature);
  await tx.wait();
  const rc=await funder.provider.getTransactionReceipt(tx.hash);
  assert.equal(rc.status,1);
  assert.equal(rc.from,relayer.address);
  const logs=(c,event)=>rc.logs.filter(l=>l.address.toLowerCase()===c.target.toLowerCase() &&
    l.topics[0]===c.interface.getEvent(event).topicHash).map(l=>Array.from(c.interface.parseLog(l).args));
  const credits=members.map(staker=>[staker,parseEther(staker===one?'1':'3'),parseEther(staker===one?'100':'300')]);
  const transfers=[[actor.target,author,parseEther('1600')],...credits.map(([s,,v])=>[actor.target,s,v])];
  assert.deepEqual(logs(likes,'Liked'),[[target,actor.target,author,name,parseEther('4')]]);
  assert.deepEqual(logs(likes,'Credit'),credits);
  assert.deepEqual(logs(token,'Transfer'),transfers);
  assert.equal(transfers.reduce((total,[,,value])=>total+value,0n),fee);
  for(const [addr,delta] of [[actor.target,-fee],...transfers.map(([,to,value])=>[to,value])]) {
    const before=await token.balanceOf(addr,{blockTag:rc.blockNumber-1});
    assert.equal(await token.balanceOf(addr,{blockTag:rc.blockNumber})-before,delta);
  }
  assert.equal(await token.allowance(actor.target,likes.target),0n);
  assert.equal(await likes.liked(target,nameHash),true);
  await assert.rejects(actor.like.staticCall(name,target,members,proof,pk,signature),invalid);
  console.log(JSON.stringify({name,target,like:rc.hash,gas:String(rc.gasUsed),author,authorCAW:1600,stakers:{[one]:100,[three]:300}}));
}
