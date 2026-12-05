import {pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createLocalRpc} from '../local-rpc.mjs';
import {encodeHeader} from './single-post-proof.mjs';

const domain = 'caw-feed-checkpoint-v1';
const [mode, endpoint, height, file, allowedSigners, signer] = process.argv.slice(2);

async function run() {
  if (!((mode === 'capture' && process.argv.length === 5) ||
        (mode === 'verify' && process.argv.length === 8))) {
    throw Error('Use capture RPC HEIGHT or verify RPC HEIGHT FILE ALLOWED_SIGNERS SIGNER_ID.');
  }
  const pin = await operatorCheckpoint(createLocalRpc(endpoint), height,
    mode === 'verify' ? {file, allowedSigners, signer} : null);
  process.stdout.write(JSON.stringify(pin) + '\n');
}

export async function operatorCheckpoint(rpc, height, trust) {
  if (!/^0x(?:0|[1-9a-f][0-9a-f]{0,2})$/.test(height)) throw Error('Expected a portal height in hex (0x0–0xfff).');
  let statement;
  if (trust) {
    const {file, allowedSigners, signer} = trust;
    statement = readFileSync(file);
    const signature = spawnSync('ssh-keygen',
      ['-Y', 'verify', '-f', allowedSigners, '-I', signer, '-n', domain, '-s', file + '.sig'],
      {input: statement, timeout: 10000});
    if (signature.error) throw signature.error;
    if (signature.status !== 0) throw Error('Checkpoint signature did not verify for the selected identity.');
  }
  async function header(number) {
    const block = await rpc('eth_getBlockByNumber', [number, false]);
    if (!block || block.number !== number || !/^0x[0-9a-f]{64}$/.test(block.hash)) {
      throw Error('Requested block is unavailable or its height disagrees.');
    }
    encodeHeader(block);
    return block.hash;
  }
  const chainId = await rpc('eth_chainId', []);
  if (chainId !== '0x539') throw Error('Expected the disposable portal chain (1337).');
  const genesis = await header('0x0');
  const hash = await header(height);
  const bytes = Buffer.from(JSON.stringify({domain, chainId, genesis, height, hash}) + '\n');
  if (statement && !bytes.equals(statement)) throw Error('Signed checkpoint disagrees with the selected local chain or height.');
  return JSON.parse(bytes);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) run().catch(error => { console.error(error.message); process.exitCode = 1; });
