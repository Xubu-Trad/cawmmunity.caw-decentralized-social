// Local Sepolia-ID rehearsal only. No public RPC, private key input or state overrides.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {ContractFactory, JsonRpcProvider, ZeroAddress, id, keccak256, parseEther} from 'ethers';
import solc from 'solc';
import {testTokenSettings, testTokenRuntimeHash, testTokenCreationHash} from './test-token.mjs';

assert.equal(process.argv.length, 2, 'This rehearsal takes no arguments.');
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
assert.equal(JSON.parse(read('../node_modules/@openzeppelin/contracts/package.json')).version, '5.4.0');
assert.equal(solc.version(), '0.8.30+commit.73712a01.Emscripten.clang');
const build = JSON.parse(solc.compile(JSON.stringify({
  language: 'Solidity',
  sources: {
    'TestCaw.sol': {content: read('TestCaw.sol')},
    'registration/UsernameRegistration.sol': {content: read('../UsernameRegistration.sol')},
    'UsernameTerms.sol': {content: read('../../UsernameTerms.sol')}
  },
  settings: {...testTokenSettings,
    outputSelection: {'*': {'*': ['abi', 'evm.bytecode.object', 'evm.deployedBytecode.object']}}}
}), {import: path => ({contents: read('../node_modules/' + path)})}));
assert.deepEqual((build.errors ?? []).filter(e => e.severity === 'error'), []);

const asset = build.contracts['TestCaw.sol'].TestCaw;
const initCode = '0x' + asset.evm.bytecode.object;
assert.equal(keccak256(initCode), testTokenCreationHash);
assert.equal(keccak256('0x' + asset.evm.deployedBytecode.object), testTokenRuntimeHash);

async function withLocalNode(chainId, run) {
  const node = spawn('anvil', ['--host', '127.0.0.1', '--port', '0', '--chain-id', String(chainId),
    '--hardfork', 'cancun', '--accounts', '2', '--mnemonic-random', '12'],
    {env: {PATH: process.env.PATH}, stdio: ['ignore', 'pipe', 'ignore']});
  const stopped = once(node, 'close');
  let provider;
  try {
    // Accept only the ephemeral loopback address printed by this child. Discard its key material.
    for await (const line of createInterface({input: node.stdout})) {
      const match = /^Listening on (127\.0\.0\.1:\d+)$/.exec(line);
      if (match) {
        provider = new JsonRpcProvider('http://' + match[1], undefined, {cacheTimeout: -1});
        break;
      }
    }
    node.stdout.resume();
    assert.ok(provider, 'Anvil did not announce a loopback endpoint.');
    provider.pollingInterval = 50;
    assert.equal((await provider.getNetwork()).chainId, BigInt(chainId));
    await run(provider);
  } finally {
    provider?.destroy();
    node.kill('SIGINT');
    await stopped;
  }
}

await withLocalNode(1337, async provider => {
  await assert.rejects(provider.call({data: initCode}),
    error => error.code === 'CALL_EXCEPTION' && error.reason === 'TEST_CHAIN_ONLY');
});

const chainId = 11155111;
await withLocalNode(chainId, async provider => {
  const deployer = await provider.getSigner(0), tester = await provider.getSigner(1);
  assert.notEqual(deployer.address, tester.address);

  const receipts = {};
  async function mine(label, tx, signer, status = 1) {
    const rc = await provider.waitForTransaction(tx.hash, 1, 30000);
    const block = await provider.getBlock(rc.blockNumber);
    assert.equal(rc.status, status);
    assert.equal(rc.hash, tx.hash);
    assert.equal(rc.from, signer.address);
    assert.equal(rc.blockHash, block.hash);
    assert.deepEqual(block.transactions, [tx.hash]);
    receipts[label] = {transaction: rc.hash, block: rc.blockNumber, blockHash: rc.blockHash,
      status, gasUsed: String(rc.gasUsed), gasPaidWei: String(rc.fee)};
    return rc;
  }
  function event(log, contract, name, args) {
    assert.equal(log.address, contract.target);
    const parsed = contract.interface.parseLog(log);
    assert.equal(parsed.name, name);
    assert.deepEqual(Array.from(parsed.args), args);
  }
  async function deploy(file, name, ...args) {
    const artifact = build.contracts[file][name];
    const deployed = await new ContractFactory(artifact.abi, artifact.evm.bytecode.object, deployer).deploy(...args);
    const rc = await mine(name, deployed.deploymentTransaction(), deployer);
    assert.equal(rc.contractAddress, deployed.target);
    const code = await provider.getCode(deployed.target, rc.blockNumber);
    assert.notEqual(code, '0x');
    receipts[name].runtimeHash = keccak256(code);
    return [deployed.connect(tester), rc];
  }
  const grant = parseEther('2000000000000'), limit = 10000n, supply = grant * limit;
  const fee = parseEther('1000000');
  const name = 'hunter01', tokenId = BigInt(id(name)), payer = tester.address;
  const [token, issued] = await deploy('TestCaw.sol', 'TestCaw');
  assert.equal(receipts.TestCaw.runtimeHash, testTokenRuntimeHash);
  assert.equal(issued.logs.length, 1);
  event(issued.logs[0], token, 'Transfer', [ZeroAddress, token.target, supply]);
  assert.equal(await token.name(), 'Sepolia Test CAW');
  assert.equal(await token.symbol(), 'tCAW');
  assert.equal(await token.decimals(), 18n);
  assert.equal(await token.CLAIM_AMOUNT(), grant);
  assert.equal(await token.CLAIM_LIMIT(), limit);
  assert.equal(await token.totalSupply(), supply);
  assert.equal(await token.balanceOf(token.target), supply);
  assert.equal(await token.balanceOf(payer), 0n);
  assert.equal(await token.balanceOf(deployer.address), 0n);
  assert.equal(await token.claims(), 0n);
  assert.equal(await token.claimed(payer), false);

  const first = await mine('claim', await token.claim(), tester);
  assert.equal(first.logs.length, 1);
  event(first.logs[0], token, 'Transfer', [token.target, payer, grant]);
  assert.equal(await token.claimed(payer), true);
  await assert.rejects(token.claim.staticCall(), e => e.revert?.name === 'AlreadyClaimed');
  const rejected = await mine('repeatClaim', await token.claim({gasLimit: 150000}), tester, 0);
  assert.equal(rejected.logs.length, 0);
  assert.equal(await token.claims(), 1n);
  assert.equal(await token.balanceOf(payer), grant);
  assert.equal(await token.balanceOf(token.target), supply - grant);
  const second = await mine('secondClaim', await token.connect(deployer).claim(), deployer);
  assert.equal(second.logs.length, 1);
  event(second.logs[0], token, 'Transfer', [token.target, deployer.address, grant]);
  assert.equal(await token.claimed(deployer.address), true);
  assert.equal(await token.claims(), 2n);
  assert.equal(await token.balanceOf(deployer.address), grant);
  assert.equal(await token.balanceOf(token.target), supply - 2n * grant);
  const [registry] = await deploy('registration/UsernameRegistration.sol', 'UsernameRegistration', token.target);
  const sink = await registry.SINK();
  assert.equal(sink, '0xdEAD000000000000000042069420694206942069');
  assert.equal(await registry.paymentToken(), token.target);
  assert.equal(await registry.quote('a'), grant / 2n);
  assert.deepEqual(Array.from(await registry.lookup(name)), [fee, ZeroAddress]);
  await assert.rejects(registry.register.staticCall(name), {code: 'CALL_EXCEPTION'});

  const approved = await mine('approve', await token.approve(registry.target, fee), tester);
  assert.equal(approved.logs.length, 1);
  event(approved.logs[0], token, 'Approval', [payer, registry.target, fee]);
  const before = {blockTag: approved.blockNumber};
  assert.equal(await token.allowance(payer, registry.target, before), fee);
  assert.equal(await token.balanceOf(payer, before), grant);
  assert.equal(await token.balanceOf(sink, before), 0n);

  const paid = await mine('register', await registry.register(name), tester);
  assert.equal(paid.blockNumber, approved.blockNumber + 1);
  assert.equal(paid.logs.length, 2);
  event(paid.logs[0], token, 'Transfer', [payer, sink, fee]);
  event(paid.logs[1], registry, 'Transfer', [ZeroAddress, payer, tokenId]);
  const after = {blockTag: paid.blockNumber};
  assert.equal(await token.allowance(payer, registry.target, after), 0n);
  assert.equal(await token.balanceOf(payer, after), grant - fee);
  assert.equal(await token.balanceOf(sink, after), fee);
  assert.equal(await token.totalSupply(after), supply);
  assert.equal(await registry.ownerOf(tokenId, after), payer);
  assert.equal(await registry.usernameOf(tokenId, after), name);
  await assert.rejects(registry.register.staticCall(name), e => e.revert?.name === 'Unavailable');
  console.log(JSON.stringify({scope: 'local Anvil only', publicSepolia: 'NOT RUN', chainId,
    testToken: token.target, registry: registry.target, name, owner: payer, feeRaw: String(fee),
    sink, supplyRaw: String(supply), remainingAllowance: '0', grantRaw: String(grant),
    grantCount: 2, grantLimit: Number(limit), creationHash: testTokenCreationHash,
    wrongChainSimulation: 'TEST_CHAIN_ONLY', receipts}, null, 2));
});
