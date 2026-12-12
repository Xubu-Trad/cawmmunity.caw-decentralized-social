// The same six requests on two separately deployed local stacks. No network input.
import assert from 'node:assert/strict';
import {sign,verify} from 'node:crypto';
import {AbiCoder,ContractFactory,getBytes,hexlify,id,keccak256,parseEther,ZeroAddress} from 'ethers';
import {singlePostProof} from '../single-post-proof.mjs';

const unit = n => parseEther(String(n));
const actor='paircaw01', author='paircaw02', body='A separate deployment, the same terms.';
const actorId=BigInt(id(actor)), authorId=BigInt(id(author));
const budget=unit(1000000+5000+2000+4000+30000);
export const pairBudget=budget+unit(1000000+5000+1);
const mined = async promise => {
  const receipt=await (await promise).wait();
  assert.equal(receipt.status,1);
  return receipt;
};

async function setup(contracts,fixture,pk) {
  const {provider,funder,relayer,receiver,token,deploymentDomain}=fixture;
  const domain=hexlify(deploymentDomain);
  async function deploy(name,...args) {
    const file=(name==='CawUsernameCustody'?'quantum/':'')+name;
    const {abi,evm}=contracts['registration/'+file+'.sol'][name];
    return (await new ContractFactory(abi,evm.bytecode.object,funder).deploy(...args)).waitForDeployment();
  }
  const registry=await deploy('CawUsernameRegistration',token.target);
  const posts=await deploy('StakedNamePosts',registry.target);
  const likes=await deploy('PaidLikes',posts.target);
  const recaws=await deploy('PaidReCAWs',likes.target);
  const follows=await deploy('PaidFollows',posts.target);
  const spenders=[registry,posts,likes,recaws,follows].map(c=>c.target);
  const wallet=(await deploy('CawUsernameCustody',pk,domain,...spenders)).connect(relayer);
  assert.equal(await wallet.deploymentDomain(),domain);
  assert.equal(await wallet.keyHash(),keccak256(pk));
  assert.equal((await provider.getNetwork()).chainId,1337n);

  const staker=await provider.getSigner(6);
  await mined(token.transfer(wallet.target,budget));
  await mined(token.transfer(staker.address,unit(1)));
  await mined(token.connect(staker).approve(posts.target,unit(1)));
  await mined(posts.connect(staker).stake(unit(1)));
  assert.equal(await registry.quote(author),unit(1000000));
  await mined(token.approve(registry.target,unit(1000000)));
  await mined(registry.register(author));
  await mined(token.approve(posts.target,unit(5000)));
  // Fixed outer transaction terms produce the same ordinary post hash on both nodes.
  // Each node must independently prove its own receipt against its own block header.
  const post=await mined(posts.publish(author,'A post for both local readers.',
    {type:0,gasPrice:5000000000n,gasLimit:1000000}));
  const rpc=provider.send.bind(provider);
  const proof=await singlePostProof(rpc,{hash:post.hash,block:post.blockNumber,blockHash:post.blockHash},
    await rpc('eth_blockNumber',[]));
  await mined(likes.remember(proof));
  assert.equal(await likes.authorOf(post.hash),funder.address);
  const sink=await registry.SINK();
  const addresses=[wallet.target,receiver.address,funder.address,staker.address,sink,...spenders];
  async function state(blockTag) {
    const opts={blockTag};
    const [,owner]=await registry.lookup(actor,opts);
    const [nonce,balances,allowances,liked,reposted,following,epoch,approval,target]=await Promise.all([
      wallet.nonce(opts),Promise.all(addresses.map(a=>token.balanceOf(a,opts))),
      Promise.all(spenders.map(a=>token.allowance(wallet.target,a,opts))),
      likes.liked(post.hash,id(actor),opts),recaws.reposted(post.hash,id(actor),opts),
      follows.following(id(actor),id(author),opts),
      owner===ZeroAddress?0n:registry.authority(actorId,opts).then(r=>r[1]),
      owner===ZeroAddress?ZeroAddress:registry.getApproved(actorId,opts),
      registry.authority(authorId,opts).then(r=>r.toArray())
    ]);
    return {nonce,balances,allowances,liked,reposted,following,owner,epoch,approval,target};
  }
  return {wallet,provider,registry,posts,likes,recaws,follows,domain,state,
    terms:{addresses,post:post.hash,spenders,staker:staker.address,recipient:receiver.address,author:funder.address}};
}

function actions(node) {
  const {posts,likes,recaws,follows,terms:{staker,recipient,author:owner,post}}=node;
  // remember() already verified this exact hash in both registries.
  const reaction=[actor,post,[staker],[0,'0x','0x','0x']];
  const claim='uint256 tokenId,uint256 epoch';
  return [
    ['register','Register','bytes32 nameHash,uint256 fee',[id(actor),unit(1000000)],
      [actor,unit(1000000)],1000000,'Transfer'],
    ['publish','Post',`address posts,${claim},bytes32 bodyHash,uint256 fee`,
      [posts.target,actorId,1,id(body),unit(5000)],[actor,body],5000,'Published'],
    ['like','Like',`address likes,${claim},bytes32 post,uint256 fee`,
      [likes.target,actorId,1,post,unit(2000)],reaction,2000,'Liked'],
    ['recaw','ReCAW',`address recaws,${claim},bytes32 post,uint256 fee`,
      [recaws.target,actorId,1,post,unit(4000)],reaction,4000,'ReCAWed'],
    ['follow','Follow',`address follows,${claim},uint256 targetId,address reviewedOwner,uint256 targetEpoch,uint256 fee`,
      [follows.target,actorId,1,authorId,owner,1,unit(30000)],[actor,author,owner,[staker]],30000,'Followed'],
    ['transferUsername','MoveName',`${claim},address recipient`,[actorId,1,recipient],[actorId,recipient],0,'Transfer']
  ];
}

export async function testPairedDeployments(contracts,first,second,keys,pk) {
  assert.notEqual(first.provider._getConnection().url,second.provider._getConnection().url);
  const nodes=await Promise.all([first,second].map(f=>setup(contracts,f,pk)));
  const [a,b]=nodes;
  assert.notEqual(a.domain,b.domain);
  assert.deepEqual(a.terms,b.terms);
  console.log(JSON.stringify({domainCheck:'two local deployments',chainId:1337,domains:nodes.map(n=>n.domain),
    custody:a.wallet.target,registry:a.registry.target,post:a.terms.post,keyHash:keccak256(pk)}));
  const heights=await Promise.all(nodes.map(n=>n.provider.getBlock('latest')));
  const start=Math.max(...heights.map(h=>h.timestamp))+60;
  const end=start+3600;
  const coder=AbiCoder.defaultAbiCoder();
  for (const [index,[method,label,fields,values,args,cost,event]] of actions(a).entries()) {
    const nonce=BigInt(index);
    const schema='bytes32 deploymentDomain,uint256 chainId,address custody,address registry,uint256 nonce,'+
      fields+',uint256 validAfter,uint256 deadline';
    const type=id('CommunityCaw'+label+'V4('+schema+')');
    const types=['bytes32',...schema.split(',').map(field=>field.split(' ')[0])];
    const calls=nodes.map(n=>{
      const digest=keccak256(coder.encode(types,[type,n.domain,1337,n.wallet.target,n.registry.target,nonce,...values,start,end]));
      const signature=sign(null,getBytes(digest),keys.privateKey);
      assert.ok(verify(null,getBytes(digest),keys.publicKey,signature));
      const params=[...args,start,end,pk,signature];
      return {digest,params,data:n.wallet.interface.encodeFunctionData(method,params)};
    });
    assert.notEqual(calls[0].digest,calls[1].digest);
    const initial=await Promise.all(nodes.map(n=>n.state('latest')));
    assert.deepEqual(initial[0],initial[1]);
    assert.equal(initial[0].nonce,nonce);
    const time=start+index*2;
    const results=await Promise.all(nodes.map(async (n,i)=>{
      const local=calls[i], other=calls[1-i], submit=n.wallet[method];
      await n.provider.send('evm_setNextBlockTimestamp',[time]);
      const failed=await submit(...other.params,{gasLimit:15000000});
      assert.equal(failed.data,other.data);
      await assert.rejects(failed.wait(),e=>e.receipt?.status===0);
      const rc=await n.provider.getTransactionReceipt(failed.hash);
      assert.equal(rc.status,0);
      assert.equal(rc.logs.length,0);
      assert.equal((await n.provider.getBlock(rc.blockHash)).timestamp,time);
      assert.deepEqual(await n.state(rc.blockNumber-1),initial[i]);
      assert.deepEqual(await n.state(rc.blockNumber),initial[i]);
      await assert.rejects(submit.staticCall(...other.params,{blockTag:rc.blockNumber}),
        e=>e.data===id('InvalidAuthorization()').slice(0,10));
      await submit.staticCall(...local.params,{blockTag:rc.blockNumber});
      await n.provider.send('evm_setNextBlockTimestamp',[time+1]);
      const tx=await submit(...local.params,{gasLimit:15000000});
      assert.equal(tx.data,local.data);
      const ok=await mined(tx);
      const emitter=({register:n.registry,transferUsername:n.registry,publish:n.posts,
        like:n.likes,recaw:n.recaws,follow:n.follows})[method];
      assert.ok(ok.logs.some(l=>l.address===emitter.target && l.topics[0]===emitter.interface.getEvent(event).topicHash));
      const after=await n.state(ok.blockNumber);
      assert.equal(after.nonce,nonce+1n);
      assert.equal(initial[i].balances[0]-after.balances[0],unit(cost));
      assert.ok(after.allowances.every(v=>v===0n));
      const moved=method==='transferUsername';
      assert.equal(after.owner,moved?n.terms.recipient:n.wallet.target);
      assert.equal(after.epoch,moved?2n:1n);
      assert.equal(after.liked,index>=2);
      assert.equal(after.reposted,index>=3);
      assert.equal(after.following,index>=4);
      return {after,evidence:{accepted:ok.hash,rejected:rc.hash,
        acceptedData:keccak256(tx.data),rejectedData:keccak256(failed.data)}};
    }));
    assert.deepEqual(results[0].after,results[1].after);
    const [left,right]=results.map(r=>r.evidence);
    assert.equal(left.acceptedData,right.rejectedData);
    assert.equal(right.acceptedData,left.rejectedData);
    console.log(JSON.stringify({pairedAction:method,nonce:index,feeCAW:cost,left,right,
      rejectedStatus:0,rejectedLogs:0,rejectedStateChanged:false,acceptedStatus:1}));
  }
  console.log('PASS six V4 actions on two local EVMs, 12 matching approvals and 12 foreign rejections');
}
