import assert from 'node:assert/strict';
import test from 'node:test';
import {checkPublicationAncestor} from './publication-ancestor.mjs';

const recaw = {blockNumber: 5, blockHash: 'head'};
const original = {blockNumber: 3, blockHash: 'post'};
const headers = {
  head: {hash: 'head', number: 5, parentHash: 'middle'},
  middle: {hash: 'middle', number: 4, parentHash: 'post'}
};
const read = async hash => headers[hash];

test('accepts the original on the selected branch', async () => {
  await checkPublicationAncestor(recaw, original, read);
});
test('rejects another block at the original height', async () => {
  await assert.rejects(checkPublicationAncestor(recaw, {...original, blockHash: 'other'}, read), /different branch/);
});
test('rejects missing or out-of-order ancestors', async () => {
  for (const middle of [null, {...headers.middle, number: 3}, {...headers.middle, hash: 'other'}]) {
    await assert.rejects(checkPublicationAncestor(recaw, original, hash => hash === 'middle' ? middle : read(hash)), /Incomplete/);
  }
});
test('rejects an original at or after the reCAW height', async () => {
  for (const blockNumber of [5, 6]) {
    await assert.rejects(checkPublicationAncestor(recaw, {...original, blockNumber}, read), /must precede/);
  }
});
