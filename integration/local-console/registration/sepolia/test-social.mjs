// Full social rehearsal against an ephemeral local node. No external RPC or key input.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createInterface} from 'node:readline';
import {generateKeyPairSync, randomBytes, sign, verify} from 'node:crypto';
import {AbiCoder, ContractFactory, JsonRpcProvider, ZeroAddress, getBytes, hexlify,
  id, keccak256, parseEther} from 'ethers';
import {compileSocial} from './social-build.mjs';
import {multiPostProof} from '../multi-post-proof.mjs';
import {testTokenRuntimeHash} from './test-token.mjs';

assert.equal(process.argv.length,3,'Pass the pinned mldsa-solidity directory only.');
const {artifacts, hashes, compiler} = compileSocial(process.argv[2]);
const chainId = 11155111;
const unit = n => parseEther(String(n));
const report = {scope:'Isolated Anvil', publicSepolia:'NOT RUN', chainId, compiler,
  inputSha256:hashes, contracts:{}, transactions:{}, payments:{}};
const node = spawn('anvil',['--host','127.0.0.1','--port','0','--chain-id',String(chainId),
  '--hardfork','cancun','--accounts','40','--mnemonic-random','12','--order','fifo'],
  {env:{PATH:process.env.PATH},stdio:['ignore','pipe','inherit']});
const stopped = once(node,'close');
let provider;
try {
  for await (const line of createInterface({input:node.stdout})) {
    const endpoint = /^Listening on (127\.0\.0\.1:\d+)$/.exec(line);
    if (endpoint) {
      provider = new JsonRpcProvider('http://'+endpoint[1],undefined,{polling:true,cacheTimeout:-1});
      break;
    }
  }
  assert.ok(provider);
  node.stdout.resume();
  provider.pollingInterval = 35;
  const rpc = provider.send.bind(provider);
  assert.equal((await provider.getNetwork()).chainId,BigInt(chainId));
  const [funder, relay, writer, next, s1, s2, ...rest] = await provider.listAccounts();
  async function mine(label,pending) {
    const tx = await pending;
    const rc = await tx.wait();
    assert.equal(rc.status,1,label);
    const block = await provider.getBlock(rc.blockNumber);
    assert.equal(block.hash,rc.blockHash);
    assert.equal(block.transactions[rc.index],tx.hash);
    assert.ok(!Object.hasOwn(report.transactions,label));
    report.transactions[label] = {hash:tx.hash,block:rc.blockNumber,blockHash:rc.blockHash,
      index:rc.index,gasUsed:String(rc.gasUsed),nativeWei:String(rc.fee)};
    return rc;
  }
  function factory(name) {
    const {abi,evm}=artifacts[name];
    return new ContractFactory(abi,evm.bytecode.object,funder);
  }
  async function deploy(name,...args) {
    const c=await factory(name).deploy(...args);
    const rc=await mine(name,c.deploymentTransaction());
    assert.equal(rc.contractAddress,c.target);
    const code=await provider.getCode(c.target,rc.blockNumber);
    assert.notEqual(code,'0x');
    const layout=artifacts[name].evm.deployedBytecode;
    const bytes=getBytes(code);
    for (const group of Object.values(layout.immutableReferences)) {
      for (const {start,length} of group) bytes.fill(0,start,start+length);
    }
    assert.equal(keccak256(bytes),keccak256('0x'+layout.object),name);
    report.contracts[name]={address:c.target, runtimeKeccak256:keccak256(code),
      creationKeccak256:keccak256('0x'+artifacts[name].evm.bytecode.object),
      argumentsKeccak256:keccak256(c.interface.encodeDeploy(args))};
    return c;
  }
  const token=await deploy('TestCaw');
  assert.equal(report.contracts.TestCaw.runtimeKeccak256,testTokenRuntimeHash);
  const registry=await deploy('CawUsernameRegistration',token.target);
  const posts=await deploy('StakedNamePosts',registry.target);
  const likes=await deploy('PaidLikes',posts.target);
  const recaws=await deploy('PaidReCAWs',likes.target);
  const follows=await deploy('PaidFollows',posts.target);
  const vault=await deploy('CawAccountCustodyProbe',registry.target,report.contracts.CawUsernameRegistration.runtimeKeccak256);
  const keys=generateKeyPairSync('ml-dsa-65');
  const pk=keys.publicKey.export({format:'der',type:'spki'}).subarray(-1952);
  const domain=hexlify(randomBytes(32)), transferDomain=hexlify(randomBytes(32));
  assert.notEqual(domain,transferDomain);
  const custody=await deploy('CawPostQuantumCustody',pk,transferDomain,token.target);
  const spenders=[registry,posts,likes,recaws,follows].map(c=>c.target);
  const wallet=(await deploy('CawUsernameCustody',pk,domain,...spenders)).connect(relay);
  report.domains={custody:transferDomain,username:domain};
  for (const [c,d] of [[wallet,domain],[custody,transferDomain]]) {
    assert.equal(await c.deploymentDomain(),d);
    assert.equal(await c.keyHash(),keccak256(pk));
    assert.equal(await c.CAW(),token.target);
    assert.equal(await c.MAX_AUTHORIZATION_LIFETIME(),86400n);
  }
  assert.equal(await registry.paymentToken(),token.target);
  assert.equal(await registry.CAW_RUNTIME(),testTokenRuntimeHash);
  assert.equal(await vault.TOKEN(),token.target);
  assert.equal(await vault.registry(),registry.target);
  for (const [method,value] of Object.entries({registry,posts,likes,recaws,follows}))
    assert.equal(await wallet[method](),value.target);
  const rejection = {code:'CALL_EXCEPTION'};
  await assert.rejects(factory('CawUsernameRegistration').deploy(posts.target),rejection);
  await assert.rejects(factory('CawPostQuantumCustody').deploy(pk,domain,posts.target),rejection);
  const sink=await registry.SINK();
  assert.equal(sink,'0xdEAD000000000000000042069420694206942069');
  const name='nightjar', author='inkfeath', account=BigInt(id(name)), authorId=BigInt(id(author));
  const budget=unit(1041000);
  const pool=[s1.address,s2.address].sort((a,b)=>BigInt(a)<BigInt(b)?-1:1);
  const body='The bell rings at dusk.';
  for(const signer of [funder,writer,s1,s2]) await mine('claim-'+signer.address,token.connect(signer).claim());
  const supply=await token.totalSupply();
  const balance=a=>token.balanceOf(a);
  const checked=[wallet.target,writer.address,s1.address,s2.address,sink,next.address,
    funder.address,relay.address,custody.target,vault.target,...spenders];
  const balances=()=>Promise.all(checked.map(balance));
  async function payment(label,submit,expected) {
    const before=await balances();
    const rc=await mine(label,submit());
    const after=await balances();
    const deltas=Object.fromEntries(checked.map((a,i)=>[a,after[i]-before[i]]).filter(([,d])=>d!==0n));
    assert.deepEqual(deltas,expected,label);
    assert.equal(Object.values(deltas).reduce((a,b)=>a+b,0n),0n);
    report.payments[label]=Object.fromEntries(Object.entries(deltas).map(([a,d])=>[a,String(d)]));
    return rc;
  }
  async function permit(signer,spender,amount,label) {
    await mine('approve-'+label,token.connect(signer).approve(spender,amount));
    assert.equal(await token.allowance(signer.address,spender),amount);
  }
  const start=(await provider.getBlock('latest')).timestamp, end=start+3600;
  const signature=digest=>{
    const sig=sign(null,getBytes(digest),keys.privateKey);
    assert.ok(verify(null,getBytes(digest),keys.publicKey,sig));
    return sig;
  };
  await mine('fund',token.transfer(custody.target,budget));
  const transfer=await custody.transferDigest(wallet.target,budget,start,end);
  await payment('transfer',()=>custody.connect(relay).transfer(wallet.target,budget,start,end,pk,
    signature(transfer),{gasLimit:15000000}),{[custody.target]:-budget,[wallet.target]:budget});
  assert.equal(await custody.nonce(),1n);

  const coder=AbiCoder.defaultAbiCoder();
  const claim='uint256 tokenId,uint256 epoch';
  async function signed(method,label,fields,values,args,expected) {
    const nonce=await wallet.nonce();
    const schema='bytes32 deploymentDomain,uint256 chainId,address custody,address registry,uint256 nonce,'+
      fields+',uint256 validAfter,uint256 deadline';
    const type=id('CommunityCaw'+label+'V4('+schema+')');
    const types=['bytes32',...schema.split(',').map(f=>f.split(' ')[0])];
    const digest=keccak256(coder.encode(types,[type,domain,chainId,wallet.target,registry.target,nonce,...values,start,end]));
    const params=[...args,start,end,pk,signature(digest)];
    const rc=await payment(method,()=>wallet[method](...params,{gasLimit:15000000}),expected);
    assert.equal(await wallet.nonce(),nonce+1n);
    assert.deepEqual(await Promise.all(spenders.map(a=>token.allowance(wallet.target,a))),spenders.map(()=>0n));
    assert.equal(rc.from,relay.address);
    return rc;
  }
  const fee=unit(1000000);
  await signed('register','Register','bytes32 nameHash,uint256 fee',[id(name),fee],[name,fee],
    {[wallet.target]:-fee,[sink]:fee});
  await permit(writer,registry.target,fee,'writer');
  await payment('author-register',()=>registry.connect(writer).register(author),
    {[writer.address]:-fee,[sink]:fee});
  assert.equal(await token.allowance(writer.address,registry.target),0n);
  assert.deepEqual((await registry.authority(account)).toArray(),[wallet.target,1n]);
  assert.deepEqual((await registry.authority(authorId)).toArray(),[writer.address,1n]);
  for(const [i,actor] of [s1,s2].entries()) {
    const amount=unit(i+1);
    await permit(actor,posts.target,amount,'stake-'+i);
    await payment('stake-'+i,()=>posts.connect(actor).stake(amount),
      {[actor.address]:-amount,[posts.target]:amount});
    assert.equal(await token.allowance(actor.address,posts.target),0n);
  }
  const share=n=>({[s1.address]:unit(n)/3n,[s2.address]:unit(n)-unit(n)/3n});
  // Cumulative rounding assigns the last unit to the last member in distribution order.
  const sortedShare=n=>pool[0]===s1.address?share(n):
    {[s2.address]:unit(n)*2n/3n,[s1.address]:unit(n)-unit(n)*2n/3n};
  await permit(writer,posts.target,unit(5000),'publication');
  const before=await balances();
  let bundle;
  await rpc('evm_setAutomine',[false]);
  try {
    // Both neighbors are ordinarily signed transactions. No block contents are injected.
    bundle=[
      await funder.sendTransaction({to:next.address,value:1n,type:0,gasPrice:3000000000n}),
      await posts.connect(writer).publish(author,body,{gasLimit:500000,type:2}),
      await relay.sendTransaction({to:next.address,value:1n,type:2})
    ];
    await rpc('evm_mine',[]);
  } finally { await rpc('evm_setAutomine',[true]); }
  const [,post]=await Promise.all(bundle.map((tx,i)=>mine('mixed-'+i,tx)));
  assert.equal(post.index,1);
  const block=await provider.getBlock(post.blockHash);
  assert.deepEqual(block.transactions,bundle.map(tx=>tx.hash));
  const postDeltas={[writer.address]:-unit(5000),...share(5000)};
  const after=await balances();
  assert.deepEqual(after.map((v,i)=>v-before[i]),checked.map(a=>postDeltas[a]??0n));
  assert.equal(await token.allowance(writer.address,posts.target),0n);
  const published=posts.interface.parseLog(post.logs.at(-1));
  assert.equal(published.name,'Published');
  assert.deepEqual(published.args.toArray(),[authorId,writer.address,author,body,unit(5000)]);
  const proof=await multiPostProof(rpc,{hash:post.hash,blockHash:post.blockHash},block.number);
  assert.equal(proof.index,post.index);
  const bad=await likes.rememberMulti({...proof,index:2},{gasLimit:1200000});
  await assert.rejects(bad.wait(),e=>e.receipt?.status===0&&e.receipt.logs.length===0);
  assert.equal(await likes.authorOf(post.hash),ZeroAddress);
  assert.deepEqual(await balances(),after);
  report.post={hash:post.hash,blockHash:post.blockHash,index:post.index,transactions:block.transactions,
    txNodes:proof.txProof.length,receiptNodes:proof.receiptProof.length,wrongIndexReverted:bad.hash};
  await payment('recognize',()=>likes.rememberMulti(proof),{});
  assert.equal(await likes.authorOf(post.hash),writer.address);
  const text='A reply from the other side of the bell.';
  const own=await signed('publish','Post','address posts,'+claim+',bytes32 bodyHash,uint256 fee',
    [posts.target,account,1,id(text),unit(5000)],[name,text],{[wallet.target]:-unit(5000),...share(5000)});
  assert.equal(posts.interface.parseLog(own.logs.at(-1)).args.body,text);
  const reaction=[name,post.hash,pool,[0,'0x','0x','0x']];
  for(const [method,action,c,amount,toWriter] of [['like','Like',likes,2000,1600],['recaw','ReCAW',recaws,4000,2000]]) {
    await signed(method,action,'address '+(method==='like'?'likes':'recaws')+','+claim+',bytes32 post,uint256 fee',
      [c.target,account,1,post.hash,unit(amount)],reaction,
      {[wallet.target]:-unit(amount),[writer.address]:unit(toWriter),...sortedShare(amount-toWriter)});
  }
  await signed('follow','Follow','address follows,'+claim+',uint256 targetId,address reviewedOwner,uint256 targetEpoch,uint256 fee',
    [follows.target,account,1,authorId,writer.address,1,unit(30000)],[name,author,writer.address,pool],
    {[wallet.target]:-unit(30000),[writer.address]:unit(24000),...sortedShare(6000)});
  assert.equal(await wallet.nonce(),5n);
  assert.equal(await balance(wallet.target),0n);
  await signed('transferUsername','MoveName',claim+',address recipient',[account,1,next.address],[account,next.address],{});
  assert.equal(await wallet.nonce(),6n);
  assert.deepEqual((await registry.authority(account)).toArray(),[next.address,2n]);
  assert.ok(await likes.liked(post.hash,id(name)));
  assert.ok(await recaws.reposted(post.hash,id(name)));
  assert.ok(await follows.following(id(name),id(author)));
  await assert.rejects(posts.connect(relay).publish.staticCall(name,text),rejection);

  // The original author deposits credit, then passes the username to a new owner.
  const credit=unit(1700);
  await permit(writer,vault.target,credit,'deposit');
  await payment('deposit',()=>vault.connect(writer).deposit(authorId,1n,credit),
    {[writer.address]:-credit,[vault.target]:credit});
  assert.equal(await token.allowance(writer.address,vault.target),0n);
  await mine('move-credit-name',registry.connect(writer).transferFrom(writer.address,next.address,authorId));
  assert.equal(await vault.credits(authorId),credit);
  await assert.rejects(vault.connect(writer).withdraw.staticCall(authorId,2n,credit),
    e=>e.revert?.name==='NotAccountOwner');
  await assert.rejects(vault.connect(next).withdraw.staticCall(authorId,1n,credit),
    e=>e.revert?.name==='StaleEpoch');
  assert.equal(await vault.totalCredits(),credit);
  await payment('withdraw',()=>vault.connect(next).withdraw(authorId,2n,credit),
    {[next.address]:credit,[vault.target]:-credit});
  assert.equal(await vault.totalCredits(),0n);
  assert.equal(await balance(vault.target),0n);
  assert.equal(await balance(sink),fee*2n);
  assert.equal(await token.totalSupply(),supply);

  // Fill and exercise the entire bounded pool, then free and reuse one slot.
  const spare=rest[30], amount=unit(1);
  for(const [index,user] of rest.slice(0,31).entries()) {
    const role='member-'+index;
    await mine('fund-'+role,token.transfer(user.address,amount));
    await permit(user,posts.target,amount,role);
    if(user===spare) break;
    await mine('stake-'+role,posts.connect(user).stake(amount));
  }
  assert.equal(await posts.totalStake(),unit(33));
  await assert.rejects(posts.connect(spare).stake.staticCall(amount),e=>e.reason==='POOL_FULL');
  assert.equal(await token.allowance(spare.address,posts.target),amount);
  await mine('fund-owner',token.transfer(next.address,unit(5000)));
  await permit(next,posts.target,unit(5000),'new-owner');
  const paid=await mine('new-owner-post',posts.connect(next).publish(name,'The name continues.'));
  const rewards=paid.logs.filter(l=>l.address===posts.target).map(l=>posts.interface.parseLog(l))
    .filter(e=>e.name==='StakerPaid').map(e=>e.args);
  assert.equal(new Set(rewards.map(r=>r.staker)).size,32);
  assert.equal(rewards.reduce((sum,r)=>sum+r.amount,0n),unit(5000));
  assert.equal(await token.allowance(next.address,posts.target),0n);
  await mine('unstake',posts.connect(s1).unstake());
  await mine('reuse',posts.connect(spare).stake(amount));
  assert.equal(await posts.totalStake(),unit(33));
  assert.equal(await balance(posts.target),unit(33));
  assert.equal(await token.totalSupply(),supply);
  report.assertions={successfulSignedActions:6,approvalRemainder:'0',paidActionsTCAW:41000,
    reactionStateRetained:true,oldOwnerDenied:true,staleEpochDenied:true,withdrawnRaw:String(credit),
    poolPaid:32,member33Denied:true,slotReused:true,registrySink:sink,supplyRaw:String(supply)};
  console.log(JSON.stringify(report,null,2));
} finally {
  provider?.destroy();
  node.kill('SIGINT');
  await stopped;
}
