import {maxWindowStart} from './test-social-deadline.mjs';
import {checkSocialDeadline,nextDeadline} from './test-social-deadline.mjs';
import assert from 'node:assert/strict';
import {id,parseEther} from 'ethers';

export async function testPaidPost({funder,relayer,token,posts,first,next,name,tokenId,authorize,keys,otherKey,nextKey,pk,invalid}) {
  const provider = funder.provider;
  const stakers = await Promise.all([3,4].map(i=>provider.getSigner(i)));
  const weights = [parseEther('1'),parseEther('3')];
  const shares = [parseEther('1250'),parseEther('3750')];
  for (const [i,staker] of stakers.entries()) {
    await (await token.transfer(staker.address,weights[i])).wait();
    await (await token.connect(staker).approve(posts.target,weights[i])).wait();
    await (await posts.connect(staker).stake(weights[i])).wait();
  }
  const fee = parseEther('5000');
  assert.equal(await posts.FEE(),fee);
  await (await token.transfer(next.target,fee)).wait();
  const body = 'first post from the new owner of quantum01';
  const type = 'CommunityCawPostV4(bytes32 deploymentDomain,uint256 chainId,address custody,address registry,uint256 nonce,address posts,uint256 tokenId,uint256 epoch,bytes32 bodyHash,uint256 fee,uint256 validAfter,uint256 deadline)';
  const deadline = await nextDeadline(provider);
  const signature = (key,epoch=2,options) => authorize(key,type,next.target,0,
    ['address','uint256','uint256','bytes32','uint256','uint256'],[posts.target,tokenId,epoch,id(body),fee,deadline],options);
  const oldSig = signature(keys.privateKey);
  const newSig = signature(otherKey.privateKey);
  await assert.rejects(first.publish.staticCall(name,body,maxWindowStart(deadline),deadline,pk,oldSig),invalid);
  await assert.rejects(next.publish.staticCall(name,body,maxWindowStart(deadline),deadline,nextKey,oldSig),invalid);
  await assert.rejects(next.publish.staticCall(name,body+'!',maxWindowStart(deadline),deadline,nextKey,newSig),invalid);
  await assert.rejects(next.publish.staticCall(name,body,maxWindowStart(deadline),deadline,nextKey,signature(otherKey.privateKey,1)),invalid);

  // Mine the old-key attempt against the new wallet and inspect its own receipt.
  const badTx = await next.publish(name,body,maxWindowStart(deadline),deadline,nextKey,oldSig,{gasLimit:15000000});
  await assert.rejects(badTx.wait(),e=>e.receipt?.status===0);
  const failed = await provider.getTransactionReceipt(badTx.hash);
  assert.equal(failed.logs.length,0);
  assert.equal(await next.nonce(),0n);
  assert.equal(await token.balanceOf(next.target),fee);

  const tx = await checkSocialDeadline({wallet:next,token,spender:posts.target,recipients:stakers.map(s=>s.address),
    method:next.publish,args:[name,body,maxWindowStart(deadline),deadline,nextKey,newSig],deadline,
    signTerms:options=>signature(otherKey.privateKey,2,options),activity:opts=>posts.totalStake(opts)});
  await tx.wait();
  const rc = await provider.getTransactionReceipt(tx.hash);
  assert.equal(rc.status,1);
  assert.equal(rc.from,relayer.address);
  function events(contract,event) {
    return rc.logs.filter(l=>l.address.toLowerCase()===contract.target.toLowerCase() &&
      l.topics[0]===contract.interface.getEvent(event).topicHash).map(l=>Array.from(contract.interface.parseLog(l).args));
  }
  assert.deepEqual(events(posts,'Published'),[[tokenId,next.target,name,body,fee]]);
  assert.deepEqual(events(posts,'PoolSettled'),[[weights[0]+weights[1],2n]]);
  assert.deepEqual(events(posts,'StakerPaid'),stakers.map((s,i)=>[s.address,weights[i],shares[i]]));
  assert.deepEqual(events(token,'Transfer'),[[next.target,posts.target,fee],...stakers.map((s,i)=>[posts.target,s.address,shares[i]])]);
  for (const [address,delta] of [[next.target,-fee],[posts.target,0n],...stakers.map((s,i)=>[s.address,shares[i]])]) {
    const before=await token.balanceOf(address,{blockTag:rc.blockNumber-1});
    const after=await token.balanceOf(address,{blockTag:rc.blockNumber});
    assert.equal(after-before,delta);
  }
  assert.equal(await token.allowance(next.target,posts.target),0n);
  assert.equal(await next.nonce(),1n);
  await assert.rejects(next.publish.staticCall(name,body,maxWindowStart(deadline),deadline,nextKey,newSig),invalid);
  console.log(JSON.stringify({oldKeyRejected:failed.hash,published:rc.hash,author:next.target,
    payouts:stakers.map((s,i)=>({staker:s.address,caw:String(shares[i]/10n**18n)})),gas:String(rc.gasUsed)}));
  return {receipt:rc,stakers:stakers.map(s=>s.address)};
}
