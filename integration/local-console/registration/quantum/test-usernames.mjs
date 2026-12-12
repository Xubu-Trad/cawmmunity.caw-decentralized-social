import {checkRejectedTerms,maxWindowStart} from './test-social-deadline.mjs';
import assert from 'node:assert/strict';
import {testPaidLike} from './test-paid-like.mjs';
import {testPaidPost} from './test-paid-post.mjs';
import {createPublicKey,sign,verify} from 'node:crypto';
import {AbiCoder,ContractFactory,getBytes,hexlify,id,keccak256,parseEther,ZeroAddress} from 'ethers';

export async function testUsernames({contracts,funder,relayer,token,keys,pk,otherKey,deploymentDomain}) {
  async function deploy(path,name,...args) {
    const {abi,evm} = contracts[path][name];
    const contract = await new ContractFactory(abi,evm.bytecode.object,funder).deploy(...args);
    return contract.waitForDeployment();
  }
  const registry = await deploy('registration/CawUsernameRegistration.sol','CawUsernameRegistration',token.target);
  const posts = await deploy('registration/StakedNamePosts.sol','StakedNamePosts',registry.target);
  const likes = await deploy('registration/PaidLikes.sol','PaidLikes',posts.target);
  const recaws = await deploy('registration/PaidReCAWs.sol','PaidReCAWs',likes.target);
  const follows = await deploy('registration/PaidFollows.sol','PaidFollows',posts.target);
  const foreignDomain = id('different disposable deployment');
  assert.notEqual(foreignDomain,hexlify(deploymentDomain));
  async function wallet(key) {
    const instance = await deploy('registration/quantum/CawUsernameCustody.sol','CawUsernameCustody',
      key,deploymentDomain,registry.target,posts.target,likes.target,recaws.target,follows.target);
    assert.equal(await instance.deploymentDomain(),hexlify(deploymentDomain));
    return instance;
  }
  const nextKey = otherKey.publicKey.export({format:'der',type:'spki'}).subarray(-1952);
  const first = (await wallet(pk)).connect(relayer);
  const next = (await wallet(nextKey)).connect(relayer);
  const name = 'quantum01', tokenId = BigInt(id(name));
  const [fee,availableOwner] = await registry.lookup(name);
  assert.equal(availableOwner,ZeroAddress);
  assert.equal(fee,parseEther('1000000'));
  const sink = await registry.SINK(), before = await token.balanceOf(sink);
  await (await token.transfer(first.target,fee)).wait();
  const abi = AbiCoder.defaultAbiCoder();
  function authorize(privateKey,type,wallet,nonce,types,values,{start=maxWindowStart(values.at(-1)),foreign=false}={}) {
    const domain = foreign ? foreignDomain : deploymentDomain;
    const digest = keccak256(abi.encode(['bytes32','bytes32','uint256','address','address','uint256',...types,'uint256'],
      [id(type),domain,1337,wallet,registry.target,nonce,...values.slice(0,-1),start,values.at(-1)]));
    const signature = sign(null,getBytes(digest),privateKey);
    if (foreign) assert.ok(verify(null,getBytes(digest),createPublicKey(privateKey),signature));
    return signature;
  }
  const registerType = 'CommunityCawRegisterV4(bytes32 deploymentDomain,uint256 chainId,address custody,address registry,uint256 nonce,bytes32 nameHash,uint256 fee,uint256 validAfter,uint256 deadline)';
  const moveType = 'CommunityCawMoveNameV4(bytes32 deploymentDomain,uint256 chainId,address custody,address registry,uint256 nonce,uint256 tokenId,uint256 epoch,address recipient,uint256 validAfter,uint256 deadline)';
  const provider = funder.provider;
  const nextDeadline = async () => Number((await provider.send('eth_getBlockByNumber',['latest',false])).timestamp) + 120;
  const invalid = e=>e.data===id('InvalidAuthorization()').slice(0,10);

  async function checkExpiry(method, args, deadline, signTerms, readState) {
    await checkRejectedTerms(provider,method,args,signTerms,readState);
    await method.staticCall(...args);
    await provider.send('evm_setNextBlockTimestamp',[deadline+1]);
    const tx = await method(...args,{gasLimit:15000000});
    await assert.rejects(tx.wait(),e=>e.receipt?.status===0);
    const receipt = await provider.getTransactionReceipt(tx.hash);
    assert.equal((await provider.getBlock(receipt.blockNumber)).timestamp,deadline+1);
    assert.equal(receipt.logs.length,0);
    await assert.rejects(method.staticCall(...args,{blockTag:receipt.blockNumber}),
      e=>e.data===id('AuthorizationExpired()').slice(0,10));
    assert.deepEqual(await readState(receipt.blockNumber),await readState(receipt.blockNumber-1));
    console.log(JSON.stringify({operation:method.name,expiredAt:deadline+1,transaction:tx.hash,status:receipt.status}));
  }
  const regSig = (deadline,options) => authorize(keys.privateKey,registerType,first.target,0,
    ['bytes32','uint256','uint256'],[id(name),fee,deadline],options);
  const shortReg = await nextDeadline();
  await checkExpiry(first.register,[name,fee,maxWindowStart(shortReg),shortReg,pk,regSig(shortReg)],shortReg,options=>regSig(shortReg,options),blockTag=>{
    const opts={blockTag};
    return Promise.all([first.nonce(opts),registry.lookup(name,opts).then(r=>r.toArray()),token.balanceOf(first.target,opts),
      token.balanceOf(sink,opts),token.allowance(first.target,registry.target,opts)]);
  });
  const mintDeadline = await nextDeadline();
  const mintSig = regSig(mintDeadline);
  await assert.rejects(first.register.staticCall(name+'x',fee,maxWindowStart(mintDeadline),mintDeadline,pk,mintSig),invalid);
  await assert.rejects(first.register.staticCall(name,fee-1n,maxWindowStart(mintDeadline),mintDeadline,pk,mintSig),invalid);
  await assert.rejects(first.register.staticCall(name,fee,maxWindowStart(mintDeadline),mintDeadline-1,pk,mintSig),invalid);
  await provider.send('evm_setNextBlockTimestamp',[mintDeadline]);
  const mint = await (await first.register(name,fee,maxWindowStart(mintDeadline),mintDeadline,pk,mintSig,{gasLimit:15000000})).wait();
  assert.equal((await provider.getBlock(mint.blockNumber)).timestamp,mintDeadline);
  const authority = async (block,owner,epoch) => {
    const opts = {blockTag:block};
    assert.equal(await registry.ownerOf(tokenId,opts),owner);
    assert.deepEqual(Array.from(await registry.authority(tokenId,opts)),[owner,epoch]);
  };
  await authority(mint.blockNumber,first.target,1n);
  assert.equal(await first.nonce(),1n);
  assert.equal(await token.balanceOf(sink),before+fee);
  assert.equal(await token.balanceOf(first.target),0n);
  assert.equal(await token.allowance(first.target,registry.target),0n);
  const moveSig = (key,wallet,nonce,epoch,to,deadline,options)=>authorize(key,moveType,wallet,nonce,
    ['uint256','uint256','address','uint256'],[tokenId,epoch,to,deadline],options);
  const shortMove = await nextDeadline();
  const earlySig = moveSig(keys.privateKey,first.target,1,1,next.target,shortMove);
  await checkExpiry(first.transferUsername,[tokenId,next.target,maxWindowStart(shortMove),shortMove,pk,earlySig],shortMove,
    options=>moveSig(keys.privateKey,first.target,1,1,next.target,shortMove,options),blockTag=>{
    const opts={blockTag};
    return Promise.all([first.nonce(opts),registry.authority(tokenId,opts).then(r=>r.toArray()),registry.getApproved(tokenId,opts),
      registry.balanceOf(first.target,opts),registry.balanceOf(next.target,opts),token.balanceOf(first.target,opts),token.balanceOf(next.target,opts)]);
  });
  const moveDeadline = await nextDeadline();
  const sig = moveSig(keys.privateKey,first.target,1,1,next.target,moveDeadline);
  await assert.rejects(first.transferUsername.staticCall(tokenId,funder.address,maxWindowStart(moveDeadline),moveDeadline,pk,sig),invalid);
  await assert.rejects(first.transferUsername.staticCall(tokenId,next.target,maxWindowStart(moveDeadline),moveDeadline-1,pk,sig),invalid);
  await provider.send('evm_setNextBlockTimestamp',[moveDeadline]);
  const transfer = await (await first.transferUsername(tokenId,next.target,maxWindowStart(moveDeadline),moveDeadline,pk,sig,{gasLimit:15000000})).wait();
  assert.equal((await provider.getBlock(transfer.blockNumber)).timestamp,moveDeadline);
  await authority(transfer.blockNumber,next.target,2n);
  assert.equal(await first.nonce(),2n);
  assert.equal(await registry.getApproved(tokenId),ZeroAddress);
  await assert.rejects(first.transferUsername.staticCall(tokenId,next.target,maxWindowStart(moveDeadline),moveDeadline,pk,sig),invalid);
  const onwardDeadline = await nextDeadline();
  const onward = moveSig(otherKey.privateKey,next.target,0,2,first.target,onwardDeadline);
  await assert.rejects(next.transferUsername.staticCall(tokenId,first.target,maxWindowStart(onwardDeadline),onwardDeadline,pk,onward),invalid);
  await next.transferUsername.staticCall(tokenId,first.target,maxWindowStart(onwardDeadline),onwardDeadline,nextKey,onward);
  await authority('latest',next.target,2n);
  console.log(JSON.stringify({name,registry:registry.target,mint:mint.hash,firstOwner:first.target,
    transfer:transfer.hash,verifiedOwner:next.target,epoch:2,registrationGas:String(mint.gasUsed),transferGas:String(transfer.gasUsed)}));
  const post = await testPaidPost({funder,relayer,token,posts,first,next,name,tokenId,authorize,keys,otherKey,nextKey,pk,invalid});
  async function moveTarget(from,to,key,publicKey) {
    const [owner,epoch]=await registry.authority(tokenId);
    assert.equal(owner,from.target);
    const deadline = await nextDeadline();
    const signature=moveSig(key,from.target,await from.nonce(),epoch,to.target,deadline);
    const receipt=await (await from.transferUsername(tokenId,to.target,maxWindowStart(deadline),deadline,publicKey,signature)).wait();
    await authority(receipt.blockNumber,to.target,epoch+1n);
    return receipt;
  }
  const moveAway=()=>moveTarget(next,first,otherKey.privateKey,nextKey);
  const moveBack=()=>moveTarget(first,next,keys.privateKey,pk);
  await testPaidLike({funder,relayer,registry,likes,recaws,follows,wallet,token,post,moveAway,moveBack,alternateOwner:first.target,author:next.target,authorize,registerType,invalid});
  return {registry:registry.target,posts:posts.target,likes:likes.target,recaw:recaws.target,follow:follows.target};
}
