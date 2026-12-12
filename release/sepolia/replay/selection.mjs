// Isolated local chains only. No endpoint, height or hash comes from a post packet.
import {request} from 'node:http';
import {createRequire} from 'node:module';
import {parseBoundedJson} from '../../../public/bounded-json.mjs';
import {encodeHeader} from '../../../integration/local-console/registration/single-post-proof.mjs';
import {verifyMixedPost} from '../verify-mixed-post.mjs';

const {isHexString, ZeroHash} = createRequire(
  new URL('../../../integration/local-console/package.json', import.meta.url))('ethers');
const accepted = new WeakMap();
const chainId = 11155111;
const heightLimit = 256;
const heightHex = n => '0x' + n.toString(16);
const inRange = (n, min, max) => Number.isSafeInteger(n) && n >= min && n <= max;
const hash = h => isHexString(h, 32) && h !== ZeroHash;
function requireMatch(ok, reason) {
  if (!ok) throw Error('Checkpoint rejected: ' + reason);
}

function portOf(source) {
  const match = typeof source?.url === 'string' && /^http:\/\/127\.0\.0\.1:([1-9]\d{0,4})\/?$/.exec(source.url);
  requireMatch(match && Number(match[1]) <= 65535, 'expected numeric loopback URL');
  return Number(match[1]);
}

// Connect to each endpoint ourselves. Ignore caller-supplied RPC callbacks and labels.
function localReader(port, deadline) {
  let serial = 0;
  return async (method, params = []) => {
    const id = ++serial;
    const signal = AbortSignal.any([deadline, AbortSignal.timeout(3000)]);
    const res = await new Promise((resolve, reject) => {
      const req = request({host:'127.0.0.1', port, path:'/', method:'POST', signal,
        headers:{'Content-Type':'application/json'}}, resolve);
      req.on('error', reject);
      req.end(JSON.stringify({jsonrpc:'2.0', id, method, params}));
    });
    try {
      requireMatch(res.statusCode === 200, 'RPC status');
      let size = 0;
      const chunks = [];
      for await (const chunk of res) {
        size += chunk.length;
        requireMatch(size <= 65536, 'RPC size');
        chunks.push(chunk);
      }
      const text = new TextDecoder('utf-8', {fatal:true}).decode(Buffer.concat(chunks));
      const reply = parseBoundedJson(text, 65536);
      requireMatch(reply?.jsonrpc === '2.0' && reply.id === id && !Object.hasOwn(reply, 'error') &&
        Object.hasOwn(reply, 'result'), 'RPC envelope');
      return reply.result;
    } finally {
      if (!res.complete) res.destroy();
    }
  };
}

async function identity(rpc) {
  requireMatch(await rpc('eth_chainId') === heightHex(chainId), 'wrong chain');
  const m = await rpc('anvil_metadata');
  requireMatch(m?.chainId === chainId && m.clientVersion === 'anvil/v1.5.1' &&
    m.forkedNetwork === null && hash(m.instanceId), 'expected isolated Anvil 1.5.1');
  requireMatch(inRange(m.latestBlockNumber, 1, heightLimit) && hash(m.latestBlockHash), 'head bounds');
  return Object.freeze({instanceId:m.instanceId, height:m.latestBlockNumber, hash:m.latestBlockHash});
}

const fields = {parentHash:32, sha3Uncles:32, miner:20, stateRoot:32, transactionsRoot:32,
  receiptsRoot:32, logsBloom:256, mixHash:32, nonce:8, withdrawalsRoot:32, parentBeaconBlockRoot:32};
const numbers = ['difficulty','gasLimit','gasUsed','timestamp','baseFeePerGas','blobGasUsed','excessBlobGas'];
async function readHeader(rpc, height) {
  const number = heightHex(height);
  const b = await rpc('eth_getBlockByNumber', [number, false]);
  requireMatch(b?.number === number && hash(b.hash) && b.requestsHash == null, 'Cancun height or hash');
  requireMatch(Object.entries(fields).every(([k, width]) => isHexString(b[k], width)) &&
    isHexString(b.extraData, true) && b.extraData.length <= 66, 'header fields');
  requireMatch(numbers.every(k => typeof b[k] === 'string' &&
    /^0x(?:0|[1-9a-f][0-9a-f]{0,63})$/.test(b[k])) &&
    BigInt(b.gasUsed) <= BigInt(b.gasLimit), 'header quantities');
  return {hash:b.hash, parent:b.parentHash, raw:encodeHeader(b), timestamp:BigInt(b.timestamp)};
}

async function observe(rpc, head, genesisHash) {
  const blocks = [];
  for (let n = 0; n <= head.height; n++) {
    const b = await readHeader(rpc, n);
    if (n === 0) requireMatch(b.hash === genesisHash && b.parent === ZeroHash, 'genesis');
    else {
      requireMatch(b.parent === blocks[n-1].hash, 'disconnected parent');
      // Local automining can reuse a timestamp.
      requireMatch(b.timestamp >= blocks[n-1].timestamp, 'time reversal');
    }
    blocks.push(b);
  }
  requireMatch(blocks.at(-1).hash === head.hash, 'changed head');
  return blocks;
}

export async function selectCheckpoint({sources, genesisHash, minHeight, depth=2, maxSkew=2}) {
  requireMatch(Array.isArray(sources) && sources.length === 2, 'two nodes required');
  const ports = sources.map(portOf);
  requireMatch(ports[0] !== ports[1], 'duplicate endpoint');
  requireMatch(hash(genesisHash) && inRange(minHeight, 1, heightLimit) &&
    inRange(depth, 1, 32) && inRange(maxSkew, 0, 8), 'selection policy');
  const deadline = AbortSignal.timeout(20000);
  const readers = ports.map(port => localReader(port, deadline));
  const heads = await Promise.all(readers.map(identity));
  requireMatch(heads[0].instanceId.toLowerCase() !== heads[1].instanceId.toLowerCase(), 'duplicate Anvil instance');
  const common = Math.min(...heads.map(h => h.height));
  requireMatch(Math.abs(heads[0].height - heads[1].height) <= maxSkew, 'stale source');
  const checkpointBlock = common - depth;
  requireMatch(checkpointBlock >= minHeight, 'checkpoint below minimum');
  const [first, second] = await Promise.all(readers.map((rpc,i) => observe(rpc, heads[i], genesisHash)));
  // Even a fork above the requested checkpoint invalidates this selection.
  for (let n = 0; n <= common; n++) requireMatch(first[n].raw === second[n].raw, 'nodes disagree at ' + n);
  const checkpointHash = first[checkpointBlock].hash;
  await Promise.all(readers.map(async (rpc, i) => {
    const repeated = await readHeader(rpc, checkpointBlock);
    requireMatch(repeated.hash === checkpointHash, 'checkpoint changed');
    const now = await identity(rpc);
    requireMatch(now.instanceId === heads[i].instanceId && now.height === heads[i].height &&
      now.hash === heads[i].hash, 'instance or head changed');
  }));
  const selection = Object.freeze({
    chainId, genesisHash, minHeight, depth, maxSkew, heads:Object.freeze(heads),
    checkpointBlock, checkpointHash, commonHeaders:common+1,
    scope:'two local Anvil instances', consensusVerified:false, publicSepolia:'NOT RUN'
  });
  accepted.set(selection, first.slice(0, common+1));
  return selection;
}

// The live, in-process observation is authoritative. A JSON copy is only a report.
export function verifySelectedPost({selection, packet, pins}) {
  const blocks = accepted.get(selection);
  requireMatch(blocks, 'fresh local selection required');
  const {checkpointBlock, checkpointHash} = selection;
  const start = pins?.postBlock, end = pins?.checkpointBlock;
  requireMatch(inRange(start, 1, checkpointBlock-1) && inRange(end, checkpointBlock, blocks.length-1) &&
    end-start < 128 && pins.postBlockHash === blocks[start].hash &&
    pins.checkpointHash === blocks[end].hash, 'post or capture outside observed chain');
  requireMatch(Array.isArray(packet?.headers) && packet.headers.length === end-start+1, 'packet range');
  for (let i=0; i<packet.headers.length; i++)
    requireMatch(packet.headers[i] === blocks[end-i].raw, 'packet header outside selected branch');
  const trimmed = {...packet, headers:packet.headers.slice(end-checkpointBlock)};
  return verifyMixedPost(JSON.stringify(trimmed), JSON.stringify({...pins, checkpointBlock, checkpointHash}));
}
