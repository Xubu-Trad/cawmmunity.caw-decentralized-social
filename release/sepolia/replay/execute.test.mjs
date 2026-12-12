import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import {authenticate,bodyRoot,compareBlocks} from './execute.mjs';

const {Transaction,decodeRlp,keccak256,encodeRlp,toQuantity,ZeroAddress} =
  createRequire(new URL('../../../integration/local-console/package.json',import.meta.url))('ethers');
const packet = JSON.parse(readFileSync(new URL('../mixed-post.local.json',import.meta.url)));
const header = decodeRlp(packet.headers.at(-1));
const entry = packet.transactions[1];
const tx = Transaction.from(entry);
const rc = {from:tx.from,to:tx.to,type:toQuantity(tx.type),status:'0x1'};

test('transaction and receipt commitments use their own trie at the same index',()=>{
  assert.equal(bodyRoot(packet.transactions),header[4]);
  assert.equal(bodyRoot(packet.receipts),header[5]);
  assert.notEqual(bodyRoot(packet.transactions.toReversed()),header[4]);
  assert.notEqual(bodyRoot(packet.receipts.slice(1)),header[5]);
  assert.equal(bodyRoot([entry]),keccak256(encodeRlp(['0x2080',entry])));
  assert.throws(()=>bodyRoot([]),/body bound/);
  assert.throws(()=>bodyRoot(Array(33).fill(entry)),/body bound/);
});

test('signed raw hashes and receipt labels are checked before re-execution',()=>{
  assert.equal(authenticate(entry,tx.hash,rc),tx.from);
  assert.equal(authenticate(entry,tx.hash,{...rc,status:'0x0'}),tx.from);
  assert.throws(()=>authenticate(entry,header[4],rc),/hash of raw/);
  assert.throws(()=>authenticate(tx.unsignedSerialized,tx.unsignedHash,rc),/signed local/);
  for(const [k,v] of Object.entries({from:ZeroAddress,to:ZeroAddress,type:'0x1',status:'0x2'}))
    assert.throws(()=>authenticate(entry,tx.hash,{...rc,[k]:v}),/receipt/);
});

const original = {number:24,header:packet.headers.at(-1),hash:keccak256(packet.headers.at(-1)),
  stateRoot:header[3],transactionsRoot:header[4],receiptsRoot:header[5],
  entries:packet.transactions.map((raw,i)=>{
    const signed = Transaction.from(raw);
    return {txBytes:raw,hash:signed.hash,receipt:packet.receipts[i],signer:signed.from,status:'0x1'};
  })};
test('all entries, including both neighbors, are compared',()=>{
  compareBlocks(original,structuredClone(original));
  const partial=structuredClone(original);
  partial.entries.pop();
  assert.throws(()=>compareBlocks(original,partial),/entry count/);
  for(const field of ['hash','txBytes','receipt','signer','status']){
    for(let i=0;i<3;i++){
      const modified=structuredClone(original);
      modified.entries[i][field] = '0x0';
      assert.throws(()=>compareBlocks(original,modified),/replay mismatch/);
    }
  }
});
for(const field of ['number','stateRoot','transactionsRoot','receiptsRoot','header','hash']){
  test('different '+field+' prevents replay acceptance',()=>{
    assert.throws(()=>compareBlocks(original,{...original,[field]:'0x0'}),/replay mismatch/);
  });
}
