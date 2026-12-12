import {maxWindowStart} from './test-social-deadline.mjs';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {createHash,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {createInterface} from 'node:readline';
import {resolve} from 'node:path';
import {AbiCoder,Contract,ContractFactory,JsonRpcProvider,getBytes,id,keccak256,parseEther,toBeHex,zeroPadValue} from 'ethers';
import solc from 'solc';
import {testUsernames} from './test-usernames.mjs';
import {testPairedDeployments, pairBudget} from './test-paired-deployments.mjs';

const read = path => readFileSync(new URL(path,import.meta.url),'utf8');
const capture = JSON.parse(read('../../../../reference/fixtures/caw-token-publicnode.json'));
const runtime = capture.calls.find(c=>c.request.method==='eth_getCode').response.result;
assert.equal(keccak256(runtime),'0x6ee560d3e6b1f881a8711e0be0b30a0e8e0cf8b915ce8f75ea05002126c94256');
const source = 'quantum/CawPostQuantumCustody.sol';
const sources = {};
for (const file of [source,'quantum/CawUsernameCustody.sol','CawUsernameRegistration.sol','UsernameRegistration.sol','StakedNamePosts.sol','PaidLikes.sol','PaidReCAWs.sol','PaidFollows.sol']) {
  sources['registration/'+file] = {content:read('../'+file)};
}
sources['UsernameTerms.sol'] = {content:read('../../UsernameTerms.sol')};
const input = {language:'Solidity',sources,settings:{
  viaIR:true,optimizer:{enabled:true,runs:200},evmVersion:'cancun',
  outputSelection:{'*':{'*':['abi','evm.bytecode.object']}}
}};
const checkout = resolve(process.argv[2]);
const pinned = {
  'mldsa-solidity/src/MLDSA.sol':'7aa95db2f05088da253aea7e255e673129cb0a675542032135fc81edfd0fdc31',
  'mldsa-solidity/src/IMLDSAVerifier.sol':'3287a2be876246ddb69fea3eb4e6be1464d59cfa345c948daa23393c7eda251c'
};
const output = JSON.parse(solc.compile(JSON.stringify(input),{import(path){
  if (Object.hasOwn(pinned,path)) {
    const bytes=readFileSync(resolve(checkout,path.slice('mldsa-solidity/'.length)));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),pinned[path],path);
    return {contents:bytes.toString('utf8')};
  }
  return {contents:read('../node_modules/'+path)};
}}));
assert.deepEqual((output.errors??[]).filter(x=>x.severity==='error'),[]);
const artifact=output.contracts['registration/'+source].CawPostQuantumCustody;
const keys=generateKeyPairSync('ml-dsa-65');
const spki=keys.publicKey.export({format:'der',type:'spki'});
const prefix=Buffer.from('308207b2300b0609608648016503040312038207a100','hex');
assert.deepEqual(spki.subarray(0,-1952),prefix);
const pk=spki.subarray(-1952);
const abi=AbiCoder.defaultAbiCoder(), amount=parseEther('1000');
async function startFixture(deploymentDomain) {
  const node=spawn('anvil',['--host','127.0.0.1','--port','0','--chain-id','1337','--hardfork','cancun'],{stdio:['ignore','pipe','inherit']});
  const stopped=once(node,'exit');
  let provider;
  try {
    for await(const line of createInterface({input:node.stdout})) {
      const endpoint=/Listening on (127\.0\.0\.1:\d+)/.exec(line);
      if(endpoint){provider=new JsonRpcProvider('http://'+endpoint[1],undefined,{polling:true,cacheTimeout:-1});break;}
    }
    assert.ok(provider);
    node.stdout.resume(); // Drain RPC logs after the startup reader releases the stream.
    provider.pollingInterval=50;
    const funder=await provider.getSigner(0), relayer=await provider.getSigner(1), receiver=await provider.getSigner(2);
    const word=v=>zeroPadValue(toBeHex(v),32);
    await provider.send('anvil_setCode',[capture.token,runtime]);
    const slot=keccak256(abi.encode(['address','uint256'],[funder.address,0]));
    const supply=amount+parseEther('2041004')+pairBudget;
    await provider.send('anvil_setStorageAt',[capture.token,slot,word(supply)]);
    await provider.send('anvil_setStorageAt',[capture.token,word(2),word(supply)]);
    const token=new Contract(capture.token,['event Transfer(address indexed from,address indexed to,uint256 value)','function approve(address,uint256) returns(bool)','function allowance(address,address) view returns(uint256)','function transfer(address,uint256) returns(bool)','function balanceOf(address) view returns(uint256)'],funder);
    const custody=await new ContractFactory(artifact.abi,artifact.evm.bytecode.object,funder).deploy(pk,deploymentDomain);
    await custody.waitForDeployment();
    await (await token.transfer(custody.target,amount)).wait();
    return {provider,funder,relayer,receiver,token,custody,deploymentDomain,close};
  } catch (error) {
    await close();
    throw error;
  }
  async function close() {
    provider?.destroy();
    node.kill('SIGINT');
    await stopped;
  }
}
const deploymentDomain=randomBytes(32);
const intended=await startFixture(deploymentDomain);
let second;
try {
  const {provider,funder,relayer,receiver,token,custody}=intended;
  const initial=await token.balanceOf(receiver.address);
  assert.equal(initial,0n);
  assert.equal(await token.balanceOf(custody.target),amount);
  const domain=id('CommunityCawTransferV4(bytes32 deploymentDomain,uint256 chainId,address custody,address token,uint256 nonce,address recipient,uint256 amount,uint256 validAfter,uint256 deadline)');
  const digestFor = (deadline, validAfter=maxWindowStart(deadline)) => keccak256(abi.encode(
    ['bytes32','bytes32','uint256','address','address','uint256','address','uint256','uint256','uint256'],
    [domain,deploymentDomain,1337,custody.target,capture.token,0,receiver.address,amount,validAfter,deadline]));
  const spend=custody.connect(relayer).transfer;
  const shortDeadline=(await provider.getBlock('latest')).timestamp+120;
  assert.equal(await custody.MAX_AUTHORIZATION_LIFETIME(),86400n);
  const start=maxWindowStart(shortDeadline)-1;
  const overSig=sign(null,getBytes(digestFor(shortDeadline,start)),keys.privateKey);
  const over=[receiver.address,amount,start,shortDeadline,pk,overSig];
  const rejected=await spend(...over,{gasLimit:15000000});
  await assert.rejects(rejected.wait(),e=>e.receipt?.status===0);
  const overReceipt=await provider.getTransactionReceipt(rejected.hash);
  await assert.rejects(spend.staticCall(...over,{blockTag:overReceipt.blockNumber}),
    e=>e.data===id('InvalidAuthorizationWindow()').slice(0,10));
  assert.equal(overReceipt.logs.length,0);
  for(const blockTag of [overReceipt.blockNumber-1,overReceipt.blockNumber]){
    assert.equal(await custody.nonce({blockTag}),0n);
    assert.equal(await token.balanceOf(custody.target,{blockTag}),amount);
    assert.equal(await token.balanceOf(receiver.address,{blockTag}),initial);
  }
  console.log(JSON.stringify({rejectedLifetime:86401,transaction:rejected.hash,status:overReceipt.status}));
  const shortDigest=digestFor(shortDeadline);
  assert.equal(shortDigest,await custody.transferDigest(receiver.address,amount,maxWindowStart(shortDeadline),shortDeadline));
  const shortSig=sign(null,getBytes(shortDigest),keys.privateKey);
  const args=[receiver.address,amount,maxWindowStart(shortDeadline),shortDeadline,pk,shortSig];
  await spend.staticCall(...args);
  // The relay cannot extend the lifetime without a new signature.
  await assert.rejects(spend.staticCall(receiver.address,amount,maxWindowStart(shortDeadline),shortDeadline-1,pk,shortSig),
    e=>e.data===id('InvalidAuthorization()').slice(0,10));
  await provider.send('evm_setNextBlockTimestamp',[shortDeadline+1]);
  const lateTx=await spend(...args,{gasLimit:15000000});
  await assert.rejects(lateTx.wait(),e=>e.receipt?.status===0);
  const late=await provider.getTransactionReceipt(lateTx.hash);
  const minedTime=(await provider.getBlock(late.blockNumber)).timestamp;
  assert.equal(minedTime,shortDeadline+1);
  assert.equal(late.status,0);
  assert.equal(late.logs.length,0);
  await assert.rejects(spend.staticCall(...args,{blockTag:late.blockNumber}),
    e=>e.data===id('AuthorizationExpired()').slice(0,10));
  for(const blockTag of [late.blockNumber-1,late.blockNumber]){
    assert.equal(await token.balanceOf(custody.target,{blockTag}),amount);
    assert.equal(await token.balanceOf(receiver.address,{blockTag}),initial);
    assert.equal(await custody.nonce({blockTag}),0n);
  }
  const deadline=minedTime+180;
  const digest=digestFor(deadline);
  assert.equal(digest,await custody.transferDigest(receiver.address,amount,maxWindowStart(deadline),deadline));
  const signature=sign(null,getBytes(digest),keys.privateKey);
  assert.equal(signature.length,3309);
  const deny=async (to,value,sig)=>assert.rejects(spend.staticCall(to,value,maxWindowStart(deadline),deadline,pk,sig),e=>e.data===id('InvalidAuthorization()').slice(0,10));
  await deny(funder.address,amount,signature);
  await deny(receiver.address,amount-1n,signature);
  await deny(receiver.address,amount,await funder.signMessage(getBytes(digest)));
  const otherKey=generateKeyPairSync('ml-dsa-65');
  await deny(receiver.address,amount,sign(null,getBytes(digest),otherKey.privateKey));
  assert.equal(await custody.nonce(),0n);
  assert.equal(await token.balanceOf(custody.target),amount);
  await provider.send('evm_setNextBlockTimestamp',[deadline]);
  const receipt=await (await spend(receiver.address,amount,maxWindowStart(deadline),deadline,pk,signature,{gasLimit:15000000})).wait();
  assert.equal((await provider.getBlock(receipt.blockNumber)).timestamp,deadline);
  console.log(JSON.stringify({expired:late.hash,expiredBlock:late.blockNumber,shortDeadline,minedTime,
    expiredStatus:late.status,expiredLogs:late.logs.length,expiredDeltaCAW:0,atDeadline:receipt.hash,deadline}));
  assert.equal(receipt.status,1);
  assert.equal(await token.balanceOf(receiver.address),initial+amount);
  assert.equal(await token.balanceOf(custody.target),0n);
  assert.equal(await custody.nonce(),1n);
  await deny(receiver.address,amount,signature);
  console.log('PASS: 1,000 test CAW released by ML-DSA-65. Recipient, amount, ECDSA and replay controls passed. Gas:',String(receipt.gasUsed));
  second=await startFixture(randomBytes(32));
  assert.equal((await second.provider.getNetwork()).chainId,(await provider.getNetwork()).chainId);
  assert.equal(second.custody.target,custody.target);
  assert.equal(second.receiver.address,receiver.address);
  assert.equal(await second.custody.keyHash(),await custody.keyHash());
  assert.notEqual(await second.custody.deploymentDomain(),await custody.deploymentDomain());
  const to=receiver.address, foreign=second.custody.connect(second.relayer).transfer;
  const otherDigest=await second.custody.transferDigest(to,amount,maxWindowStart(deadline),deadline);
  assert.notEqual(otherDigest,digest);
  await assert.rejects(foreign.staticCall(to,amount,maxWindowStart(deadline),deadline,pk,signature),e=>e.data===id('InvalidAuthorization()').slice(0,10));
  const submitted=await foreign(to,amount,maxWindowStart(deadline),deadline,pk,signature,{gasLimit:15000000});
  await assert.rejects(submitted.wait(),e=>e.receipt?.status===0);
  const failed=await second.provider.getTransactionReceipt(submitted.hash);
  assert.equal(failed.status,0);
  assert.equal(failed.logs.length,0);
  for(const blockTag of [failed.blockNumber-1,failed.blockNumber]){
    assert.equal(await second.token.balanceOf(to,{blockTag}),0n);
    assert.equal(await second.token.balanceOf(custody.target,{blockTag}),amount);
    assert.equal(await second.custody.nonce({blockTag}),0n);
  }
  const control=await (await foreign(to,amount,maxWindowStart(deadline),deadline,pk,sign(null,getBytes(otherDigest),keys.privateKey))).wait();
  assert.equal(control.status,1);
  assert.equal(await second.token.balanceOf(to),amount);
  console.log(JSON.stringify({chainId:1337,custody:custody.target,intended:receipt.hash,foreign:failed.hash,
    control:control.hash,signatureHash:keccak256(signature),intendedCAW:1000,foreignCAW:0}));
  await testPairedDeployments(output.contracts,intended,second,keys,pk);
  const registry=await testUsernames({contracts:output.contracts,funder,relayer,token,keys,pk,otherKey,deploymentDomain});
  if(process.argv.includes('--browser')) {
    const {testTransferBrowser}=await import('./test-transfer-browser.mjs');
    await testTransferBrowser({registry,intended,artifact,domain:deploymentDomain});
  }
} finally {
  try {await second?.close();} finally {await intended.close();}
}
