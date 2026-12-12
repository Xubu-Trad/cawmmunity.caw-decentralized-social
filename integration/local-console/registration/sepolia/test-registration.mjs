// Local Sepolia-ID rehearsal only. No public RPC, private key input or state overrides.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {ContractFactory, JsonRpcProvider, ZeroAddress, id, parseEther} from 'ethers';
import solc from 'solc';

assert.equal(process.argv.length, 2, 'This rehearsal takes no arguments.');
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
assert.equal(JSON.parse(read('../node_modules/@openzeppelin/contracts/package.json')).version, '5.4.0');
assert.match(solc.version(), /^0\.8\.30\+/);
const build = JSON.parse(solc.compile(JSON.stringify({
  language: 'Solidity',
  sources: {
    'TestCaw.sol': {content: read('TestCaw.sol')},
    'registration/UsernameRegistration.sol': {content: read('../UsernameRegistration.sol')},
    'UsernameTerms.sol': {content: read('../../UsernameTerms.sol')}
  },
  settings: {evmVersion: 'cancun', outputSelection: {'*': {'*': ['abi', 'evm.bytecode.object']}}}
}), {import: path => ({contents: read('../node_modules/' + path)})}));
assert.deepEqual((build.errors ?? []).filter(e => e.severity === 'error'), []);

const chainId = 11155111;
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
  const deployer = await provider.getSigner(0), tester = await provider.getSigner(1);
  assert.notEqual(deployer.address, tester.address);

  const receipts = {};
  async function mine(label, tx, signer) {
    const rc = await tx.wait(1, 30000);
    const block = await provider.getBlock(rc.blockNumber);
    assert.equal(rc.status, 1);
    assert.equal(rc.hash, tx.hash);
    assert.equal(rc.from, signer.address);
    assert.equal(rc.blockHash, block.hash);
    assert.deepEqual(block.transactions, [tx.hash]);
    receipts[label] = {transaction: rc.hash, block: rc.blockNumber, blockHash: rc.blockHash};
    return rc;
  }
  function event(log, contract, name, args) {
    assert.equal(log.address, contract.target);
    const parsed = contract.interface.parseLog(log);
    assert.equal(parsed.name, name);
    assert.deepEqual(Array.from(parsed.args), args);
  }
  async function deploy(file, name, arg) {
    const artifact = build.contracts[file][name];
    const deployed = await new ContractFactory(artifact.abi, artifact.evm.bytecode.object, deployer).deploy(arg);
    const rc = await mine(name, deployed.deploymentTransaction(), deployer);
    assert.equal(rc.contractAddress, deployed.target);
    assert.notEqual(await provider.getCode(deployed.target, rc.blockNumber), '0x');
    return [deployed.connect(tester), rc];
  }
  const supply = parseEther('2000000'), fee = parseEther('1000000');
  const name = 'hunter01', tokenId = BigInt(id(name)), payer = tester.address;
  const [token, issued] = await deploy('TestCaw.sol', 'TestCaw', payer);
  assert.equal(issued.logs.length, 1);
  event(issued.logs[0], token, 'Transfer', [ZeroAddress, payer, supply]);
  assert.equal(await token.decimals(), 18n);
  assert.equal(await token.balanceOf(payer), supply);
  const [registry] = await deploy('registration/UsernameRegistration.sol', 'UsernameRegistration', token.target);
  const sink = await registry.SINK();
  assert.equal(sink, '0xdEAD000000000000000042069420694206942069');
  assert.equal(await registry.paymentToken(), token.target);
  assert.deepEqual(Array.from(await registry.lookup(name)), [fee, ZeroAddress]);
  await assert.rejects(registry.register.staticCall(name), {code: 'CALL_EXCEPTION'});

  const approved = await mine('approve', await token.approve(registry.target, fee), tester);
  assert.equal(approved.logs.length, 1);
  event(approved.logs[0], token, 'Approval', [payer, registry.target, fee]);
  const before = {blockTag: approved.blockNumber};
  assert.equal(await token.allowance(payer, registry.target, before), fee);
  assert.equal(await token.balanceOf(payer, before), supply);
  assert.equal(await token.balanceOf(sink, before), 0n);

  const paid = await mine('register', await registry.register(name), tester);
  assert.equal(paid.blockNumber, approved.blockNumber + 1);
  assert.equal(paid.logs.length, 2);
  event(paid.logs[0], token, 'Transfer', [payer, sink, fee]);
  event(paid.logs[1], registry, 'Transfer', [ZeroAddress, payer, tokenId]);
  const after = {blockTag: paid.blockNumber};
  assert.equal(await token.allowance(payer, registry.target, after), 0n);
  assert.equal(await token.balanceOf(payer, after), supply - fee);
  assert.equal(await token.balanceOf(sink, after), fee);
  assert.equal(await token.totalSupply(after), supply);
  assert.equal(await registry.ownerOf(tokenId, after), payer);
  assert.equal(await registry.usernameOf(tokenId, after), name);
  await assert.rejects(registry.register.staticCall(name), e => e.revert?.name === 'Unavailable');
  console.log(JSON.stringify({scope: 'local Anvil only', publicSepolia: 'NOT RUN', chainId,
    testToken: token.target, registry: registry.target, name, owner: payer, feeRaw: String(fee),
    sink, supplyRaw: String(supply), remainingAllowance: '0', receipts}, null, 2));
} finally {
  provider?.destroy();
  node.kill('SIGINT');
  await stopped;
}
