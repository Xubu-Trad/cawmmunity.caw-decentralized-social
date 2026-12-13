// Browser and Node. No imports, provider, signing, clock reads or mutation.
// Sepolia schedule and execution field order, checked 13 December 2026:
// https://github.com/eth-clients/sepolia/blob/main/metadata/genesis.json
// https://github.com/ethereum/go-ethereum/blob/master/core/types/block.go
const CANCUN = 1706655072, PRAGUE = 1741159776, AMSTERDAM = 1791294816;
const SEPOLIA_BEACON_GENESIS = 1655733600;
const EMPTY_UNCLES = '0x1dcc4de8dec75d7aab85b567b6ccd41ad312451b948a7413f0a142fd40d49347';
const fields = [
  ['parentHash',32], ['sha3Uncles',32], ['miner',20], ['stateRoot',32],
  ['transactionsRoot',32], ['receiptsRoot',32], ['logsBloom',256], ['difficulty','u256'],
  ['number','u64'], ['gasLimit','u64'], ['gasUsed','u64'], ['timestamp','u64'],
  ['extraData','extra'], ['mixHash',32], ['nonce',8], ['baseFeePerGas','u256'],
  ['withdrawalsRoot',32], ['blobGasUsed','u64'], ['excessBlobGas','u64'], ['parentBeaconBlockRoot',32],
  ['requestsHash',32], ['blockAccessListHash',32], ['slotNumber','u64']
];
const keys = new Set(['hash', ...fields.map(([key])=>key),
  'size','totalDifficulty','transactions','withdrawals','uncles']);
const optionKeys = new Set(['number','hash','now','maxAgeSeconds','maxFutureSeconds']);

function need(ok,code) {
  if (ok) return;
  const error = new Error('Sepolia header rejected. ' + code);
  error.code = 'SEPOLIA_HEADER_' + code;
  throw error;
}

// Only plain, own data fields. Never enumerate transactions or withdrawals,
// which are outside the checked RLP. Decode bounded JSON before calling.
function capture(input,allowed) {
  need(input && typeof input==='object' && !Array.isArray(input) &&
    [null,Object.prototype].includes(Object.getPrototypeOf(input)),'SCHEMA');
  const record = Object.create(null);
  for (const key of Reflect.ownKeys(input)) {
    const desc = Object.getOwnPropertyDescriptor(input,key);
    need(allowed.has(key) && desc.enumerable && Object.hasOwn(desc,'value'),'SCHEMA');
    record[key] = desc.value;
  }
  return record;
}

function hex(n) {
  const s = n.toString(16);
  return s.length%2 ? '0'+s : s;
}

function bytes(value,kind) {
  const extra = kind==='extra';
  need(typeof value==='string' && value.length <= (extra ? 66 : 2+2*kind) &&
    (extra || value.length===2+2*kind) && /^0x(?:[0-9a-f]{2})*$/.test(value),'DATA');
  return value.slice(2);
}

function quantity(value,bits=64) {
  need(typeof value==='string' && value.length<=2+bits/4 &&
    /^0x(?:0|[1-9a-f][0-9a-f]*)$/.test(value),'QUANTITY');
  return BigInt(value);
}

// Internal strings have no 0x prefix. Quantities use minimal big-endian bytes.
function wrap(payload,list=false) {
  const n = payload.length/2;
  if (!list && n===1 && parseInt(payload,16)<128) return payload;
  const base = list ? 192 : 128;
  if (n<56) return hex(base+n)+payload;
  const size = hex(n);
  return hex(base+55+size.length/2)+size+payload;
}

/**
 * Check a mined block from eth_getBlockByNumber against the Sepolia field layout.
 * Pass now as Unix seconds. Optional number and hash pin an already selected block.
 * The timestamp window uses the caller's clock. Chain identity, timeliness of the
 * canonical head, body commitments, execution and consensus remain unverified.
 */
export function verifySepoliaHeader(block,options) {
  const b = capture(block,keys);
  const {now, number:expected, hash, maxAgeSeconds=3600, maxFutureSeconds=30} = capture(options,optionKeys);
  need([now,maxAgeSeconds,maxFutureSeconds].every(n=>Number.isSafeInteger(n) && n>=0),'CLOCK');
  const timestamp = Number(quantity(b.timestamp));
  const number = Number(quantity(b.number));
  need(Number.isSafeInteger(number) && number>0,'NUMBER');
  need(Number.isSafeInteger(timestamp) && timestamp>=CANCUN,'TIMESTAMP');
  const slot = (timestamp-SEPOLIA_BEACON_GENESIS)/12;
  need(Number.isSafeInteger(slot),'SLOT');
  const ageSeconds = now-timestamp;
  need(ageSeconds>=-maxFutureSeconds && ageSeconds<=maxAgeSeconds,'AGE');
  if (expected!==undefined) {
    const n = typeof expected==='string' ? Number(quantity(expected)) : expected;
    need(number===n,'SELECTED_NUMBER');
  }
  bytes(b.hash,32);
  if (hash!==undefined) {
    bytes(hash,32);
    need(hash===b.hash,'SELECTED_HASH');
  }
  const count = timestamp>=AMSTERDAM ? 23 : timestamp>=PRAGUE ? 21 : 20;
  for (let i=0;i<fields.length;i++)
    need(Object.hasOwn(b,fields[i][0])===(i<count),'LAYOUT');
  const parts = fields.slice(0,count).map(([key,kind])=>{
    if (kind!=='u64' && kind!=='u256') return wrap(bytes(b[key],kind));
    const value = quantity(b[key],kind==='u64' ? 64 : 256);
    return wrap(value===0n ? '' : hex(value));
  });
  if (count===23) need(BigInt(b.slotNumber)===BigInt(slot),'SLOT');
  need(b.difficulty==='0x0' && b.nonce==='0x0000000000000000' && b.sha3Uncles===EMPTY_UNCLES,'MERGE');
  const limit = BigInt(b.gasLimit);
  need(limit>=5000n && limit<(1n<<63n) && BigInt(b.gasUsed)<=limit,'GAS');
  const encoded = wrap(parts.join(''),true);
  need(hashBytes(encoded)===b.hash,'HASH_MISMATCH');
  return Object.freeze({
    number, hash:b.hash, parentHash:b.parentHash, stateRoot:b.stateRoot,
    transactionsRoot:b.transactionsRoot, receiptsRoot:b.receiptsRoot, timestamp, ageSeconds,
    profile:count===23 ? 'amsterdam-23' : count===21 ? 'prague-21' : 'cancun-20',
    rlp:'0x'+encoded, headerHashVerified:true, consensusVerified:false, finalityVerified:false,
    executionVerified:false, bodyCommitmentsVerified:false
  });
}

// Keccak-f permutation adapted from ../../../reference/keccak256.mjs.
// Uint8Array replaces Node Buffer. This hashes only bounded header bytes.
const MASK = (1n << 64n) - 1n;
const ROTATION = [0, 1, 62, 28, 27, 36, 44, 6, 55, 20, 3, 10, 43, 25, 39,
  41, 45, 15, 21, 8, 18, 2, 61, 56, 14];
const ROUND = [
  0x0000000000000001n, 0x0000000000008082n, 0x800000000000808an, 0x8000000080008000n,
  0x000000000000808bn, 0x0000000080000001n, 0x8000000080008081n, 0x8000000000008009n,
  0x000000000000008an, 0x0000000000000088n, 0x0000000080008009n, 0x000000008000000an,
  0x000000008000808bn, 0x800000000000008bn, 0x8000000000008089n, 0x8000000000008003n,
  0x8000000000008002n, 0x8000000000000080n, 0x000000000000800an, 0x800000008000000an,
  0x8000000080008081n, 0x8000000000008080n, 0x0000000080000001n, 0x8000000080008008n
];

function rotate(word, count) {
  const bits = BigInt(count);
  return ((word << bits) | (word >> (64n - bits))) & MASK;
}

function permute(lanes) {
  const columns = new Array(5), mixed = new Array(25);
  for (const constant of ROUND) {
    for (let x = 0; x < 5; x += 1) {
      columns[x] = lanes[x] ^ lanes[x + 5] ^ lanes[x + 10] ^ lanes[x + 15] ^ lanes[x + 20];
    }
    for (let x = 0; x < 5; x += 1) {
      const delta = columns[(x + 4) % 5] ^ rotate(columns[(x + 1) % 5], 1);
      for (let y = 0; y < 5; y += 1) lanes[x + 5 * y] ^= delta;
    }
    for (let y = 0; y < 5; y += 1) {
      for (let x = 0; x < 5; x += 1) {
        mixed[y + 5 * ((2 * x + 3 * y) % 5)] = rotate(lanes[x + 5 * y], ROTATION[x + 5 * y]);
      }
    }
    for (let y = 0; y < 5; y += 1) {
      for (let x = 0; x < 5; x += 1) {
        lanes[x + 5 * y] = mixed[x + 5 * y] ^ ((~mixed[(x + 1) % 5 + 5 * y]) & mixed[(x + 2) % 5 + 5 * y]);
      }
    }
    lanes[0] ^= constant;
  }
}

function hashBytes(raw) {
  const input = Uint8Array.from(raw.match(/../g), pair => parseInt(pair,16));
  const padded = new Uint8Array((Math.floor(input.length / 136) + 1) * 136);
  padded.set(input);
  padded[input.length] = 0x01;
  padded[padded.length - 1] |= 0x80;
  const lanes = new Array(25).fill(0n);
  for (let block = 0; block < padded.length; block += 136) {
    for (let byte = 0; byte < 136; byte += 1) {
      lanes[Math.floor(byte / 8)] ^= BigInt(padded[block + byte]) << BigInt(8 * (byte % 8));
    }
    permute(lanes);
  }
  let out = '0x';
  for (let i=0; i<32; i++) out += hex(Number((lanes[i >> 3] >> BigInt(8*(i%8))) & 255n));
  return out;
}
