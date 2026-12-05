import { deepStrictEqual } from 'node:assert';
import { fileURLToPath } from 'node:url';
import { createLocalRpc } from '../local-rpc.mjs';
import { readJsonFile } from '../read-proof-file.mjs';
import { BOUNDED_JSON_LIMITS } from '../../../public/bounded-json.mjs';
import { operatorCheckpoint } from './operator-checkpoint.mjs';
import { captureLocatedPost, verifyLocatedPost } from './locate-archived-post.mjs';

const sample = new URL('./samples/signed-receiver-feed/', import.meta.url);
const originalBlock = '0x81473ce06a2add0ef448b70e2cbca60f0b557eebbde2345fb147ec04e69e2a0d';
const tx = '0xa7145ef7bbc6e88cf0db0824b8e3b635dba8d5834b2865570d5c625c130066d7';
const height = '0x28';

async function verify() {
  const [endpoint, allowedSigners, signer] = process.argv.slice(2);
  if (process.argv.length !== 5 || !allowedSigners || !signer)
    throw Error('Usage: node verify-signed-paid-post.mjs RECEIVER_RPC ALLOWED_SIGNERS SIGNER_ID');
  const rpc = createLocalRpc(endpoint);
  const file = fileURLToPath(new URL('checkpoint.json', sample));
  const checkpoint = await operatorCheckpoint(rpc, height, {file, allowedSigners, signer});
  const archive = readJsonFile(fileURLToPath(new URL('../branch-check/archive.json', sample)), 524288);
  const packet = readJsonFile(fileURLToPath(new URL('located.json', sample)), BOUNDED_JSON_LIMITS.maxBytes);
  const check = evidence => verifyLocatedPost(archive, originalBlock, tx, checkpoint.hash, evidence);
  const saved = check(packet);
  if (saved.located?.status !== 'included' || saved.located.checkpointHeight !== height)
    throw Error('Package does not prove the selected paid post at the signed height.');
  const fresh = check(await captureLocatedPost(rpc, archive, originalBlock, tx, height));
  if (fresh.located?.status !== 'included') throw Error('Receiver could not locate the paid post.');
  deepStrictEqual(fresh, saved, 'Receiver post or settlement differs from the packaged proof.');
  return {checkpoint, transaction:tx, block:fresh.located.blockHash, username:fresh.post.name,
    body:fresh.post.body, fee:fresh.post.fee, credits:fresh.post.credits};
}

verify().then(result => console.log(JSON.stringify(result, null, 2))).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
