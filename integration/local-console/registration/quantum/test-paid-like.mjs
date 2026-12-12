import {maxWindowStart} from './test-social-deadline.mjs';
import {checkSocialDeadline,nextDeadline} from './test-social-deadline.mjs';
import assert from 'node:assert/strict';
import {generateKeyPairSync} from 'node:crypto';
import {id,parseEther,ZeroHash,ZeroAddress} from 'ethers';
import {singlePostProof} from '../single-post-proof.mjs';

export async function testPaidLike({funder,relayer,registry,likes,recaws,follows,wallet,token,post,author,moveAway,moveBack,alternateOwner,authorize,registerType,invalid}) {
  const keys=generateKeyPairSync('ml-dsa-65');
  const pk=keys.publicKey.export({format:'der',type:'spki'}).subarray(-1952);
  const actor=(await wallet(pk)).connect(relayer);
  const name='quantum02', nameHash=id(name), fee=parseEther('2000');
  const [price,available]=await registry.lookup(name);
  assert.equal(available,ZeroAddress);
  await (await token.transfer(actor.target,price+fee)).wait();
  const deadline = (await funder.provider.getBlock('latest')).timestamp + 120;
  const regSig=authorize(keys.privateKey,registerType,actor.target,0,['bytes32','uint256','uint256'],[nameHash,price,deadline]);
  await (await actor.register(name,price,maxWindowStart(deadline),deadline,pk,regSig)).wait();
  const [owner,epoch]=await registry.authority(BigInt(nameHash));
  assert.equal(owner,actor.target);
  const rpc=funder.provider.send.bind(funder.provider);
  const target=post.receipt.hash;
  const proof=await singlePostProof(rpc,{hash:target,block:post.receipt.blockNumber,blockHash:post.receipt.blockHash},await rpc('eth_blockNumber',[]));
  const [one,three]=post.stakers;
  const members=[one,three].sort((a,b)=>BigInt(a)<BigInt(b)?-1:1);
  const type='CommunityCawLikeV4(bytes32 deploymentDomain,uint256 chainId,address custody,address registry,uint256 nonce,address likes,uint256 tokenId,uint256 epoch,bytes32 post,uint256 fee,uint256 validAfter,uint256 deadline)';
  const likeDeadline=await nextDeadline(funder.provider);
  const signLike=options=>authorize(keys.privateKey,type,actor.target,1,['address','uint256','uint256','bytes32','uint256','uint256'],
    [likes.target,BigInt(nameHash),epoch,target,fee,likeDeadline],options);
  const signature=signLike();
  await assert.rejects(actor.like.staticCall(name,ZeroHash,members,proof,maxWindowStart(likeDeadline),likeDeadline,pk,signature),invalid);
  assert.equal(await likes.liked(target,nameHash),false);
  async function checkReceipt(submitted,contract,event,fee,authorShare,small,large,eventArgs=[target,actor.target,author,name,parseEther('4')]) {
    const tx=await submitted;
    await tx.wait();
    const rc=await funder.provider.getTransactionReceipt(tx.hash);
    assert.equal(rc.status,1);
    assert.equal(rc.from,relayer.address);
    const logs=(c,event)=>rc.logs.filter(l=>l.address.toLowerCase()===c.target.toLowerCase() &&
      l.topics[0]===c.interface.getEvent(event).topicHash).map(l=>Array.from(c.interface.parseLog(l).args));
    const credits=members.map(staker=>[staker,parseEther(staker===one?'1':'3'),parseEther(staker===one?String(small):String(large))]);
    const transfers=[[actor.target,author,parseEther(String(authorShare))],...credits.map(([s,,v])=>[actor.target,s,v])];
    assert.deepEqual(logs(contract,event),[eventArgs]);
    assert.deepEqual(logs(contract,'Credit'),credits);
    assert.deepEqual(logs(token,'Transfer'),transfers);
    assert.equal(transfers.reduce((total,[,,value])=>total+value,0n),fee);
    for(const [addr,delta] of [[actor.target,-fee],...transfers.map(([,to,value])=>[to,value])]) {
      const before=await token.balanceOf(addr,{blockTag:rc.blockNumber-1});
      assert.equal(await token.balanceOf(addr,{blockTag:rc.blockNumber})-before,delta);
    }
    assert.equal(await token.allowance(actor.target,contract.target),0n);
    return rc;
  }
  function atDeadline(method,contract,args,deadline,signTerms,activity) {
    return checkSocialDeadline({wallet:actor,token,spender:contract.target,recipients:[author,...members],method,args,deadline,signTerms,activity});
  }
  const rc=await checkReceipt(atDeadline(actor.like,likes,[name,target,members,proof,maxWindowStart(likeDeadline),likeDeadline,pk,signature],
    likeDeadline,signLike,opts=>Promise.all([likes.liked(target,nameHash,opts),likes.authorOf(target,opts)])),likes,'Liked',fee,1600,100,300);
  assert.equal(await likes.liked(target,nameHash),true);
  await assert.rejects(actor.like.staticCall(name,target,members,proof,maxWindowStart(likeDeadline),likeDeadline,pk,signature),invalid);
  console.log(JSON.stringify({name,target,like:rc.hash,gas:String(rc.gasUsed),author,authorCAW:1600,stakers:{[one]:100,[three]:300}}));

  const repostFee=parseEther('4000');
  await (await token.transfer(actor.target,repostFee)).wait();
  const nonce=await actor.nonce();
  assert.equal(nonce,2n);
  assert.equal(await likes.authorOf(target),author);
  const repostType='CommunityCawReCAWV4(bytes32 deploymentDomain,uint256 chainId,address custody,address registry,uint256 nonce,address recaws,uint256 tokenId,uint256 epoch,bytes32 post,uint256 fee,uint256 validAfter,uint256 deadline)';
  const repostDeadline=await nextDeadline(funder.provider);
  const types=['address','uint256','uint256','bytes32','uint256','uint256'];
  const values=[recaws.target,BigInt(nameHash),epoch,target,repostFee,repostDeadline];
  const signReaction=(actionType,options)=>authorize(keys.privateKey,actionType,actor.target,nonce,types,values,options);
  const repostSig=signReaction(repostType);
  await assert.rejects(actor.recaw.staticCall(name,target,members,proof,maxWindowStart(repostDeadline),repostDeadline,pk,signReaction(type)),invalid);
  await assert.rejects(actor.recaw.staticCall(name,ZeroHash,members,proof,maxWindowStart(repostDeadline),repostDeadline,pk,repostSig),invalid);
  assert.equal(await recaws.reposted(target,nameHash),false);
  const repost=await checkReceipt(atDeadline(actor.recaw,recaws,[name,target,members,proof,maxWindowStart(repostDeadline),repostDeadline,pk,repostSig],
    repostDeadline,options=>signReaction(repostType,options),opts=>recaws.reposted(target,nameHash,opts)),recaws,'ReCAWed',repostFee,2000,500,1500);
  assert.equal(await recaws.reposted(target,nameHash),true);
  assert.equal(await actor.nonce(),nonce+1n);
  await assert.rejects(actor.recaw.staticCall(name,target,members,proof,maxWindowStart(repostDeadline),repostDeadline,pk,repostSig),invalid);
  console.log(JSON.stringify({name,target,recaw:repost.hash,gas:String(repost.gasUsed),author,authorCAW:2000,stakers:{[one]:500,[three]:1500}}));

  const followed='quantum01', targetId=BigInt(id(followed)), followFee=parseEther('30000');
  const [recipient,targetEpoch]=await registry.authority(targetId);
  assert.equal(recipient,author);
  await (await token.transfer(actor.target,followFee)).wait();
  const followNonce=await actor.nonce();
  assert.equal(followNonce,3n);
  const followDeadline=await nextDeadline(funder.provider);
  const signFollow=(reviewedEpoch,options)=>authorize(keys.privateKey,'CommunityCawFollowV4(bytes32 deploymentDomain,uint256 chainId,address custody,address registry,uint256 nonce,address follows,uint256 tokenId,uint256 epoch,uint256 targetId,address reviewedOwner,uint256 targetEpoch,uint256 fee,uint256 validAfter,uint256 deadline)',actor.target,followNonce,
    ['address','uint256','uint256','uint256','address','uint256','uint256','uint256'],
    [follows.target,BigInt(nameHash),epoch,targetId,recipient,reviewedEpoch,followFee,followDeadline],options);
  const followSig=signFollow(targetEpoch);
  await assert.rejects(actor.follow.staticCall(name,followed,recipient,members,maxWindowStart(followDeadline),followDeadline,pk,signFollow(targetEpoch-1n)),invalid);
  await assert.rejects(actor.follow.staticCall(name,followed,actor.target,members,maxWindowStart(followDeadline),followDeadline,pk,followSig),invalid);
  assert.equal(await follows.following(nameHash,id(followed)),false);
  // The exact signed calldata is executable before the target NFT moves.
  const args=[name,followed,recipient,members,maxWindowStart(followDeadline),followDeadline,pk,followSig];
  await actor.follow.staticCall(...args);
  const addresses=[actor.target,recipient,alternateOwner,...members];
  async function rejectMinedFollow(change) {
    await assert.rejects(actor.follow.staticCall(...args),invalid);
    const tx=await actor.follow(...args,{gasLimit:15000000});
    await assert.rejects(tx.wait(),e=>e.receipt?.status===0);
    const receipt=await funder.provider.getTransactionReceipt(tx.hash);
    assert.equal(receipt.status,0);
    assert.equal(receipt.blockNumber,change.blockNumber+1);
    assert.equal(receipt.logs.length,0);
    const before={blockTag:change.blockNumber}, after={blockTag:receipt.blockNumber};
    for(const address of addresses) {
      assert.equal(await token.balanceOf(address,after),await token.balanceOf(address,before));
    }
    for(const block of [before,after]) {
      assert.equal(await actor.nonce(block),followNonce);
      assert.equal(await token.allowance(actor.target,follows.target,block),0n);
      assert.equal(await follows.following(nameHash,id(followed),block),false);
    }
    console.log(JSON.stringify({transfer:change.hash,transferBlock:change.blockNumber,
      staleFollow:tx.hash,failedBlock:receipt.blockNumber,status:receipt.status,logs:receipt.logs.length,
      checkedBalances:addresses,deltaCAW:0}));
  }
  await rejectMinedFollow(await moveAway());
  // Restoring the same address still leaves the original signature stale.
  await rejectMinedFollow(await moveBack());
  const [currentOwner,currentEpoch]=await registry.authority(targetId);
  assert.equal(currentOwner,recipient);
  assert.equal(currentEpoch,targetEpoch+2n);
  const freshSig=signFollow(currentEpoch);
  const follow=await checkReceipt(atDeadline(actor.follow,follows,[name,followed,recipient,members,maxWindowStart(followDeadline),followDeadline,pk,freshSig],
    followDeadline,options=>signFollow(currentEpoch,options),opts=>follows.following(nameHash,id(followed),opts)),
    follows,'Followed',followFee,24000,1500,4500,[name,followed,actor.target,recipient,parseEther('4')]);
  assert.equal(await follows.following(nameHash,id(followed)),true);
  assert.equal(await actor.nonce(),followNonce+1n);
  await assert.rejects(actor.follow.staticCall(name,followed,recipient,members,maxWindowStart(followDeadline),followDeadline,pk,freshSig),invalid);
  console.log(JSON.stringify({name,followed,follow:follow.hash,block:follow.blockNumber,payer:actor.target,recipient,
    recipientCAW:24000,stakers:{[one]:1500,[three]:4500},gas:String(follow.gasUsed)}));
}
