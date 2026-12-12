// Disposable EVM only. Checks the connected RPC's canonical view, not a consensus proof.
const {Interface, ZeroAddress, getAddress, id} = await import(import.meta.url.startsWith('file:') ? 'ethers' : '/ethers.mjs');
const abi = new Interface([
  'function authority(uint256) view returns(address,uint256)',
  'function ownerOf(uint256) view returns(address)',
  'function credits(uint256) view returns(uint256)',
  ...['credit','stake','directEarned','stakingEarned'].map(k=>'function '+k+'(uint256) view returns(uint256)'),
  'function transferFrom(address,address,uint256)',
  'event Transfer(address indexed from,address indexed to,uint256 indexed tokenId)'
]);
const chainId = '0x539';
const isHash = value => typeof value === 'string' && /^0x[0-9a-f]{64}$/.test(value);
const block = (request, height) => request('eth_getBlockByNumber', [height, false]);
function check(ok, message) {
  if (!ok) throw Error(message);
}

async function localRuntime(request, config, name) {
  check(typeof name === 'string' && /^[a-z0-9]{1,1024}$/.test(name), 'Select a valid username.');
  const url = new URL(config.endpoint);
  check(url.protocol === 'http:' && url.hostname === '127.0.0.1' && !url.username && !url.password &&
    !url.search && !url.hash && config.actions?.vault && isHash(config.genesis), 'Disposable local runtime required.');
  const [chain, genesis] = await Promise.all([request('eth_chainId', []), block(request, '0x0')]);
  check(chain === chainId && genesis?.hash === config.genesis, 'Unexpected local chain.');
  return {registry:getAddress(config.registry), vault:getAddress(config.actions.funded||config.actions.vault),
    funded:Boolean(config.actions.funded), tokenId:id(name), name};
}

async function stateAt(request, {registry, vault, name, tokenId, funded}, anchor) {
  check(isHash(anchor), 'Missing canonical block hash.');
  async function read(to, method) {
    const data = abi.encodeFunctionData(method, [tokenId]);
    const result = await request('eth_call', [{to, data}, {blockHash:anchor, requireCanonical:true}]);
    return abi.decodeFunctionResult(method, result);
  }
  const [[owner, epoch], [tokenOwner], [credit], ...income] = await Promise.all([
    read(registry, 'authority'), read(registry, 'ownerOf'), read(vault, funded?'credit':'credits'),
    ...(funded?['stake','directEarned','stakingEarned'].map(key=>read(vault,key)):[])
  ]);
  check(owner !== ZeroAddress && owner === tokenOwner && epoch > 0n, 'Username authority and NFT ownership disagree.');
  const funds=funded?{stake:String(income[0][0]),directEarned:String(income[1][0]),stakingEarned:String(income[2][0])}:{};
  return {name, owner, epoch:String(epoch), credit:String(credit), ...funds, anchor};
}

export const sameFunds=(a,b)=>['credit','stake','directEarned','stakingEarned'].every(k=>a[k]===b[k]);

export async function readTransferState(request, config, name, blockHash) {
  const runtime = await localRuntime(request, config, name);
  const anchor = blockHash === undefined ? (await block(request, 'latest'))?.hash : blockHash;
  return stateAt(request, runtime, anchor);
}

function transfer(runtime, before, recipient) {
  const from = getAddress(before.owner), to = getAddress(recipient);
  check(to !== ZeroAddress && to !== from, 'Choose a different, nonzero recipient.');
  check(isHash(before.anchor), 'Review the username again.');
  const data = abi.encodeFunctionData('transferFrom', [from, to, runtime.tokenId]);
  return {from, to, data};
}

function matchReview(before, actual) {
  check(actual.owner === before.owner && actual.epoch === before.epoch && sameFunds(actual,before),
    'Ownership, epoch or vault credit differs from the transfer review. Check stake and earnings and request a new code.');
}

export async function submitTransfer(request, config, before, recipient) {
  check(config.readOnly === false, 'Transfers are disabled in read-only mode.');
  const runtime = await localRuntime(request, config, before.name);
  const {from, data} = transfer(runtime, before, recipient);
  // The review block can be older than the tip. Reject an orphaned review or a changed account.
  matchReview(before, await stateAt(request, runtime, before.anchor));
  const latest = await block(request, 'latest');
  if (latest.hash !== before.anchor) matchReview(before, await stateAt(request, runtime, latest.hash));
  const [accounts, chain] = await Promise.all([request('eth_accounts', []), request('eth_chainId', [])]);
  check(chain === chainId && accounts?.length && getAddress(accounts[0]) === from, 'Reconnect the current owner on the local EVM.');
  const hash = await request('eth_sendTransaction', [{from, to:runtime.registry, data, chainId}]);
  check(isHash(hash), 'Wallet returned an invalid transaction hash. Check its activity before retrying.');
  return hash;
}

// null means no receipt is visible yet. Recheck this hash without sending another transfer.
export async function verifyTransfer(request, config, before, recipient, hash) {
  check(isHash(hash), 'Invalid transaction hash.');
  const runtime = await localRuntime(request, config, before.name);
  const {from, to, data} = transfer(runtime, before, recipient);
  const receipt = await request('eth_getTransactionReceipt', [hash]);
  if (receipt === null) return null;
  const {blockNumber, blockHash:anchor, transactionIndex:index} = receipt;
  const correctParties = item => getAddress(item.from) === from && getAddress(item.to) === runtime.registry;
  check(receipt.status === '0x1' && receipt.transactionHash === hash && correctParties(receipt) &&
    isHash(anchor) && /^0x[1-9a-f][0-9a-f]*$/.test(blockNumber) && /^0x(0|[1-9a-f][0-9a-f]*)$/.test(index),
    'No successful registry transfer receipt.');
  const [tx, mined] = await Promise.all([request('eth_getTransactionByHash', [hash]), block(request, blockNumber)]);
  const included = item => item.blockHash === anchor && item.blockNumber === blockNumber && item.transactionIndex === index;
  check(mined?.hash === anchor && mined.number === blockNumber && mined.transactions[Number(index)] === hash &&
    tx?.hash === hash && included(tx) && correctParties(tx) && tx.input === data && tx.value === '0x0' &&
    (tx.chainId === undefined || tx.chainId === chainId), 'Mined transaction differs from the reviewed transfer.');
  const expected = abi.encodeEventLog('Transfer', [from, to, runtime.tokenId]);
  const events = receipt.logs.filter(log => getAddress(log.address) === runtime.registry && log.topics[0] === expected.topics[0]);
  const event = events[0];
  check(events.length === 1 && !event.removed && included(event) && event.transactionHash === hash &&
    event.data === expected.data && event.topics.length === expected.topics.length &&
    expected.topics.every((topic, i) => topic === event.topics[i]), 'Expected one matching username transfer event.');

  // Verify the transition at the mined block even when a later transfer already took place.
  const [parent, after] = await Promise.all([
    stateAt(request, runtime, mined.parentHash), stateAt(request, runtime, anchor)
  ]);
  matchReview(before, parent);
  check(after.owner === to && BigInt(after.epoch) === BigInt(parent.epoch) + 1n && sameFunds(after,parent),
    'Recipient, epoch or vault credit could not be confirmed.');
  check((await block(request, blockNumber))?.hash === anchor, 'Transfer block changed. Recheck the receipt.');
  return {name:runtime.name, from, to, oldEpoch:parent.epoch, epoch:after.epoch, hash, anchor, credit:after.credit,
    ...(runtime.funded?{stake:after.stake,directEarned:after.directEarned,stakingEarned:after.stakingEarned}:{})};
}

// A crash can leave a signed handoff but no wallet response. A log is only
// a hint. Use the same canonical proof as a transfer whose hash was saved.
export async function recoverTransfer(request, config, before, recipient) {
  const runtime = await localRuntime(request, config, before.name);
  const {from, to} = transfer(runtime, before, recipient);
  matchReview(before, await stateAt(request, runtime, before.anchor));
  const {number} = await block(request, 'latest');
  check(/^0x(0|[1-9a-f][0-9a-f]*)$/.test(number), 'Missing local block height.');
  const last = BigInt(number);
  const first = last > 255n ? last - 255n : 0n;
  const {topics} = abi.encodeEventLog('Transfer', [from, to, runtime.tokenId]);
  const logs = await request('eth_getLogs', [{
    address:runtime.registry, topics, fromBlock:'0x'+first.toString(16), toBlock:number
  }]);
  const hint = logs.at(-1);
  if (!hint || hint.removed || !isHash(hint.transactionHash)) return null;
  return verifyTransfer(request, config, before, recipient, hint.transactionHash);
}
