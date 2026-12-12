import assert from 'node:assert/strict';
import {id} from 'ethers';

export function maxWindowStart(deadline) { return deadline - 86400; }

// Each method ends in (validAfter, deadline, key, signature). The foreign signature
// changes only the deployment identifier in the independently encoded digest.
export async function checkRejectedTerms(provider, method, args, signTerms, readState) {
  async function rejected(call,error) {
    const tx = await method(...call,{gasLimit:15000000});
    await assert.rejects(tx.wait(),e=>e.receipt?.status===0);
    const receipt = await provider.getTransactionReceipt(tx.hash);
    assert.equal(receipt.status,0);
    assert.equal(receipt.logs.length,0);
    await assert.rejects(method.staticCall(...call,{blockTag:receipt.blockNumber}),
      e=>e.data===id(error).slice(0,10));
    assert.deepEqual(await readState(receipt.blockNumber),await readState(receipt.blockNumber-1));
    return receipt;
  }
  const foreign = [...args.slice(0,-1),signTerms({foreign:true})];
  const mismatch = await rejected(foreign,'InvalidAuthorization()');
  // Hold calldata and block fixed apart from the signature. The intended domain works.
  await method.staticCall(...args,{blockTag:mismatch.blockNumber});
  console.log(JSON.stringify({action:method.name,rejectedForeignDomain:mismatch.hash,status:mismatch.status}));

  const start = args.at(-4)-1;
  const over = [...args.slice(0,-4),start,args.at(-3),args.at(-2),signTerms({start})];
  assert.equal(over.at(-3)-over.at(-4),86401);
  const receipt = await rejected(over,'InvalidAuthorizationWindow()');
  console.log(JSON.stringify({action:method.name,rejectedLifetime:86401,transaction:receipt.hash}));
}

export async function nextDeadline(provider) {
  const block = await provider.send('eth_getBlockByNumber',['latest',false]);
  return Number(block.timestamp) + 120;
}

// Use the same signed arguments and parent state for the two possible mining times.
export async function checkSocialDeadline({wallet,token,spender,recipients,method,args,deadline,signTerms,activity}) {
  const provider = wallet.runner.provider;
  const addresses = [...new Set([wallet.target,spender,...recipients])];
  const state = blockTag => Promise.all([
    wallet.nonce({blockTag}),token.allowance(wallet.target,spender,{blockTag}),activity({blockTag}),
    ...addresses.map(address=>token.balanceOf(address,{blockTag})),
  ]);
  await checkRejectedTerms(provider,method,args,signTerms,state);
  await method.staticCall(...args);
  // The deadline immediately precedes the key and signature in each action ABI.
  const modified = [...args];
  modified[modified.length-3] = deadline-1;
  await assert.rejects(method.staticCall(...modified),e=>e.data===id('InvalidAuthorization()').slice(0,10));
  const snapshot = await provider.send('evm_snapshot',[]);
  await provider.send('evm_setNextBlockTimestamp',[deadline+1]);
  const late = await method(...args,{gasLimit:15000000});
  await assert.rejects(late.wait(),e=>e.receipt?.status===0);
  const receipt = await provider.getTransactionReceipt(late.hash);
  assert.equal((await provider.getBlock(receipt.blockHash)).timestamp,deadline+1);
  assert.equal(receipt.logs.length,0);
  await assert.rejects(method.staticCall(...args,{blockTag:receipt.blockNumber}),
    e=>e.data===id('AuthorizationExpired()').slice(0,10));
  assert.deepEqual(await state(receipt.blockNumber),await state(receipt.blockNumber-1));
  assert.equal(await provider.send('evm_revert',[snapshot]),true);
  await provider.send('evm_setNextBlockTimestamp',[deadline]);
  // A distinct outer gas limit gives the success branch its own relay tx hash.
  const tx = await method(...args,{gasLimit:15000001});
  const accepted = await tx.wait();
  assert.equal(accepted.status,1);
  assert.equal((await provider.getBlock(accepted.blockHash)).timestamp,deadline);
  console.log(JSON.stringify({action:method.name,deadline,expired:late.hash,accepted:tx.hash}));
  return tx;
}
