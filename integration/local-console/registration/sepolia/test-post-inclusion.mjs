// Proof-only fixture on a disposable loopback node. A mock emits the exact
// event shape so we can exercise a 258-transaction block without staking.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {readFileSync} from 'node:fs';
import {createInterface} from 'node:readline';
import {ContractFactory, JsonRpcProvider, ZeroAddress, toQuantity} from 'ethers';
import solc from 'solc';
import {multiPostProof} from '../multi-post-proof.mjs';
import {singlePostProof} from '../single-post-proof.mjs';

assert.equal(process.argv.length, 2);
assert.match(solc.version(), /^0\.8\.30\+/);
const fixture = `// SPDX-License-Identifier: MIT
pragma solidity 0.8.30;
contract EventFixture {
    event Published(uint256 indexed tokenId,address indexed author,string name,string body,uint256 fee);
    event Notice();
    function publish() public { emit Published(1,msg.sender,"hunter01","local post",5000 ether); }
    function twice() external { publish(); publish(); }
    function unrelated() external { emit Notice(); }
    function relayed() external { publish(); emit Notice(); }
    function fail() external pure { revert(); }
}`;
const result = JSON.parse(solc.compile(JSON.stringify({
  language: 'Solidity',
  sources: {
    'PaidLikes.sol': {content: readFileSync(new URL('./PaidLikes.sol', import.meta.url), 'utf8')},
    'EventFixture.sol': {content: fixture}
  },
  settings: {viaIR: true, optimizer: {enabled: true, runs: 200}, evmVersion: 'cancun',
    outputSelection: {'*': {'*': ['abi','evm.bytecode.object']}}}
})));
assert.deepEqual((result.errors ?? []).filter(e => e.severity === 'error'), []);

const node = spawn('anvil', ['--host', '127.0.0.1', '--port', '0', '--chain-id', '11155111',
  '--hardfork', 'cancun', '--accounts', '1', '--mnemonic-random', '12'],
  {env: {PATH: process.env.PATH}, stdio: ['ignore', 'pipe', 'ignore']});
const stopped = once(node, 'close');
let provider;
try {
  for await (const line of createInterface({input:node.stdout})) {
    const match = /^Listening on (127\.0\.0\.1:\d+)$/.exec(line);
    if (match) {
      provider = new JsonRpcProvider('http://' + match[1], undefined, {cacheTimeout:-1, batchStallTime:1});
      break;
    }
  }
  node.stdout.resume();
  assert.ok(provider);
  provider.pollingInterval = 50;
  assert.equal((await provider.getNetwork()).chainId, 11155111n);
  const rpc = provider.send.bind(provider);
  const user = await provider.getSigner();
  async function deploy(name, ...args) {
    const {abi,evm} = result.contracts[name + '.sol'][name];
    return (await new ContractFactory(abi, evm.bytecode.object, user).deploy(...args)).waitForDeployment();
  }
  const publisher = await deploy('EventFixture'), other = await deploy('EventFixture');
  const likes = await deploy('PaidLikes', publisher.target);
  const single = await (await publisher.publish()).wait();
  const original = await singlePostProof(rpc, {hash:single.hash, block:single.blockNumber,
    blockHash:single.blockHash}, single.blockNumber);
  await (await likes.remember(original)).wait();
  assert.equal(await likes.authorOf(single.hash), user.address);

  // The same sender's nonce fixes the index. Cross both RLP boundaries and
  // include distinct legacy, typed, unrelated, failed and no-event receipts.
  const nonce = await user.getNonce(), count = 258, hashes = [];
  const published = [0, 1, 7, 15, 16, 127, 128, 255, 256, 257];
  const extra = {3:'fail', 5:'twice', 6:'unrelated', 7:'relayed'};
  await rpc('evm_setAutomine', [false]);
  for (let i = 0; i < count; i++) {
    const method = extra[i] ?? (published.includes(i) || i === 2 ? 'publish' : null);
    const request = {
      from: user.address, nonce: toQuantity(nonce+i), gas: '0x10000',
      to: i === 2 ? other.target : method ? publisher.target : user.address,
      data: method ? publisher.interface.encodeFunctionData(method) : '0x',
      ...(i % 2 ? {type:'0x2',maxFeePerGas:'0x12a05f200',maxPriorityFeePerGas:'0x3b9aca00'} :
        {type:'0x0',gasPrice:'0x12a05f200'})
    };
    hashes.push(await rpc('eth_sendTransaction', [request]));
  }
  await rpc('evm_mine', []);
  const block = await rpc('eth_getBlockByNumber', ['latest',false]);
  assert.deepEqual(block.transactions, hashes);
  await rpc('evm_mine', []);
  await rpc('evm_setAutomine', [true]);

  const latest = await rpc('eth_blockNumber', []);
  // Reuse the same immutable fixture rows for repeated index checks.
  const rows = new Map();
  function capture(method, args) {
    if (!['eth_getTransactionReceipt','eth_getRawTransactionByHash'].includes(method)) return rpc(method,args);
    const key = method + args[0];
    if (!rows.has(key)) rows.set(key, rpc(method,args));
    return rows.get(key);
  }
  const build = index => multiPostProof(capture, {blockHash:block.hash, hash:hashes[index]}, latest);
  const first = await build(0), second = await build(1);
  assert.equal(first.receipt.slice(0,4), '0xf9');
  assert.ok(second.receipt.startsWith('0x02'));
  const selected = {blockHash:block.hash, hash:hashes[1]};
  await assert.rejects(multiPostProof(capture, selected, BigInt(block.number) + 256n), /window/);
  await assert.rejects(multiPostProof((m, args) => m === 'eth_getBlockByNumber'
    ? null : capture(m, args), selected, latest), /block changed/);
  await assert.rejects(multiPostProof(async (m, args) => {
    const result = await capture(m, args);
    return m === 'eth_getTransactionReceipt' && args[0] === hashes[4] ?
      {...result, status:'0x0'} : result;
  }, selected, latest), /root disagrees/);
  await assert.rejects(multiPostProof((m, args) => m === 'eth_getRawTransactionByHash' &&
    args[0] === hashes[4] ? first.txBytes : capture(m,args), selected, latest), /Block entry mismatch/);
  let negativeCases = 0;
  const reject = async (proof, reason) => {
    await assert.rejects(likes.rememberMulti.staticCall(proof), e =>
      e.code === 'CALL_EXCEPTION' && (!reason || e.reason === reason));
    negativeCases++;
  };
  await reject(await build(2), 'NO_POST');
  await reject(await build(3), 'REVERTED');
  await reject(await build(4), 'NO_LOGS');
  await reject(await build(5), 'AMBIGUOUS_POST');
  await reject(await build(6), 'NO_POST');
  await reject({...second, header:first.header + '00'}, 'HEADER');
  await reject({...second, txBytes:first.txBytes}, 'LEAF');
  await reject({...second, receipt:first.receipt}, 'LEAF');
  await reject({...second, index:0});
  await reject({...second, index:65537}, 'INDEX');
  await reject({...second, txProof:[]}, 'PROOF_SIZE');
  await reject({...second, receiptProof:[...second.receiptProof, '0x']});
  await reject({...second, receiptProof:first.receiptProof, receipt:first.receipt});
  await reject({...second, txProof:[second.txProof[0] + '00', ...second.txProof.slice(1)]}, 'NODE');
  for (const i of [0, 1, 2, 3, 4, 5, 6]) assert.equal(await likes.authorOf(hashes[i]), ZeroAddress);

  const depths = [], gas = [];
  for (const i of published) {
    const proof = await build(i);
    assert.equal(proof.index, i);
    assert.equal(await likes.rememberMulti.staticCall(proof), hashes[i]);
    const receipt = await (await likes.rememberMulti(proof)).wait();
    assert.equal(receipt.status, 1);
    assert.equal(await likes.authorOf(hashes[i]), user.address);
    depths.push(proof.txProof.length);
    gas.push(Number(receipt.gasUsed));
  }
  // With just two transactions the branch consumes a single nibble.
  await rpc('evm_setAutomine', [false]);
  const pair = [];
  for (let i = 0; i < 2; i++) pair.push(await rpc('eth_sendTransaction', [{
    from:user.address, to:publisher.target, data:publisher.interface.encodeFunctionData('publish'),
    nonce:await rpc('eth_getTransactionCount', [user.address, 'pending']), gas:'0x10000'
  }]));
  await rpc('evm_mine', []);
  const small = await rpc('eth_getBlockByNumber', ['latest',false]);
  await rpc('evm_setAutomine', [true]);
  assert.deepEqual(small.transactions, pair);
  await rpc('evm_mine', []);
  for (const hash of pair) {
    const proof = await multiPostProof(rpc, {blockHash:small.hash,hash}, await rpc('eth_blockNumber',[]));
    assert.equal(proof.txProof.length, 1);
    assert.equal(await likes.rememberMulti.staticCall(proof), hash);
  }
  const age = BigInt(await rpc('eth_blockNumber', [])) - BigInt(block.number);
  await rpc('anvil_mine', [toQuantity(256n-age)]);
  assert.equal(await likes.rememberMulti.staticCall(second), hashes[1]);
  await rpc('evm_mine', []);
  await reject(second, 'HEADER');
  assert.equal(await likes.authorOf(hashes[1]), user.address);
  console.log(JSON.stringify({scope:'local proof fixture',count,published,depths,gas,
    single:true,pair:true,typed:true,legacy:true,negativeCases,builderRejections:4,expiredCacheRetained:true}));
} finally {
  provider?.destroy();
  node.kill('SIGINT');
  await stopped;
}
