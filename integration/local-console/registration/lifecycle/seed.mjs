import assert from 'node:assert/strict';
import {ContractFactory, Interface, ZeroHash, id, keccak256, parseEther} from 'ethers';

// Called only inside the process creating the disposable Anvil node.
export async function seedFunded({artifact,payer,reader,registry,token,mine,rpc}) {
  const ledger = await new ContractFactory(artifact.abi, artifact.evm.bytecode.object, payer).deploy(registry.target);
  const rc = await mine(ledger.deploymentTransaction());
  const code = await rpc('eth_getCode',[ledger.target,{blockHash:rc.blockHash,requireCanonical:true}]);
  console.log(JSON.stringify({funded:ledger.target,runtime:keccak256(code)}));
  const {verifyFundedRuntime, fundedAbi} = await import('./runtime.mjs');
  await verifyFundedRuntime(rpc,rc.blockHash,registry.target,token.target,ledger.target);
  for (const fragment of new Interface(fundedAbi).fragments) {
    const compiled = fragment.type==='event' ? ledger.interface.getEvent(fragment.name) :
      ledger.interface.getFunction(fragment.name);
    assert.equal(compiled?.format('full'),fragment.format('full'));
  }

  // The second fixture name has already changed hands. Its owner received 900
  // through the historical vault exercise, now complete with zero credit there.
  const author = id('hunter01'), staker = id('reader01');
  const stake = parseEther('100'), fee = parseEther('5000');
  const execute = (signer,op,account,epoch,amount,body='') =>
    mine(ledger.connect(signer).execute([op,account,epoch,amount,ZeroHash,0,body]));
  await mine(token.connect(reader).approve(ledger.target,stake));
  await execute(reader,0,staker,2,stake);
  await execute(reader,2,staker,2,stake);
  await mine(token.approve(ledger.target,fee));
  await execute(payer,0,author,1,fee);
  const post = await execute(payer,4,author,1,fee,
    'Welcome to the funded Journal. I paid 5,000 test CAW from @hunter01. The stake on @reader01 earned the fee.');
  assert.equal(await ledger.credit(author),0n);
  assert.equal(await ledger.credit(staker),fee);
  assert.equal(await ledger.stake(staker),stake);
  assert.equal(await ledger.stakingEarned(staker),fee);
  assert.equal(await token.balanceOf(ledger.target),stake+fee);
  assert.ok(await token.balanceOf(payer.address)>=parseEther('3300000'));
  console.log(JSON.stringify({fundedWelcome:post.hash,block:post.blockNumber}));
  return ledger.target;
}
