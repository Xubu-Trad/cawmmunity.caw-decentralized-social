// Optional historical replay of a saved Sepolia observation. No network or
// signer. The wall clock is fixed inside this test only, never in the worker.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import test from 'node:test';
import {concat, decodeRlp, encodeRlp, keccak256, toBeHex, toQuantity} from 'ethers';
import {transactionBundle} from './build.mjs';

const directory = process.env.CAW_RECORDED_BLOCK;
const root = '0xcb039f9f97e8da8b189d6640c936936c81e97c5d69f0adff6a3045664c646990';
const blockHash = '0xdc1cbfea6d8a45809ba775d0f6f3180018ff1d74c60212f1095e7b0caf3c0ef5';
const txHash = '0x8fb2d522842ac266882d5c2928ef05fafe9679f21158c8cfc27a9f588309b430';
const failedHash = '0xfeddbed75e044d67f39d8bdb6e3b29152642aee2a0030db831fdbde28b4aa66b';

// Reconstruct the signed execution envelopes, excluding RPC metadata and
// sidecars. Integer fields use minimal big-endian RLP, including r and s.
const integer = value => BigInt(value) === 0n ? '0x' : toBeHex(value);
function transactionBytes(tx) {
  const kind = Number(tx.type);
  const body = [integer(tx.gas),tx.to ?? '0x',integer(tx.value),tx.input];
  const signature = [integer(tx.r),integer(tx.s)];
  if (kind === 0) {
    return encodeRlp([integer(tx.nonce),integer(tx.gasPrice),...body,integer(tx.v),...signature]);
  }
  assert.ok([2,3,4].includes(kind), 'Unexpected recorded transaction type');
  const fields = [integer(tx.chainId),integer(tx.nonce),integer(tx.maxPriorityFeePerGas),
    integer(tx.maxFeePerGas),...body,tx.accessList.map(a=>[a.address,a.storageKeys])];
  if (kind === 3) fields.push(integer(tx.maxFeePerBlobGas),tx.blobVersionedHashes);
  if (kind === 4) fields.push(tx.authorizationList.map(a=>[
    integer(a.chainId),a.address,integer(a.nonce),integer(a.yParity),integer(a.r),integer(a.s)
  ]));
  return concat([toBeHex(kind),encodeRlp([...fields,integer(tx.yParity),...signature])]);
}

function parentHeader(bytes) {
  const fields = decodeRlp(bytes);
  const keys = ['parentHash','sha3Uncles','miner','stateRoot','transactionsRoot','receiptsRoot',
    'logsBloom','difficulty','number','gasLimit','gasUsed','timestamp','extraData','mixHash','nonce',
    'baseFeePerGas','withdrawalsRoot','blobGasUsed','excessBlobGas','parentBeaconBlockRoot',
    'requestsHash','blockAccessListHash','slotNumber'];
  assert.equal(fields.length,keys.length);
  assert.equal(encodeRlp(fields),bytes);
  const quantities = new Set([7,8,9,10,11,15,17,18,22]);
  const parent = {hash:keccak256(bytes)};
  fields.forEach((v,i) => parent[keys[i]] = quantities.has(i) ? toQuantity(v==='0x' ? 0 : v) : v);
  return parent;
}

test('public browser bundle verifies a historical finalized Sepolia receipt at observation time',
  {skip:directory ? false : 'Set CAW_RECORDED_BLOCK to the saved block 12332195 observation'},async t => {
    const read = name => JSON.parse(readFileSync(join(directory,name+'.json'),'utf8'));
    const proof = read('finality'), block = read('block'), receipts = read('receipts');
    const parent = parentHeader(read('witness').headers[0]);
    assert.equal(block.hash,blockHash);
    assert.equal(parent.hash,block.parentHash);
    assert.equal(proof.execution.hash,blockHash);
    assert.equal(proof.at,1797205661);
    assert.equal(block.transactions.length,105);
    assert.equal(receipts.length,105);
    const raw = new Map(), byHash = new Map();
    for (const [i,tx] of block.transactions.entries()) {
      const bytes = transactionBytes(tx);
      assert.equal(keccak256(bytes),tx.hash,'Signed transaction at index '+i);
      assert.equal(receipts[i].transactionHash,tx.hash);
      raw.set(tx.hash,bytes);
      byHash.set(tx.hash,receipts[i]);
    }
    assert.equal(raw.size,105);
    const header = {...block,transactions:block.transactions.map(tx=>tx.hash)};
    const rpc = async (method,[key]) => {
      switch (method) {
        case 'eth_chainId': return '0xaa36a7';
        case 'eth_getBlockByHash': return key===blockHash ? header : key===parent.hash ? parent : null;
        case 'eth_getBlockByNumber': return key===header.number ? header : null;
        case 'eth_getRawTransactionByHash': return raw.get(key);
        case 'eth_getTransactionReceipt': return byHash.get(key);
        default: throw Error('Unexpected method '+method);
      }
    };
    const bundle = await transactionBundle(false);
    const {verifyFinalizedReceipt} = await import('data:text/javascript;base64,'+Buffer.from(bundle).toString('base64'));
    t.mock.timers.enable({apis:['Date'],now:proof.at*1000});
    const args = {rpc,root,proof,txHash,blockHash};
    const result = await verifyFinalizedReceipt(args);
    assert.equal(result.Hash,blockHash);
    assert.equal(result.Block,12332195);
    assert.equal(result.Transactions,105);
    assert.equal(result.ParentHash,parent.hash);
    assert.equal(result.ParentState,parent.stateRoot);
    assert.equal(result.StateRoot,block.stateRoot);
    assert.deepEqual(result.Selected,{transactionHash:txHash,transactionIndex:'0x0',blockNumber:block.number,
      blockHash,status:'0x1',logs:receipts[0].logs.map(({address,topics,data})=>({address,topics,data}))});
    assert.equal(result.Selected.logs.length,3);
    assert.equal(result.executionReplayed,false);
    assert.ok(result.expires > proof.at);

    assert.equal(receipts[82].transactionHash,failedHash);
    assert.equal(receipts[82].status,'0x0');
    await assert.rejects(verifyFinalizedReceipt({...args,txHash:failedHash}),/Transaction reverted/);
    await assert.rejects(verifyFinalizedReceipt({...args,root:parent.hash}),/trusted root/);
    t.mock.timers.setTime((result.expires+1)*1000);
    await assert.rejects(verifyFinalizedReceipt(args),/time window|Checkpoint expired/);
  });
