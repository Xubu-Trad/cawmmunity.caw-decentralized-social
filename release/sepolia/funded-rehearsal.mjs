// Disposable accounts, two fresh Anvil processes and the local test token only.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {createHash, generateKeyPairSync, randomBytes, sign} from 'node:crypto';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {createInterface} from 'node:readline';
import {setTimeout as sleep} from 'node:timers/promises';
import {checkCandidate} from './check.mjs';
import {verifyFundedArtifacts} from './funded-build.mjs';
import {authenticate, compareBlocks, initialize} from './replay/execute.mjs';
import {selectCheckpoint} from './replay/selection.mjs';
import {singletonEvidence} from '../../integration/local-console/registration/single-post-proof.mjs';
import {compileFunded} from '../../integration/local-console/registration/lifecycle/compile.mjs';

const {AbiCoder, ContractFactory, JsonRpcProvider, Transaction, ZeroHash, getBytes, hexlify,
  id, keccak256, parseEther, toQuantity} =
  createRequire(new URL('../../integration/local-console/package.json', import.meta.url))('ethers');
const amounts = n => parseEther(String(n));
const chainId = 11155111, genesisTime = 1900000000;
const sha = data => createHash('sha256').update(data).digest('hex');
const coder = AbiCoder.defaultAbiCoder();
assert.equal(process.argv.length, 3, 'Pass the pinned mldsa-solidity checkout only');
const gate = checkCandidate(readFileSync(new URL('./candidate.json', import.meta.url)));
assert.equal(gate.sepolia, 'BLOCKED');
assert.equal(gate.deploymentEnabled, false);
const artifacts = compileFunded(process.argv[2]);
const pins = verifyFundedArtifacts(artifacts);

// Rebuild both tries from the signed wire transaction and its consensus receipt.
// Require exactly one transaction per block here. Mixed blocks have a separate test.
async function inspect(rpc, height, parent, hash) {
  const block = await rpc('eth_getBlockByNumber', [toQuantity(height), false]);
  assert.equal(block.number, toQuantity(height));
  assert.equal(block.timestamp, toQuantity(genesisTime + height));
  assert.equal(block.parentHash, parent);
  let rc;
  const evidence = await singletonEvidence(async (method, args) => {
    const response = await rpc(method, args);
    if (method === 'eth_getTransactionReceipt') rc = response;
    return response;
  }, block, hash);
  const {header, txBytes, receipt} = evidence;
  const signer = authenticate(txBytes, hash, rc);
  return {number:height, hash:block.hash, stateRoot:block.stateRoot, header,
    transactionsRoot:block.transactionsRoot, receiptsRoot:block.receiptsRoot,
    entries:[{hash, txBytes, receipt, signer, status:rc.status}]};
}

const node = spawn('anvil', ['--host','127.0.0.1','--port','0','--chain-id',String(chainId),
  '--hardfork','cancun','--accounts','40','--mnemonic-random','12','--order','fifo',
  '--timestamp',String(genesisTime)], {env:{PATH:process.env.PATH}, stdio:['ignore','pipe','inherit']});
const stopped = once(node,'close');
let source, replica, pair;
try {
  let url;
  for await (const line of createInterface({input:node.stdout})) {
    const match = /^Listening on (127\.0\.0\.1:\d+)$/.exec(line);
    if (match) { url = 'http://' + match[1]; break; }
  }
  node.stdout.resume();
  assert.ok(url, 'Anvil did not open a loopback listener');
  const options = {polling:true, cacheTimeout:-1, batchStallTime:1};
  source = new JsonRpcProvider(url, undefined, options);
  source.pollingInterval = 40;
  const rpc = source.send.bind(source);
  pair = await initialize(url, rpc);
  const replay = pair.target.rpc;
  replica = new JsonRpcProvider(pair.target.url, undefined, options);
  const [deployer, seller, peer, relay] = await source.listAccounts();
  const genesisHash = (await source.getBlock(0)).hash;
  const blocks = [], contracts = {}, rejected = [];
  let parent = genesisHash;
  async function mine(label, pending, expected = 1) {
    const tx = await pending;
    // Anvil may have already mined this transaction before a block listener
    // subscribes. No next block will be sent until we finish checking this one.
    let rc;
    for (let attempt = 0; attempt < 300; attempt++) {
      rc = await source.getTransactionReceipt(tx.hash);
      if (rc) break;
      await sleep(100);
    }
    assert.ok(rc, 'Missing mined receipt for ' + label);
    const height = blocks.length + 1;
    assert.equal(rc.blockNumber, height, label);
    assert.equal(rc.status, expected, label);
    if (!expected) {
      assert.equal(rc.logs.length, 0);
      rejected.push(label);
    }
    const a = await inspect(rpc, height, parent, tx.hash);
    const [entry] = a.entries;
    assert.equal(entry.signer, tx.from);
    assert.equal(entry.status, toQuantity(expected));
    assert.equal(a.hash, rc.blockHash);
    assert.equal(Transaction.from(entry.txBytes).data, tx.data);
    assert.equal(await replay('eth_sendRawTransaction', [entry.txBytes]), tx.hash);
    await replay('evm_setNextBlockTimestamp', [genesisTime + height]);
    await replay('evm_mine', []);
    const b = await inspect(replay, height, parent, tx.hash);
    compareBlocks(a, b);
    parent = b.hash;
    blocks.push({label, hash:b.hash, tx:tx.hash, state:b.stateRoot});
    return rc;
  }

  async function deploy(name, ...args) {
    const {abi, evm} = artifacts[name];
    const factory = new ContractFactory(abi, evm.bytecode.object, deployer);
    const contract = await factory.deploy(...args);
    const tx = contract.deploymentTransaction();
    const rc = await mine(name, tx);
    assert.equal(tx.data, (await factory.getDeployTransaction(...args)).data);
    assert.equal(rc.contractAddress, contract.target);
    const code = await source.getCode(contract.target);
    assert.equal(await replica.getCode(contract.target), code);
    const normalized = Buffer.from(getBytes(code));
    for (const {start, length} of pins[name].immutableReferences) {
      assert.ok(start >= 0 && length === 32 && start + length <= normalized.length);
      normalized.fill(0, start, start + length);
    }
    assert.equal(sha(normalized), pins[name].templateSha256, name);
    contracts[name] = {address:contract.target, tx:tx.hash, block:rc.blockNumber,
      blockHash:rc.blockHash, runtimeKeccak256:keccak256(code)};
    return contract;
  }

  const token = await deploy('TestCaw');
  const registry = await deploy('CawUsernameRegistration', token.target);
  const ledger = await deploy('FundedNames', registry.target);
  const keys = generateKeyPairSync('ml-dsa-65');
  const pk = keys.publicKey.export({format:'der',type:'spki'}).subarray(-1952);
  const domain = hexlify(randomBytes(32));
  const buyer = (await deploy('FundedWallet', pk, domain, ledger.target)).connect(relay);
  assert.equal(contracts.TestCaw.runtimeKeccak256, gate.rehearsal.testTokenRuntimeHash);
  assert.equal(await registry.paymentToken(), token.target);
  assert.equal(await ledger.token(), token.target);
  assert.equal(await ledger.registry(), registry.target);
  assert.equal(await buyer.CAW(), token.target);
  assert.equal(await buyer.registry(), registry.target);
  assert.equal(await buyer.ledger(), ledger.target);
  assert.equal(await buyer.deploymentDomain(), domain);
  assert.equal(await buyer.keyHash(), keccak256(pk));
  const supply = amounts(20000000000000000n);
  assert.equal(await token.totalSupply(), supply);

  const main = id('nightjar'), other = id('daybreak');
  const action = (op, name, epoch, amount, target = ZeroHash, targetEpoch = 0, body = '') =>
    [op, name, epoch, amounts(amount), target, targetEpoch, body];
  const send = (label, signer, ...args) => mine(label, ledger.connect(signer).execute(action(...args)));
  async function denied(label, signer, reason, ...args) {
    const method = ledger.connect(signer).execute;
    const input = action(...args);
    await assert.rejects(method.staticCall(input), err => err.code === 'CALL_EXCEPTION' && err.reason === reason);
    await mine(label, method(input, {gasLimit:500000}), 0);
  }
  const schema = 'FundedNameTrialV1(bytes32 domain,uint256 chainId,address wallet,address registry,address ledger,' +
    'address token,uint256 nonce,bytes32 operationHash,uint256 validAfter,uint256 deadline)';
  async function authorize(label, op, amount, body = '') {
    const input = action(op, main, 2, amount, ZeroHash, 0, body);
    const nonce = await buyer.nonce();
    const fn = buyer.interface.getFunction('execute');
    const operation = keccak256(coder.encode(['bytes4',fn.inputs[0]], [fn.selector,input]));
    const end = genesisTime + 3600;
    const digest = keccak256(coder.encode(['bytes32','bytes32','uint256','address','address','address',
      'address','uint256','bytes32','uint256','uint256'], [id(schema),domain,chainId,buyer.target,
      registry.target,ledger.target,token.target,nonce,operation,genesisTime,end]));
    const sig = sign(null, getBytes(digest), keys.privateKey);
    const rc = await mine(label, buyer.execute(input, genesisTime, end, pk, sig, {gasLimit:15000000}));
    assert.equal(await buyer.nonce(), nonce + 1n);
    return rc;
  }

  // Expected amounts are specified separately from the payment events. Compare
  // both nodes and reconcile all balances with the actual vault at each step.
  const accounts = {};
  async function check(label, owner, epoch, credit, stake, direct, rewards, peerCredit, peerStake, withdrawn) {
    const backing = credit + stake + peerCredit + peerStake;
    for (const provider of [source, replica]) {
      const v = ledger.connect(provider), t = token.connect(provider);
      const actual = await Promise.all([v.credit(main), v.stake(main), v.directEarned(main), v.stakingEarned(main),
        v.credit(other), v.stake(other), v.totalCredit(), v.totalStake(), t.balanceOf(v.target), t.balanceOf(buyer.target)]);
      assert.deepEqual(actual, [credit, stake, direct, rewards, peerCredit, peerStake, credit + peerCredit,
        stake + peerStake, backing, withdrawn].map(amounts), label);
      assert.deepEqual((await registry.connect(provider).authority(main)).toArray(), [owner, BigInt(epoch)]);
    }
    accounts[label] = {epoch, credit, stake, direct, rewards, peerCredit, peerStake, backing, withdrawn};
  }

  for (const [person, name, amount] of [[seller,'nightjar',80000], [peer,'daybreak',65000]]) {
    const t = token.connect(person);
    await mine(name + ' grant', t.claim());
    assert.equal(await t.balanceOf(person.address), amounts(2000000000000));
    assert.equal(await registry.quote(name), amounts(1000000));
    await mine(name + ' registry approval', t.approve(registry.target, amounts(1000000)));
    await mine(name + ' register', registry.connect(person).register(name));
    await mine(name + ' vault approval', t.approve(ledger.target, amounts(amount)));
    await send(name + ' deposit', person, 0, id(name), 1, amount);
    await send(name + ' stake', person, 2, id(name), 1, 100);
    for (const spender of [ledger,registry]) assert.equal(await t.allowance(person.address,spender.target), 0n);
  }
  assert.equal(await token.balanceOf(await registry.SINK()), amounts(2000000));
  await check('funded', seller.address, 1, 79900,100,0,0,64900,100,0);
  const publish = await send('first post', seller, 4, main, 1, 5000, ZeroHash, 0, 'The watch begins.');
  const post = publish.logs.map(l => ledger.interface.parseLog(l)).find(e => e?.name === 'Publish').args.post;
  await send('follow', peer, 7, other, 1, 30000, main, 1);
  await send('peer publication', peer, 4, other, 1, 5000, ZeroHash, 0, 'The second bell.');
  await check('seller', seller.address, 1, 109900,100,24000,11000,34900,100,0);
  const transfer = registry.connect(seller)['safeTransferFrom(address,address,uint256)'];
  await mine('handoff', transfer(seller.address, buyer.target, main));
  await check('inherited', buyer.target, 2, 109900,100,24000,11000,34900,100,0);
  await denied('former owner withdrawal', seller, 'OWNER_EPOCH', 1, main, 2, 1);
  await denied('old recipient epoch', peer, 'TARGET_OWNER_EPOCH', 5, other, 1, 2000, post, 1);
  await check('unchanged', buyer.target, 2, 109900,100,24000,11000,34900,100,0);
  await send('like', peer, 5, other, 1, 2000, post, 2);
  await send('reCAW', peer, 6, other, 1, 4000, post, 2);
  await check('laterEarnings', buyer.target, 2, 115900,100,27600,13400,28900,100,0);
  await authorize('buyer publication', 4, 5000, 'A new keeper.');
  await authorize('buyer unstake', 3, 100);
  const exit = await authorize('buyer withdrawal', 1, 111000);
  await check('withdrawn', buyer.target, 2, 0,0,27600,13400,33900,100,111000);
  await send('peer unstake', peer, 3, other, 1, 100);
  await send('peer withdrawal', peer, 1, other, 1, 34000);
  await check('closed', buyer.target, 2, 0,0,27600,13400,0,0,111000);
  for (const provider of [source, replica]) {
    const v = ledger.connect(provider), t = token.connect(provider);
    assert.deepEqual((await v.authors(post)).toArray(), [BigInt(main), seller.address, 1n]);
    assert.equal(await v.following(other, main), true);
    assert.equal(await v.liked(other, post), true);
    assert.equal(await v.reposted(other, post), true);
    assert.equal(await t.totalSupply(), supply);
    assert.equal(await t.balanceOf(seller.address), amounts(2000000000000 - 1080000));
    assert.equal(await t.balanceOf(peer.address), amounts(2000000000000 - 1065000 + 34000));
    assert.equal(await buyer.connect(provider).nonce(), 3n);
  }
  assert.deepEqual(await replay('eth_accounts', []), []);
  const selection = await selectCheckpoint({sources:[{url},{url:pair.target.url}], genesisHash,
    minHeight:exit.blockNumber, depth:2});
  assert.equal(selection.checkpointBlock, exit.blockNumber);
  assert.equal(selection.checkpointHash, exit.blockHash);
  console.log(JSON.stringify({scope:'Two local Anvil nodes, one operator', chainId,
    publicSepolia:'NOT RUN', independentOperator:false, consensusVerified:false, finalityVerified:false,
    candidateSha256:gate.candidateSha256, genesisHash, genesisSha256:pair.genesisSha256,
    contracts, replayedBlocks:blocks.length, signedTransactions:blocks.length, rejected,
    blockSummarySha256:sha(JSON.stringify(blocks)), finalHash:parent, accounts, unit:'whole tCAW',
    checkpoint:{height:exit.blockNumber, hash:exit.blockHash, depth:2, withdrawalTx:exit.hash}}, null, 2));
} finally {
  source?.destroy();
  replica?.destroy();
  node.kill('SIGINT');
  await Promise.all([stopped, pair?.close()]);
}
