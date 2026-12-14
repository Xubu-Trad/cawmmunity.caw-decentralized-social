// Test-only. This process always creates a fresh loopback node. It accepts a
// public ML-DSA key, never a signer, a provider URL or an existing chain.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {setTimeout as delay} from 'node:timers/promises';
import {
  ContractFactory,JsonRpcProvider,Transaction,ZeroHash,hexlify,id,isHexString,
  keccak256,parseEther,zeroPadValue
} from 'ethers';
import {verifyFundedArtifacts} from '../../funded-build.mjs';
import {checkRuntime} from '../../observer/deployment.mjs';
import {singletonEvidence} from '../../../../integration/local-console/registration/single-post-proof.mjs';

export async function fixture(artifactPath,publicKey) {
  assert.ok(isHexString(publicKey,1952),'Expected the browser test public key');
  const artifacts=JSON.parse(readFileSync(artifactPath,'utf8'));
  verifyFundedArtifacts(artifacts);
  const chainId=11155111;
  const node=spawn('anvil',['--host','127.0.0.1','--port','0','--chain-id',String(chainId),
    '--hardfork','cancun','--mnemonic-random','12','--accounts','6','--order','fifo'],
    {env:{PATH:process.env.PATH},stdio:['ignore','pipe','ignore']});
  const closed=once(node,'close');
  const startup=setTimeout(()=>node.kill('SIGINT'),30000);
  let provider,stopped=false;
  async function close(){
    if(!stopped){
      stopped=true;
      clearTimeout(startup);
      provider?.destroy();
      node.kill('SIGINT');
    }
    await closed;
  }
  try{
    let endpoint;
    for await(const line of createInterface({input:node.stdout})){
      const match=/^Listening on (127\.0\.0\.1:\d+)$/.exec(line);
      if(match){endpoint='http://'+match[1];break;}
    }
    node.stdout.resume();
    clearTimeout(startup);
    assert.ok(endpoint,'Anvil did not open its loopback listener');
    provider=new JsonRpcProvider(endpoint,undefined,{cacheTimeout:-1,batchStallTime:1});
    const rpc=provider.send.bind(provider);
    assert.equal(await rpc('eth_chainId',[]),'0xaa36a7');
    const [deployer,peer,...participants]=await provider.listAccounts();
    const [user,relayA,relayB,buyer]=participants.map(a=>a.address);
    assert.equal(new Set([deployer.address,peer.address,user,relayA,relayB,buyer]).size,6);
    const contracts={};
    const deploymentDomain=hexlify(randomBytes(32));
    const keyHash=keccak256(publicKey);
    const bindings={deploymentDomain,keyHash};
    async function mine(pending){
      const tx=await pending;
      let receipt;
      for(let i=0;i<150;i++){
        receipt=await provider.getTransactionReceipt(tx.hash);
        if(receipt)break;
        await delay(100);
      }
      assert.equal(receipt?.status,1,'Missing or failed fixture receipt');
      const block=await rpc('eth_getBlockByHash',[receipt.blockHash,false]);
      const {txBytes}=await singletonEvidence(rpc,block,tx.hash);
      const signed=Transaction.from(txBytes);
      assert.ok(signed.isSigned() && signed.chainId===BigInt(chainId) && signed.hash===tx.hash);
      assert.equal(signed.from,tx.from);
      return receipt;
    }
    async function deploy(role,...args){
      const {abi,evm}=artifacts[role];
      const instance=await new ContractFactory(abi,evm.bytecode.object,deployer).deploy(...args);
      const receipt=await mine(instance.deploymentTransaction());
      const address=instance.target;
      assert.equal(receipt.contractAddress,address);
      const code=await rpc('eth_getCode',[address,{blockHash:receipt.blockHash,requireCanonical:true}]);
      const pin={address,tx:receipt.hash,block:receipt.blockNumber,blockHash:receipt.blockHash,
        runtimeKeccak256:keccak256(code)};
      checkRuntime(role,code,pin,bindings);
      contracts[role]=pin;
      return instance;
    }
    const token=await deploy('TestCaw');
    bindings.token=zeroPadValue(token.target,32);
    const registry=await deploy('CawUsernameRegistration',token.target);
    bindings.registry=zeroPadValue(registry.target,32);
    const ledger=await deploy('FundedNames',registry.target);
    bindings.ledger=zeroPadValue(ledger.target,32);
    const wallet=await deploy('FundedWallet',publicKey,deploymentDomain,ledger.target);

    // An eligible staker must exist before the browser's first publication.
    const name='evergreen',account=id(name),fee=parseEther('1000000');
    const deposit=parseEther('65000'),stake=parseEther('100');
    assert.equal(await registry.quote(name),fee);
    const asset=token.connect(peer);
    await mine(asset.claim());
    await mine(asset.approve(registry.target,fee));
    await mine(registry.connect(peer).register(name));
    await mine(asset.approve(ledger.target,deposit));
    const act=(op,amount)=>ledger.connect(peer).execute([op,account,1,amount,ZeroHash,0,'']);
    await mine(act(0,deposit));
    const tip=await mine(act(2,stake));
    assert.equal(await ledger.credit(account),deposit-stake);
    assert.equal(await ledger.stake(account),stake);
    assert.equal(await token.balanceOf(ledger.target),deposit);
    assert.equal(await token.balanceOf(user),0n);
    assert.equal(await token.balanceOf(wallet.target),0n);
    assert.equal(await wallet.nonce(),0n);
    const record={chainId,contracts,checkpoint:{number:tip.blockNumber,hash:tip.blockHash},
      keyHash,deploymentDomain};
    // Allow one fixed publication for the browser's paid reaction tests.
    let published=false;
    async function peerPost(){
      assert.equal(published,false,'Peer publication already requested');
      published=true;
      const rc=await mine(ledger.connect(peer).execute(
        [4,account,1,parseEther('5000'),ZeroHash,0,'Moonlight']));
      const event=rc.logs.map(log=>ledger.interface.parseLog(log)).find(e=>e?.name==='Publish');
      assert.ok(event && isHexString(event.args.post,32),'Missing publication');
      return event.args.post;
    }
    // Only the rehearsal parent passes the endpoint to its sponsor processes.
    // Both capabilities are non-enumerable and absent from the client record.
    return Object.defineProperties({record,rpc,user,relayA,relayB,buyer,close},
      {endpoint:{value:endpoint},peerPost:{value:peerPost}});
  }catch(error){
    await close();
    throw error;
  }
}
