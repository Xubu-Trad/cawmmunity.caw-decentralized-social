import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {captureMixedPost} from './capture-mixed-post.mjs';
import {verifyMixedPost} from './verify-mixed-post.mjs';

const packet = readFileSync(new URL('mixed-post.local.json', import.meta.url), 'utf8');
const pins = readFileSync(new URL('mixed-post-pins.local.json', import.meta.url), 'utf8');
const sha = data => createHash('sha256').update(data).digest('hex');
const flip = hex => hex.slice(0, -1) + (hex.endsWith('0') ? '1' : '0');

test('retained checkpoint covers the signed publication and exact proportional tCAW settlement', () => {
  assert.equal(sha(packet), '85f2e2b4a50440b062079b851743ba3dad31018d8ef9621c24ffc7fae2b8eddc');
  assert.equal(sha(pins), '070951c118b153cd1b9dad291bbefe4b31e67f5fdf725f4a3d7ed26c5c32704e');
  const result = verifyMixedPost(packet, pins);
  assert.equal(result.publicSepolia, 'NOT RUN');
  assert.equal(result.executionReplayed, false);
  assert.equal(result.consensusVerified, false);
  assert.deepEqual([result.postBlock, result.checkpointBlock, result.headerCount], [24, 132, 109]);
  assert.deepEqual([result.index, result.transactionCount], [1, 3]);
  assert.equal(result.author, '0x85AaA48135340732F1cCDAf9fb784C545a834EFE');
  assert.equal(result.name, 'inkfeath');
  assert.equal(result.body, 'The bell rings at dusk.');
  assert.equal(result.feeRaw, '5000000000000000000000');
  assert.deepEqual(result.credits, [
    {staker:'0xD283Ba05aCf12cA3Af1bCBF3b0f23dD33783252e',
      weightRaw:'1000000000000000000', paidRaw:'1666666666666666666666'},
    {staker:'0x44898a2E8B610FB4D61586452B48665a1c408F19',
      weightRaw:'2000000000000000000', paidRaw:'3333333333333333333334'}
  ]);
});

for (const [name, modify, pattern] of [
  ['wrong chain', (_, p) => p.chainId = 1337, /chain or hash pin/],
  ['wrong checkpoint hash', (_, p) => p.checkpointHash = flip(p.checkpointHash), /checkpoint or parent hash/],
  ['wrong pinned height', (_, p) => p.checkpointBlock++, /contiguous/],
  ['changed ancestor', e => e.headers[17] = flip(e.headers[17]), /checkpoint or parent hash/],
  ['missing ancestor', e => e.headers.splice(80, 1), /contiguous/],
  ['repeated ancestor', e => e.headers[9] = e.headers[8], /checkpoint or parent hash/],
  ['wrong post block', (_, p) => p.postBlockHash = flip(p.postBlockHash), /post block/],
  ['unrelated post', (_, p) => p.postHash = flip(p.postHash), /transaction absent/],
  ['changed token', (_, p) => p.token = '0x' + '11'.repeat(20), /unexpected Transfer log/],
  ['changed publisher', (_, p) => p.publisher = '0x' + '22'.repeat(20), /target or status/],
  ['an extra packet pin', (e, p) => e.checkpointHash = p.checkpointHash, /unexpected fields/],
  ['missing pin', (_, p) => delete p.token, /unexpected fields/],
  ['missing receipt', e => e.receipts.pop(), /paired bodies/],
  ['missing neighbor', e => { e.transactions.shift(); e.receipts.shift(); }, /transaction root/],
  ['changed adjacent raw transaction', e => e.transactions[0] = flip(e.transactions[0]), /transaction root/],
  ['changed adjacent receipt', e => e.receipts[2] = flip(e.receipts[2]), /receipt root/],
  ['altered publication', e => e.transactions[1] = flip(e.transactions[1]), /transaction root/],
  ['altered publication receipt', e => e.receipts[1] = flip(e.receipts[1]), /receipt root/],
  ['swapped receipts', e => [e.receipts[1], e.receipts[2]] = [e.receipts[2], e.receipts[1]], /receipt root/]
]) {
  test('withholds results for ' + name, () => {
    const e = JSON.parse(packet), p = JSON.parse(pins);
    modify(e, p);
    assert.throws(() => verifyMixedPost(JSON.stringify(e), JSON.stringify(p)), pattern);
  });
}

test('duplicate fields and oversized files fail before verification', () => {
  assert.throws(() => verifyMixedPost(packet, '{"chainId":11155111,' + pins.slice(1)), /DUPLICATE_KEY/);
  assert.throws(() => verifyMixedPost(' '.repeat(524289), pins), /LIMIT/);
});

test('capture declines other networks before reading any block', async () => {
  const calls = [];
  const rpc = async method => { calls.push(method); return '0x539'; };
  await assert.rejects(captureMixedPost(rpc, {scope:'Isolated Anvil', publicSepolia:'NOT RUN',
    chainId:11155111}), /0xaa36a7/);
  assert.deepEqual(calls, ['eth_chainId']);
});
