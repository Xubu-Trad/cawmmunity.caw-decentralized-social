// Test-only export. The caller supplies the provider of its isolated social rehearsal.
// No credentials, log search, state overrides, or public endpoint are needed.
import assert from 'node:assert/strict';
import {encodeHeader, readBlockEntry} from '../../integration/local-console/registration/single-post-proof.mjs';

export async function captureMixedPost(rpc, report) {
  assert.equal(report.scope, 'Isolated Anvil');
  assert.equal(report.publicSepolia, 'NOT RUN');
  assert.equal(report.chainId, 11155111);
  assert.equal(await rpc('eth_chainId', []), '0xaa36a7');
  const {post, transactions, contracts} = report;
  const from = transactions['mixed-1'], tip = transactions.reuse;
  assert.equal(from.hash, post.hash);
  assert.equal(from.blockHash, post.blockHash);
  assert.ok(Number.isSafeInteger(tip.block) && Number.isSafeInteger(from.block) &&
    from.block > 0 && tip.block > from.block && tip.block - from.block < 128);
  const headers = [];
  let block, hash = tip.blockHash;
  for (let height = tip.block; height >= from.block; height--) {
    block = await rpc('eth_getBlockByHash', [hash, false]);
    assert.equal(block?.hash, hash);
    assert.equal(block.number, '0x' + height.toString(16));
    headers.push(encodeHeader(block));
    hash = block.parentHash;
  }
  assert.equal(block.hash, from.blockHash);
  assert.deepEqual(block.transactions, post.transactions);
  assert.ok(block.transactions.length >= 2 && block.transactions.length <= 32);
  assert.equal(block.transactions[post.index], post.hash);
  const entries = await Promise.all(block.transactions.map((_, i) => readBlockEntry(rpc, block, i)));
  for (const selected of [from, tip]) {
    const canonical = await rpc('eth_getBlockByNumber', ['0x' + selected.block.toString(16), false]);
    assert.equal(canonical?.hash, selected.blockHash, 'Selected branch changed during capture');
  }
  const pins = {chainId: report.chainId, token: contracts.TestCaw.address,
    publisher: contracts.StakedNamePosts.address, postHash: post.hash, postBlock: from.block,
    postBlockHash: from.blockHash, checkpointBlock: tip.block, checkpointHash: tip.blockHash};
  const packet = {headers, transactions: entries.map(e => e.txBytes), receipts: entries.map(e => e.receipt)};
  return {pins, packet};
}
