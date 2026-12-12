// Local Node builder. The chain verifies two short paths, not this RPC's labels.
import {Buffer} from 'node:buffer';
import {decodeRlp, encodeRlp, keccak256, toBeHex} from 'ethers';
import {orderedEnvelopeRoot} from '../../../reference/ethereum-block-transactions.mjs';
import {encodeHeader, readBlockEntry} from './single-post-proof.mjs';

function pathProof(entries, index, expectedRoot) {
  // Reuse the reference trie implementation and retain authenticated nodes.
  // Exclude the terminal leaf from calldata. PaidLikes reconstructs it.
  const nodes = new Map();
  const root = orderedEnvelopeRoot(entries.map(raw => Buffer.from(raw.slice(2), 'hex')), node => {
    const digest = keccak256(node);
    nodes.set(digest, node);
    return Buffer.from(digest.slice(2), 'hex');
  });
  if (root !== expectedRoot) throw Error('Envelope root disagrees with block header.');
  const key = encodeRlp(index === 0 ? '0x' : toBeHex(index)).slice(2);
  const proof = [];
  let child = root, cursor = 0;
  while (nodes.has(child)) {
    const raw = nodes.get(child);
    const row = decodeRlp(raw);
    if (row.length === 17) {
      child = row[parseInt(key[cursor++], 16)];
    } else {
      const flag = parseInt(row[0][2], 16);
      const digits = row[0].slice(flag & 1 ? 3 : 4);
      if (!key.startsWith(digits, cursor)) throw Error('Unexpected trie path.');
      cursor += digits.length;
      if (flag & 2) {
        if (cursor !== key.length || row[1] !== entries[index]) throw Error('Unexpected leaf.');
        return proof;
      }
      child = row[1];
    }
    proof.push('0x' + raw.toString('hex'));
    if (proof.length > key.length) throw Error('Unexpected trie depth.');
  }
  throw Error('Missing trie node.');
}

// Both roots cover every transaction in its original position. This is an
// inclusion check, not a signature audit, consensus or finality service.
export async function multiPostProof(rpc, post, latest) {
  const block = await rpc('eth_getBlockByHash', [post.blockHash, false]);
  if (!block || block.hash !== post.blockHash) throw Error('Unknown post block.');
  const age = BigInt(latest) - BigInt(block.number);
  if (age < 0n || age >= 256n) throw Error('Post outside recent BLOCKHASH window.');
  const hashes = block.transactions;
  if (!Array.isArray(hashes) || hashes.length < 2 || hashes.length > 4096 ||
      new Set(hashes).size !== hashes.length) throw Error('Expected 2–4096 distinct transactions.');
  const index = hashes.indexOf(post.hash);
  if (index < 0) throw Error('Post missing from block.');
  const header = encodeHeader(block);
  let bytes = 0;
  const txs = [], receipts = [];
  for (let i = 0; i < hashes.length; i += 8) {
    const batch = await Promise.all(hashes.slice(i, i + 8).map((_, j) => readBlockEntry(rpc, block, i + j)));
    for (const {txBytes, receipt} of batch) {
      bytes += (txBytes.length + receipt.length - 4) / 2;
      if (bytes > 8 * 1024 * 1024) throw Error('Block proof inputs exceed 8 MiB.');
      txs.push(txBytes);
      receipts.push(receipt);
    }
  }
  if (txs[index].length > 2 + 2 * 65520 || receipts[index].length > 2 + 2 * 65520)
    throw Error('Selected envelope exceeds the local proof limit.');
  const txProof = pathProof(txs, index, block.transactionsRoot);
  const receiptProof = pathProof(receipts, index, block.receiptsRoot);
  const canonical = await rpc('eth_getBlockByNumber', [block.number, false]);
  if (canonical?.hash !== post.blockHash) throw Error('Post block changed during capture.');
  return {height: block.number, header, txBytes: txs[index], receipt: receipts[index],
    index, txProof, receiptProof};
}
