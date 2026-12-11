import assert from 'node:assert/strict';
import {testPaidLike} from './test-paid-like.mjs';
import {testPaidPost} from './test-paid-post.mjs';
import {sign} from 'node:crypto';
import {AbiCoder,ContractFactory,getBytes,id,keccak256,parseEther,ZeroAddress} from 'ethers';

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
  const wallet = key => deploy('registration/quantum/CawUsernameCustody.sol','CawUsernameCustody',key,deploymentDomain,registry.target,posts.target,likes.target,recaws.target,follows.target);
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
  function authorize(privateKey,type,wallet,nonce,types,values) {
    const digest = keccak256(abi.encode(['bytes32','uint256','address','address','uint256',...types],
      [id(type),1337,wallet,registry.target,nonce,...values]));
    return sign(null,getBytes(digest),privateKey);
  }
  const registerType = 'CommunityCawRegisterV1(uint256 chainId,address custody,address registry,uint256 nonce,bytes32 nameHash,uint256 fee)';
  const moveType = 'CommunityCawMoveNameV1(uint256 chainId,address custody,address registry,uint256 nonce,uint256 tokenId,uint256 epoch,address recipient)';
  const regSig = authorize(keys.privateKey,registerType,first.target,0,['bytes32','uint256'],[id(name),fee]);
  const invalid = e=>e.data===id('InvalidAuthorization()').slice(0,10);
  await assert.rejects(first.register.staticCall(name+'x',fee,pk,regSig),invalid);
  await assert.rejects(first.register.staticCall(name,fee-1n,pk,regSig),invalid);
  const mint = await (await first.register(name,fee,pk,regSig)).wait();
  const authority = async (block,owner,epoch) => {
    const opts = {blockTag:block};
    assert.equal(await registry.ownerOf(tokenId,opts),owner);
    assert.deepEqual(Array.from(await registry.authority(tokenId,opts)),[owner,epoch]);
  };
  await authority(mint.blockNumber,first.target,1n);
  assert.equal(await token.balanceOf(sink),before+fee);
  assert.equal(await token.balanceOf(first.target),0n);
  assert.equal(await token.allowance(first.target,registry.target),0n);
  const moveSig = (key,wallet,nonce,epoch,to)=>authorize(key,moveType,wallet,nonce,
    ['uint256','uint256','address'],[tokenId,epoch,to]);
  const sig = moveSig(keys.privateKey,first.target,1,1,next.target);
  await assert.rejects(first.transferUsername.staticCall(tokenId,funder.address,pk,sig),invalid);
  const transfer = await (await first.transferUsername(tokenId,next.target,pk,sig)).wait();
  await authority(transfer.blockNumber,next.target,2n);
  assert.equal(await registry.getApproved(tokenId),ZeroAddress);
  await assert.rejects(first.transferUsername.staticCall(tokenId,next.target,pk,sig),invalid);
  const onward = moveSig(otherKey.privateKey,next.target,0,2,first.target);
  await assert.rejects(next.transferUsername.staticCall(tokenId,first.target,pk,onward),invalid);
  await next.transferUsername.staticCall(tokenId,first.target,nextKey,onward);
  await authority('latest',next.target,2n);
  console.log(JSON.stringify({name,registry:registry.target,mint:mint.hash,firstOwner:first.target,
    transfer:transfer.hash,verifiedOwner:next.target,epoch:2,registrationGas:String(mint.gasUsed),transferGas:String(transfer.gasUsed)}));
  const post = await testPaidPost({funder,relayer,token,posts,first,next,name,tokenId,authorize,keys,otherKey,nextKey,pk,invalid});
  async function moveTarget(from,to,key,publicKey) {
    const [owner,epoch]=await registry.authority(tokenId);
    assert.equal(owner,from.target);
    const signature=moveSig(key,from.target,await from.nonce(),epoch,to.target);
    const receipt=await (await from.transferUsername(tokenId,to.target,publicKey,signature)).wait();
    await authority(receipt.blockNumber,to.target,epoch+1n);
    return receipt;
  }
  const moveAway=()=>moveTarget(next,first,otherKey.privateKey,nextKey);
  const moveBack=()=>moveTarget(first,next,keys.privateKey,pk);
  await testPaidLike({funder,relayer,registry,likes,recaws,follows,wallet,token,post,moveAway,moveBack,alternateOwner:first.target,author:next.target,authorize,registerType,invalid});
  return {registry:registry.target,posts:posts.target,likes:likes.target,recaw:recaws.target,follow:follows.target};
}
