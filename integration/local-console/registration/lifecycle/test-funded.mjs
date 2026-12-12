// Disposable test token and private loopback chain only. No provider argument or stored key.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {generateKeyPairSync, randomBytes, sign} from 'node:crypto';
import {createInterface} from 'node:readline';
import {AbiCoder, ContractFactory, JsonRpcProvider, ZeroHash, getBytes, id, keccak256, parseEther} from 'ethers';
import {compileFunded} from './compile.mjs';

assert.equal(process.argv.length, 3, 'Pass the pinned mldsa-solidity directory');
const artifacts = compileFunded(process.argv[2]);
const node = spawn('anvil', ['--host','127.0.0.1','--port','0','--chain-id','11155111',
  '--hardfork','cancun','--mnemonic-random','12'], {env:{PATH:process.env.PATH}, stdio:['ignore','pipe','inherit']});
const stopped = once(node, 'close');
const units = n => parseEther(String(n));
const name = 'nightjar';
const main = id(name), side = id('sidebird'), peer = id('observer'), reader = id('moonrise');
const ids = [main, side, peer, reader];
let provider;
try {
  for await (const line of createInterface({input:node.stdout})) {
    const match = /^Listening on (127\.0\.0\.1:\d+)$/.exec(line);
    if (match) {
      provider = new JsonRpcProvider('http://' + match[1], undefined, {polling:true,cacheTimeout:-1});
      break;
    }
  }
  node.stdout.resume();
  assert.ok(provider);
  provider.pollingInterval = 45;
  assert.equal((await provider.getNetwork()).chainId, 11155111n);
  const [payer, relay, next, watcher, guest] = await provider.listAccounts();
  let mined = 0;
  async function mine(pending) {
    const receipt = await (await pending).wait();
    assert.equal(receipt.status, 1);
    ++mined;
    return receipt;
  }
  async function deploy(which, ...args) {
    const {abi,evm} = artifacts[which];
    const instance = await new ContractFactory(abi, evm.bytecode.object, payer).deploy(...args);
    await mine(instance.deploymentTransaction());
    return instance;
  }
  const token = await deploy('TestCaw');
  const registry = await deploy('CawUsernameRegistration', token.target);
  const vault = await deploy('FundedNames', registry.target);
  const keys = generateKeyPairSync('ml-dsa-65');
  const pk = keys.publicKey.export({format:'der',type:'spki'}).subarray(-1952);
  const domain = randomBytes(32);
  const wallet = (await deploy('FundedWallet', pk, domain, vault.target)).connect(relay);
  const coder = AbiCoder.defaultAbiCoder();
  const start = (await provider.getBlock('latest')).timestamp, end = start + 3600;
  const schema = 'bytes32 domain,uint256 chainId,address wallet,address registry,address ledger,address token,' +
    'uint256 nonce,bytes32 operationHash,uint256 validAfter,uint256 deadline';
  const gas = {gasLimit:15000000};
  async function authorize(method, args, nonce) {
    const fn = wallet.interface.getFunction(method);
    const types = ['bytes4', ...fn.inputs.slice(0, args.length)];
    const actionHash = keccak256(coder.encode(types, [fn.selector, ...args]));
    const digest = keccak256(coder.encode(['bytes32', ...schema.split(',').map(t => t.split(' ')[0])],
      [id('FundedNameTrialV1(' + schema + ')'), domain, 11155111, wallet.target, registry.target,
        vault.target, token.target, nonce, actionHash, start, end]));
    return [...args, start, end, pk, sign(null, getBytes(digest), keys.privateKey), gas];
  }
  async function submit(method, ...args) {
    const nonce = await wallet.nonce();
    const params = await authorize(method, args, nonce);
    const receipt = await mine(wallet[method](...params));
    assert.equal(await wallet.nonce(), nonce + 1n);
    assert.equal(await token.allowance(wallet.target, vault.target), 0n);
    assert.equal(await token.allowance(wallet.target, registry.target), 0n);
    return receipt;
  }
  const action = (op, account, epoch, amount, target = ZeroHash, targetEpoch = 0, body = '') =>
    [op, account, epoch, units(amount), target, targetEpoch, body];
  const operate = (signer, ...args) => mine(vault.connect(signer).execute(action(...args)));
  const signed = (...args) => submit('execute', action(...args));
  const publish = (account, epoch, body) => action(4, account, epoch, 5000, ZeroHash, 0, body);
  function post(receipt) {
    const entry = receipt.logs.map(log => vault.interface.parseLog(log)).find(e => e?.name === 'Publish');
    return entry.args.post;
  }
  const personal = (address, expected) => token.balanceOf(address).then(n => assert.equal(n, units(expected)));
  async function reconcile(label, credits, stakes) {
    const sum = values => values.reduce((a,b) => a + b, 0);
    const current = await Promise.all(ids.map(i => vault.credit(i)));
    const locked = await Promise.all(ids.map(i => vault.stake(i)));
    assert.deepEqual(current, credits.map(units), label);
    assert.deepEqual(locked, stakes.map(units), label);
    const members = ids.filter((_, i) => stakes[i] > 0).map(BigInt);
    assert.equal(await vault.memberCount(), BigInt(members.length));
    assert.deepEqual(await Promise.all(members.map((_, i) => vault.memberAt(i))), members);
    assert.equal(await vault.totalCredit(), units(sum(credits)));
    assert.equal(await vault.totalStake(), units(sum(stakes)));
    await personal(vault.target, sum(credits) + sum(stakes));
    console.log(label, {credits, stakes, backed:sum(credits) + sum(stakes)});
  }

  for (const [signer, username] of [[payer, 'sidebird'], [watcher, 'observer'], [guest, 'moonrise']]) {
    await mine(token.connect(signer).claim());
    await mine(token.connect(signer).approve(registry.target, units(1000000)));
    await mine(registry.connect(signer).register(username));
    if (signer !== payer) {
      await mine(token.connect(signer).approve(vault.target, units(100000)));
      await operate(signer, 0, id(username), 1, 100000);
    }
  }
  await mine(registry['safeTransferFrom(address,address,uint256)'](payer.address, wallet.target, side));
  await mine(token.transfer(wallet.target, units(1100913)));
  await submit('register', name, units(1000000));
  await signed(0, main, 1, 100000);
  await signed(0, side, 2, 700);
  await signed(2, main, 1, 100);
  await operate(watcher, 2, peer, 1, 300);
  await reconcile('funded', [99900,700,99700,100000],[100,0,300,0]);
  await personal(wallet.target, 213);
  const original = post(await submit('execute', publish(main, 1, 'The bells at twilight. 🌙')));
  const other = post(await mine(vault.connect(watcher).execute(publish(peer, 1, 'A reply in the Journal.'))));
  await signed(5, main, 1, 2000, other, 1);
  await signed(6, main, 1, 4000, other, 1);
  await signed(7, main, 1, 30000, peer, 1);
  // The first reaction to this post comes after the ordinary blockhash window.
  await provider.send('anvil_mine', ['0x101']);
  await operate(watcher, 5, peer, 1, 2000, original, 1);
  await reconcile('before transfer', [65900,700,133700,100000], [100,0,300,0]);
  const earnings = async (direct, staked) => {
    assert.equal(await vault.directEarned(main), units(direct));
    assert.equal(await vault.stakingEarned(main), units(staked));
    assert.equal(await vault.directEarned(side), 0n);
    assert.equal(await vault.stakingEarned(side), 0n);
  };
  await earnings(1600, 5400);
  await personal(wallet.target, 213);
  const pending = await authorize('execute', [action(1, main, 1, 10)], (await wallet.nonce()) + 1n);
  await submit('move', main, 1, next.address);
  assert.equal(await registry.ownerOf(side), wallet.target);
  assert.equal(await registry.ownerOf(main), next.address);
  const oldNonce = await wallet.nonce();
  const authorityRejected = err => err.code === 'CALL_EXCEPTION' && err.reason === 'OWNER_EPOCH';
  async function stale() {
    await assert.rejects(wallet.execute.staticCall(...pending), authorityRejected);
    const tx = await wallet.execute(...pending);
    await assert.rejects(tx.wait(), err => err.receipt?.status === 0 && err.receipt.logs.length === 0);
    assert.equal(await wallet.nonce(), oldNonce);
  }
  await stale();
  await reconcile('inherited', [65900,700,133700,100000], [100,0,300,0]);
  await earnings(1600, 5400);
  const like = action(5, reader, 1, 2000, original, 1);
  await assert.rejects(vault.connect(guest).execute.staticCall(like),
    err => err.code === 'CALL_EXCEPTION' && err.reason === 'TARGET_OWNER_EPOCH');
  await operate(guest, 5, reader, 1, 2000, original, 2);
  await operate(guest, 6, reader, 1, 4000, original, 2);
  await operate(guest, 7, reader, 1, 30000, main, 2);
  await reconcile('later earnings', [95600,700,140000,64000], [100,0,300,0]);
  await earnings(29200, 7500);
  assert.deepEqual((await vault.authors(original)).toArray(), [BigInt(main), wallet.target, 1n]);
  assert.ok(await vault.following(main, peer));
  assert.ok(await vault.following(reader, main));
  assert.ok(await vault.liked(main, other));
  assert.ok(await vault.reposted(main, other));
  await personal(next.address, 0);
  await personal(wallet.target, 213);
  await operate(next, 1, main, 2, 29600);
  await personal(next.address, 29600);
  await mine(registry.connect(next)['safeTransferFrom(address,address,uint256)'](next.address, wallet.target, main));
  assert.deepEqual((await registry.authority(main)).toArray(), [wallet.target, 3n]);
  await stale();
  await reconcile('returned', [66000,700,140000,64000], [100,0,300,0]);
  await signed(3, main, 3, 100);
  await signed(1, main, 3, 66100);
  await personal(wallet.target, 66313);
  await personal(next.address, 29600);
  await reconcile('wallet withdrawal', [0,700,140000,64000], [0,0,300,0]);
  await signed(0, main, 3, 6000);
  await submit('move', main, 3, next.address);
  await assert.rejects(vault.connect(next).execute.staticCall(action(1, main, 2, 1)), authorityRejected);
  await mine(vault.connect(next).execute(publish(main, 4, 'New owner, same Journal.')));
  await operate(next, 1, main, 4, 1000);
  await personal(wallet.target, 60313);
  await personal(next.address, 30600);
  await reconcile('ordinary owner spending', [0,700,145000,64000], [0,0,300,0]);
  await earnings(29200, 7500);
  console.log('PASS', {mined, staleMinedReverts:2, authorizations:String(await wallet.nonce()),
    scope:'local Anvil', publicSepolia:'NOT RUN'});
} finally {
  provider?.destroy();
  node.kill();
  await stopped;
}
