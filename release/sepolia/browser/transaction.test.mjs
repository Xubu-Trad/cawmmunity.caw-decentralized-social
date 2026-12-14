// Synthetic, signed chain-1337 blocks. This exercises the browser's actual
// inclusion bundle offline. It makes no execution or public finality claim.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import test from 'node:test';
import {Wallet, concat, encodeRlp, id, keccak256, toBeHex, toQuantity} from 'ethers';
import {encodeHeader} from '../../../integration/local-console/registration/single-post-proof.mjs';
import {capsuleEnvelopeRoot, computedBloom} from '../../../integration/local-console/registration/verify-post-capsule.mjs';
import {transactionBundle} from './build.mjs';

async function load(local) {
  const bundle = await transactionBundle(local);
  return import('data:text/javascript;base64,' + Buffer.from(bundle).toString('base64'));
}
const {inclusion, reviewTransaction} = await load(true);
test('local and public transaction modules match the review bytes',async()=>{
  for(const [local,digest] of [
    [true,'94d8382865b3c4aad44820e2639e0c1bf0b54748f2fe64410b17da3a00f8beeb'],
    [false,'e48f984c46277843261008747bc6c1e8dca25893c5c51093291e87033d30674f']
  ]){
    assert.equal(createHash('sha256').update(await transactionBundle(local)).digest('hex'),digest);
  }
});
const zero = length => '0x' + '00'.repeat(length);
const emptyTrie = keccak256(encodeRlp('0x'));
const wallet = new Wallet(id('CAW public offline test only'));
const addresses = ['0x'+'11'.repeat(20), '0x'+'22'.repeat(20)];

function header(height, previous, roots = {}) {
  const fields = {
    parentHash:previous, sha3Uncles:keccak256(encodeRlp([])), miner:zero(20),
    stateRoot:id('state '+height), transactionsRoot:emptyTrie, receiptsRoot:emptyTrie,
    logsBloom:zero(256), difficulty:'0x0', number:toQuantity(height), gasLimit:'0x1c9c380',
    gasUsed:'0x0', timestamp:toQuantity(1700000000 + height*12), extraData:'0x',
    mixHash:id('mix '+height), nonce:zero(8), baseFeePerGas:'0x1', withdrawalsRoot:emptyTrie,
    blobGasUsed:'0x0', excessBlobGas:'0x0', parentBeaconBlockRoot:id('beacon '+height),
    ...roots
  };
  const numbers = new Set(['difficulty','number','gasLimit','gasUsed','timestamp',
    'baseFeePerGas','blobGasUsed','excessBlobGas']);
  const bytes = encodeRlp(Object.entries(fields).map(([key,v]) =>
    numbers.has(key) ? (BigInt(v) ? toBeHex(v) : '0x') : v));
  const block = {...fields, hash:keccak256(bytes)};
  assert.equal(encodeHeader(block), bytes);
  return block;
}

async function sample({chainId = 1337, parentHeight = 8, reverted = false, receiptType = 2} = {}) {
  const raw = await Promise.all(addresses.map((to,i) => wallet.signTransaction({
    to, chainId, nonce:i, gasLimit:80000, data:i ? '0x1234' : '0xabcd',
    ...(i ? {type:2,maxFeePerGas:5,maxPriorityFeePerGas:1} : {type:0,gasPrice:3})
  })));
  const hashes = raw.map(keccak256);
  const encoded = [];
  const receipts = addresses.map((address,i) => {
    const type = i ? receiptType : 0, success = !i || !reverted;
    const logs = success ? [[address,[id('Sample(uint256)')],toBeHex(i,32)]] : [];
    const logsBloom = toBeHex(computedBloom(logs),256);
    const gas = 30000*(i+1);
    const body = encodeRlp([success?'0x01':'0x',toBeHex(gas),logsBloom,logs]);
    encoded.push(type ? concat([toBeHex(type),body]) : body);
    return {type:toQuantity(type), status:success?'0x1':'0x0', transactionHash:hashes[i],
      transactionIndex:toQuantity(i), cumulativeGasUsed:toQuantity(gas), logsBloom,
      logs:logs.map(([address,topics,data])=>({address,topics,data}))};
  });
  const parent = header(parentHeight,id('ancestor'));
  const block = header(9,parent.hash,{
    transactionsRoot:capsuleEnvelopeRoot(raw), receiptsRoot:capsuleEnvelopeRoot(encoded),
    gasUsed:toQuantity(60000), logsBloom:toBeHex(BigInt(receipts[0].logsBloom)|BigInt(receipts[1].logsBloom),256)
  });
  block.transactions = [...hashes];
  for (const r of receipts) Object.assign(r,{blockHash:block.hash,blockNumber:block.number});
  const fixture = {block,parent,raw,receipts,hashes,chain:'0x539',canonical:block.hash};
  const rpc = async (method,[key]) => {
    switch(method) {
      case 'eth_chainId': return fixture.chain;
      case 'eth_getBlockByHash': return key===block.hash ? block : key===block.parentHash ? parent : null;
      case 'eth_getBlockByNumber': return key===block.number ? {hash:fixture.canonical} : null;
      case 'eth_getRawTransactionByHash': return raw[hashes.indexOf(key)];
      case 'eth_getTransactionReceipt': return receipts[hashes.indexOf(key)];
      default: throw Error('Unexpected method '+method);
    }
  };
  fixture.input = {rpc,txHash:hashes[1],blockHash:block.hash};
  return fixture;
}

test('the browser reads both a signed legacy transaction and a typed transaction at index one', async () => {
  const {block,parent,input,receipts,hashes} = await sample();
  for (const i of [1,0]) {
    const execution = await inclusion({...input,txHash:hashes[i]});
    assert.deepEqual(execution.Selected,{
      transactionHash:hashes[i],transactionIndex:toQuantity(i),blockHash:block.hash,
      blockNumber:block.number,status:'0x1',logs:receipts[i].logs
    });
    assert.equal(execution.Transactions,2);
    assert.equal(execution.Block,9);
    assert.equal(execution.Hash,block.hash);
    assert.equal(execution.StateRoot,block.stateRoot);
    assert.equal(execution.ParentHash,parent.hash);
    assert.equal(execution.ParentState,parent.stateRoot);
    assert.deepEqual(execution.OtherEmitters,[addresses[1-i]]);
    assert.equal(execution.sender,wallet.address);
    assert.equal(execution.to,addresses[i]);
    assert.equal(execution.data,i?'0x1234':'0xabcd');
    assert.equal(execution.value,0n);
  }
});

for (const [description,change,error,options] of [
  ['invalid selection', f=>f.input.txHash='0x01', /Invalid transaction hash/],
  ['unrelated signed hash', f=>f.input.txHash=id('other'), /Missing transaction/],
  ['wrong block hash', f=>f.input.blockHash=id('fork'), /Missing block/],
  ['substituted raw transaction', f=>f.raw[1]=f.raw[0], /Block entry mismatch/],
  ['different receipt position', f=>f.receipts[1].transactionIndex='0x0', /Block entry mismatch/],
  ['changed selected event', f=>f.receipts[1].logs[0].data='0x12', /Inclusion root mismatch/],
  ['changed sibling event', f=>f.receipts[0].logs[0].data='0x34', /Inclusion root mismatch/],
  ['changed sibling status', f=>f.receipts[0].status='0x0', /Inclusion root mismatch/],
  ['repeated transaction hash', f=>f.block.transactions[0]=f.hashes[1], /Unsupported block/],
  ['moved parent', f=>f.parent.hash=id('fork'), /Missing block/],
  ['changed parent state', f=>f.parent.stateRoot=id('wrong'), /Header mismatch/],
  ['changed post-state', f=>f.block.stateRoot=id('wrong'), /Header mismatch/],
  ['different canonical tip', f=>f.canonical=id('stale'), /Block changed/],
  ['different network', f=>f.chain='0x1', /Network changed/],
  ['signed on another chain', null, /Signature or chain mismatch/, {chainId:1}],
  ['properly committed revert', null, /Transaction reverted/, {reverted:true}],
  ['properly committed wrong receipt type', null, /Receipt type/, {receiptType:1}],
  ['nonadjacent parent', null, /Parent height/, {parentHeight:7}]
]) {
  test('rejects '+description, async () => {
    const fixture = await sample(options);
    change?.(fixture);
    await assert.rejects(inclusion(fixture.input), error);
  });
}

test('local receipt cannot confirm a different reviewed call', async () => {
  const {input} = await sample();
  const {contracts} = JSON.parse(readFileSync(new URL(
    '../../../integration/local-console/registration/disposable-runtime.json',import.meta.url)));
  const config = {registry:contracts.registry.address,token:contracts.token.address,
    actions:{funded:'0x9A676e781A523b5d0C0e43731313A708CB607508'},genesis:id('genesis')};
  const rpc = async (method,args) => method==='eth_getBlockByNumber' && args[0]==='0x0'
    ? {hash:config.genesis} : input.rpc(method,args);
  const expected = {sender:wallet.address,to:addresses[1],data:'0x1234'};
  for (const patch of [{data:'0x1235'},{sender:addresses[0]},{to:addresses[0]}]) {
    await assert.rejects(reviewTransaction({...input,rpc,names:['nightjar'],config,
      expected:{...expected,...patch}}),/Signed call differs from review/);
  }
});
