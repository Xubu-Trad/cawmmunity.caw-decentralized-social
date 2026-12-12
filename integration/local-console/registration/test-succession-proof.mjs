// Controlled RPC responses for the disposable portal. The browser suite exercises a mined transfer.
import assert from 'node:assert/strict';
import {Interface, getAddress, id, ZeroAddress} from 'ethers';
import {readTransferState, submitTransfer, verifyTransfer, recoverTransfer} from './succession-proof.mjs';

const abi = new Interface([
  'function authority(uint256) view returns(address,uint256)',
  'function ownerOf(uint256) view returns(address)',
  'function credits(uint256) view returns(uint256)',
  ...['credit','stake','directEarned','stakingEarned'].map(k=>'function '+k+'(uint256) view returns(uint256)'),
  'function transferFrom(address,address,uint256)',
  'event Transfer(address indexed from,address indexed to,uint256 indexed tokenId)'
]);
const address = label => getAddress('0x' + id(label).slice(-40));
const from = address('original'), to = address('recipient'), later = address('subsequent');
const config = {
  endpoint:'http://127.0.0.1:8545', readOnly:false, genesis:id('genesis'),
  registry:address('registry'), actions:{vault:address('vault')}
};
const name = 'nightfall', tokenId = id(name), hash = id('transaction'), anchor = id('mined');
const review = id('review'), parent = id('parent'), future = id('later');
const oldEpoch = '9007199254740993', epoch = '9007199254740994', credit = '10000000000000000000001';
const before = {name, owner:from, epoch:oldEpoch, credit, anchor:review};
const expectedData = abi.encodeFunctionData('transferFrom', [from, to, tokenId]);

function fixture() {
  const position = {blockNumber:'0x3', blockHash:anchor, transactionIndex:'0x1'};
  const parties = {from:from.toLowerCase(), to:config.registry.toLowerCase()};
  const event = {...position, transactionHash:hash, address:config.registry, removed:false,
    ...abi.encodeEventLog('Transfer', [from, to, tokenId])};
  const state = {
    chain:'0x539', genesis:config.genesis, account:from.toLowerCase(), sent:[], head:parent,
    tx:{...position, ...parties, hash, input:expectedData, value:'0x0', chainId:'0x539'},
    receipt:{...position, ...parties, status:'0x1', transactionHash:hash, logs:[event]},
    block:{hash:anchor, number:'0x3', parentHash:parent, transactions:[id('other'), hash]},
    blocks:{
      [review]:{owner:from, epoch:oldEpoch, credit}, [parent]:{owner:from, epoch:oldEpoch, credit},
      [anchor]:{owner:to, epoch, credit}, [future]:{owner:later, epoch:'9007199254740995', credit:'0'}
    }
  };
  let reads = 0;
  state.request = async (method, params) => {
    const [key, pin] = params;
    switch (method) {
      case 'eth_chainId': return state.chain;
      case 'eth_accounts': return [state.account];
      case 'eth_getBlockByNumber':
        assert.equal(pin, false);
        if (key === '0x0') return {hash:state.genesis};
        if (key === 'latest') return {hash:state.head, number:state.height ?? '0x3'};
        assert.equal(key, '0x3');
        return reads++ && state.reorg ? {...state.block, hash:id('replacement')} : state.block;
      case 'eth_call': {
        assert.deepEqual(pin, {blockHash:pin.blockHash, requireCanonical:true});
        const {owner, epoch, credit, tokenOwner} = state.blocks[pin.blockHash];
        const {name:fn, args} = abi.parseTransaction(key);
        assert.equal(args[0], BigInt(tokenId));
        const money=['credit','stake','directEarned','stakingEarned'].includes(fn);
        assert.equal(key.to, money ? address('ledger') : fn === 'credits' ? config.actions.vault : config.registry);
        if(money)return abi.encodeFunctionResult(fn,[state.blocks[pin.blockHash][fn]]);
        return abi.encodeFunctionResult(fn, fn === 'authority' ? [owner, epoch] :
          fn === 'ownerOf' ? [tokenOwner ?? owner] : [credit]);
      }
      case 'eth_sendTransaction': state.sent.push(key); return hash;
      case 'eth_getLogs': state.query = key; return state.hints ?? [event];
      case 'eth_getTransactionByHash': assert.equal(key, hash); return state.tx;
      case 'eth_getTransactionReceipt': assert.equal(key, hash); return state.receipt;
      default: assert.fail('Unexpected request ' + method);
    }
  };
  return state;
}

const live = fixture();
const fundedConfig={...config,actions:{...config.actions,funded:address('ledger')}};
const extra={stake:'195000000000000000001',directEarned:'229000000000000000023',stakingEarned:'17000000000000000002'};
const fundedReview={...before,...extra};
function fundedFixture(){
  const state=fixture();
  for(const record of Object.values(state.blocks))Object.assign(record,extra);
  return state;
}
const handoff=fundedFixture();
assert.deepEqual(await readTransferState(handoff.request,fundedConfig,name,review),fundedReview);
assert.equal(await submitTransfer(handoff.request,fundedConfig,fundedReview,to),hash);
assert.deepEqual(await verifyTransfer(handoff.request,fundedConfig,fundedReview,to,hash),
  {name,from,to,oldEpoch,epoch,hash,anchor,credit,...extra});
for(const field of ['credit',...Object.keys(extra)]){
  const state=fundedFixture();
  state.blocks[parent][field]='0';
  await assert.rejects(submitTransfer(state.request,fundedConfig,fundedReview,to),/transfer review/);
  assert.equal(state.sent.length,0);
  const mined=fundedFixture();
  mined.blocks[anchor][field]='0';
  await assert.rejects(verifyTransfer(mined.request,fundedConfig,fundedReview,to,hash),/Recipient/);
}
assert.deepEqual(await readTransferState(live.request, config, name), {...before, anchor:parent});
assert.deepEqual(await readTransferState(live.request, config, name, review), before);
assert.equal(await submitTransfer(live.request, config, before, to.toLowerCase()), hash);
assert.deepEqual(live.sent, [{from, to:config.registry, data:expectedData, chainId:'0x539'}]);
const proof = state => verifyTransfer(state.request, config, before, to, hash);
live.head = future;
assert.deepEqual(await proof(live), {name, from, to, oldEpoch, epoch, hash, anchor, credit});
assert.equal((await readTransferState(live.request, config, name)).owner, later);
const pending = fixture();
pending.receipt = null;
assert.equal(await proof(pending), null);
assert.equal(pending.sent.length, 0);

const resume = s => recoverTransfer(s.request, config, before, to);
const interrupted = fixture();
interrupted.head = anchor;
assert.deepEqual(await resume(interrupted), {name, from, to, oldEpoch, epoch, hash, anchor, credit});
assert.deepEqual(interrupted.query, {address:config.registry, fromBlock:'0x0', toBlock:'0x3',
  topics:abi.encodeEventLog('Transfer', [from, to, tokenId]).topics});
assert.deepEqual(interrupted.sent, []);
const old = fixture();
old.height = '0x12d';
old.hints = [];
assert.equal(await resume(old), null);
assert.equal(old.query.fromBlock, '0x2e');
assert.equal(old.query.toBlock, old.height);
old.hints = [{transactionHash:hash, removed:true}];
assert.equal(await resume(old), null);
assert.deepEqual(old.sent, []);
for (const change of [
  s => s.receipt.status = '0x0', s => s.tx.input += '00',
  s => s.blocks[review].epoch = '1', s => s.blocks[anchor].owner = later,
  s => s.receipt.logs[0].topics[3] = id('different'), s => s.reorg = true
]) {
  const s = fixture();
  change(s);
  await assert.rejects(resume(s), /receipt|transaction|event|Ownership|authority|Recipient|Transfer block/, String(change));
  assert.deepEqual(s.sent, []);
}
console.log('PASS wallet interruption, exact topic filter, bounded search, canonical receipts and read-only retry.');

const readonly = fixture();
await assert.rejects(submitTransfer(readonly.request, {...config, readOnly:true}, before, to), /read-only/);
await assert.rejects(submitTransfer(readonly.request, {...config, endpoint:'https://example.com'}, before, to), /local runtime/);
for (const invalid of [ZeroAddress, from]) {
  await assert.rejects(submitTransfer(readonly.request, config, before, invalid), /recipient/);
}
assert.equal(readonly.sent.length, 0);
for (const change of [
  s => s.chain = '0x1', s => s.genesis = id('wrong'), s => s.account = to,
  s => s.blocks[review].owner = later, s => s.blocks[parent].epoch = epoch,
  s => s.blocks[parent].owner = later, s => s.blocks[parent].tokenOwner = later,
  s => s.blocks[parent].credit = '0', s => s.blocks[parent].epoch = '0'
]) {
  const s = fixture();
  change(s);
  await assert.rejects(submitTransfer(s.request, config, before, to), /chain|owner|Ownership|authority/, String(change));
  assert.equal(s.sent.length, 0);
}

for (const change of [
  s => s.receipt.status = '0x0', s => s.receipt.transactionHash = id('wrong'),
  s => s.receipt.to = later, s => s.receipt.from = later, s => s.tx.hash = id('wrong'),
  s => s.tx.input += '00', s => s.tx.from = later, s => s.tx.to = later,
  s => s.tx.chainId = '0x1', s => s.tx.value = '0x1', s => s.tx.blockHash = future,
  s => s.block.transactions.reverse(), s => s.receipt.logs.push(s.receipt.logs[0]),
  s => s.receipt.logs[0].topics[2] = id('wrong'), s => s.receipt.logs[0].topics[3] = id('different'),
  s => s.receipt.logs[0].data = '0x00', s => s.receipt.logs[0].transactionHash = id('wrong'),
  s => s.receipt.logs[0].removed = true, s => s.receipt.logs[0].address = later,
  s => s.blocks[parent].epoch = '1', s => s.blocks[parent].owner = later,
  s => s.blocks[parent].credit = '0', s => s.blocks[anchor].credit = '0',
  s => s.blocks[anchor].owner = later, s => s.blocks[anchor].tokenOwner = later,
  s => s.blocks[anchor].epoch = oldEpoch, s => s.blocks[anchor].epoch = '9007199254740995',
  s => s.reorg = true
]) {
  const s = fixture();
  change(s);
  await assert.rejects(proof(s), /receipt|transaction|event|Ownership|authority|Recipient/, String(change));
  assert.equal(s.sent.length, 0);
}
console.log('Username transfer review, pending receipt, canonical handoff and subsequent ownership checks passed.');
