// Read-only verification of a Cancun Anvil publication against separately supplied pins.
// The packet cannot supply its own expected addresses, checkpoint or transaction ID.
import {createRequire} from 'node:module';
import {readFileSync, statSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../public/bounded-json.mjs';
import {capsuleEnvelopeRoot, computedBloom} from '../../integration/local-console/registration/verify-post-capsule.mjs';

const {Interface, Transaction, ZeroAddress, decodeRlp, encodeRlp, getAddress, id, isHexString,
  keccak256, parseEther, toBeHex} = createRequire(new URL('../../integration/local-console/package.json', import.meta.url))('ethers');
const fee = parseEther('5000');
const abi = new Interface([
  'function publish(string name,string body)',
  'event Transfer(address indexed from,address indexed to,uint256 value)',
  'event StakerPaid(address indexed staker,uint256 weight,uint256 amount)',
  'event PoolSettled(uint256 eligibleWeight,uint256 recipients)',
  'event Published(uint256 indexed tokenId,address indexed author,string name,string body,uint256 fee)'
]);

function check(ok, reason) {
  if (!ok) throw Error('Mixed post rejected: ' + reason);
}
function schema(item, fields) {
  check(item && typeof item === 'object' && !Array.isArray(item) &&
    Object.keys(item).sort().join(',') === fields.sort().join(',') &&
    fields.every(key => Object.hasOwn(item, key)), 'unexpected fields');
}
function canonicalRlp(hex, size) {
  check(typeof hex === 'string' && hex.length <= 2 + 2 * size && isHexString(hex, true), 'RLP bounds');
  const fields = decodeRlp(hex);
  check(Array.isArray(fields) && encodeRlp(fields) === hex, 'noncanonical RLP');
  return fields;
}
function quantity(raw) {
  check(isHexString(raw, true) && raw.length <= 66 && !raw.startsWith('0x00'), 'noncanonical quantity');
  return raw === '0x' ? 0n : BigInt(raw);
}
function ancestry(headers, pins) {
  const {checkpointBlock, postBlock, checkpointHash, postBlockHash} = pins;
  check(Number.isSafeInteger(checkpointBlock) && Number.isSafeInteger(postBlock) && postBlock > 0 &&
    checkpointBlock > postBlock && checkpointBlock - postBlock < 128 && Array.isArray(headers) &&
    headers.length === checkpointBlock - postBlock + 1, 'expected contiguous post-to-checkpoint range');
  let parent = checkpointHash, childTime, post;
  const widths = [32,32,20,32,32,32,256,null,null,null,null,null,'extra',32,8,null,32,null,null,32];
  for (const [i, raw] of headers.entries()) {
    const h = canonicalRlp(raw, 2048);
    check(keccak256(raw) === parent, 'checkpoint or parent hash');
    check(h.length === widths.length, 'expected Cancun header');
    for (const [key, width] of widths.entries()) {
      if (width === null) quantity(h[key]);
      else if (width === 'extra') check(isHexString(h[key], true) && h[key].length <= 66, 'extra data');
      else check(isHexString(h[key], width), 'header field width');
    }
    check(quantity(h[8]) === BigInt(checkpointBlock - i), 'header height');
    const time = quantity(h[11]);
    // Automined local blocks can share a timestamp.
    check(childTime === undefined || time <= childTime, 'time reversal');
    childTime = time;
    parent = h[0];
    post = h;
  }
  check(keccak256(headers.at(-1)) === postBlockHash, 'post block');
  return post;
}
function includedPublication(packet, pins, header) {
  const {transactions, receipts} = packet;
  check(Array.isArray(transactions) && Array.isArray(receipts) && transactions.length === receipts.length,
    'paired bodies');
  check(capsuleEnvelopeRoot(transactions) === header[4], 'transaction root');
  check(capsuleEnvelopeRoot(receipts) === header[5], 'receipt root');
  const seen = new Set();
  let gas = 0n, bloom = 0n, selected;
  for (const [index, raw] of transactions.entries()) {
    const tx = Transaction.from(raw);
    check([0,1,2].includes(tx.type) && tx.chainId === 11155111n && tx.isSigned() &&
      tx.serialized === raw && tx.hash === keccak256(raw) && tx.from && !seen.has(tx.hash),
      'transaction signature, chain or duplicate');
    seen.add(tx.hash);
    const receipt = receipts[index];
    check(!tx.type || receipt.startsWith(toBeHex(tx.type, 1)), 'receipt type');
    const row = canonicalRlp(tx.type ? '0x' + receipt.slice(4) : receipt, 65536);
    const [status, total, filter, logs] = row;
    check(row.length === 4 && ['0x','0x01'].includes(status) && isHexString(filter, 256) &&
      Array.isArray(logs) && (status === '0x01' || !logs.length), 'receipt fields');
    const used = quantity(total);
    check(used > gas && used - gas <= tx.gasLimit && computedBloom(logs) === BigInt(filter),
      'receipt gas or bloom');
    gas = used;
    bloom |= BigInt(filter);
    if (tx.hash === pins.postHash) {
      check(status === '0x01' && tx.to === pins.publisher && tx.value === 0n, 'publication target or status');
      selected = {tx, logs, index};
    }
  }
  check(gas === quantity(header[10]) && gas <= quantity(header[9]) && bloom === BigInt(header[6]),
    'block gas or bloom');
  check(selected, 'post transaction absent');
  return selected;
}
function publication({tx, logs, index}, pins) {
  const [name, body] = abi.decodeFunctionData('publish', tx.data);
  check(abi.encodeFunctionData('publish', [name, body]) === tx.data && /^[a-z0-9]+$/.test(name) &&
    body.length > 0 && Array.from(body).length <= 420, 'publication arguments');
  let cursor = 0;
  function event(emitter, name) {
    const row = logs[cursor++];
    check(row && getAddress(row[0]) === emitter && row[1][0] === abi.getEvent(name).topicHash,
      'unexpected ' + name + ' log');
    const args = abi.decodeEventLog(name, row[2], row[1]);
    const encoded = abi.encodeEventLog(name, args);
    check(encoded.data === row[2] && encoded.topics.length === row[1].length &&
      encoded.topics.every((topic, i) => topic === row[1][i]), 'noncanonical event');
    return args;
  }
  const {token, publisher} = pins;
  const debit = event(token, 'Transfer');
  check(debit.from === tx.from && debit.to === publisher && debit.value === fee, 'post debit');
  const credits = [], stakers = new Set();
  let weight = 0n, paid = 0n;
  while (logs[cursor]?.[1][0] !== abi.getEvent('PoolSettled').topicHash) {
    check(credits.length < 32, 'pool bound');
    const transfer = logs[cursor]?.[1][0] === abi.getEvent('Transfer').topicHash ? event(token, 'Transfer') : null;
    const row = event(publisher, 'StakerPaid');
    check(row.staker !== tx.from && row.staker !== ZeroAddress && !stakers.has(row.staker) &&
      row.weight > 0n, 'invalid staker');
    check(transfer ? transfer.from === publisher && transfer.to === row.staker &&
      transfer.value === row.amount && row.amount > 0n : row.amount === 0n, 'staker credit');
    credits.push({staker: row.staker, weightRaw: String(row.weight), paidRaw: String(row.amount)});
    stakers.add(row.staker);
    weight += row.weight;
  }
  const settled = event(publisher, 'PoolSettled');
  check(weight > 0n && weight === settled.eligibleWeight && BigInt(credits.length) === settled.recipients,
    'settlement');
  let cumulative = 0n;
  for (const credit of credits) {
    cumulative += BigInt(credit.weightRaw);
    paid += BigInt(credit.paidRaw);
    check(paid === fee * cumulative / weight, 'proportional distribution');
  }
  const pub = event(publisher, 'Published');
  check(cursor === logs.length && pub.author === tx.from && pub.tokenId === BigInt(id(name)) &&
    pub.name === name && pub.body === body && pub.fee === fee && paid === fee, 'publication binding');
  return {index, author: tx.from, name, body, feeRaw: String(paid), credits};
}

export function verifyMixedPost(packetText, pinsText) {
  const pins = parseBoundedJson(pinsText, 2048);
  schema(pins, ['chainId','token','publisher','postHash','postBlock','postBlockHash','checkpointBlock','checkpointHash']);
  check(pins.chainId === 11155111 && [pins.postHash, pins.postBlockHash, pins.checkpointHash].every(h =>
    isHexString(h, 32)), 'chain or hash pin');
  for (const a of [pins.token, pins.publisher]) check(a !== ZeroAddress && getAddress(a) === a, 'address pin');
  check(pins.token !== pins.publisher, 'shared token and publisher');
  const packet = parseBoundedJson(packetText, 524288);
  schema(packet, ['headers','transactions','receipts']);
  const header = ancestry(packet.headers, pins);
  const selected = includedPublication(packet, pins, header);
  return {scope: 'local Anvil, relative to supplied checkpoint', publicSepolia: 'NOT RUN',
    consensusVerified: false, executionReplayed: false, ...pins, headerCount: packet.headers.length,
    transactionCount: packet.transactions.length, ...publication(selected, pins)};
}

function read(path, limit) {
  const stat = statSync(path);
  check(stat.isFile() && stat.size <= limit, 'file bounds');
  return new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(readFileSync(path));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    check(process.argv.length === 4, 'supply packet.json and separately selected pins.json');
    const result = verifyMixedPost(read(process.argv[2], 524288), read(process.argv[3], 2048));
    console.log(JSON.stringify(result, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
