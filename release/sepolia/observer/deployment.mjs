// No endpoint selection, wallet, key or write method. The operator supplies
// anchors separately from two read-only (method, params) => Promise RPC views.
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {encodeHeader} from '../../../integration/local-console/registration/single-post-proof.mjs';
import {verifySepoliaHeader} from './headers.mjs';

const {AbiCoder, Transaction, ZeroAddress, ZeroHash, getAddress, getBytes, getCreateAddress,
  id, keccak256, toQuantity, zeroPadValue} =
  createRequire(new URL('../../../integration/local-console/package.json',import.meta.url))('ethers');
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const manifest = readFileSync(new URL('../funded-build.json', import.meta.url));
const manifestSha256 = '5c0d85a3069dad23305dd0b7502968ee1da80392a3b4600503e9151cb3dd4f38';
function requireMatch(ok, message) {
  if (!ok) throw Error('Deployment check failed: ' + message);
}
requireMatch(sha(manifest) === manifestSha256, 'funded build manifest changed');
const pins = JSON.parse(manifest);
const roles = Object.keys(pins);
const coder = AbiCoder.defaultAbiCoder();
const supply = 20000000000000000n * 10n**18n;

// Solc's immutableReferences grouped by source declaration for the pinned
// compiler outputs only. The union must equal the independently pinned offsets.
const bindings = {
  TestCaw: {},
  CawUsernameRegistration: {token:[486,3108]},
  FundedNames: {registry:[666,1190,1530,2209], token:[236,2375,2782,4079]},
  FundedWallet: {ledger:[1913,2128,2816,4204], registry:[449,1053,2400,2991,4158],
    token:[195,1255,1514,2200,2642,3371,4250], keyHash:[2760,3867], deploymentDomain:[2886,3314,4101]}
};
for (const role of roles) {
  const offsets = Object.values(bindings[role]).flat().sort((a,b) => a-b);
  const expected = pins[role].immutableReferences;
  requireMatch(expected.length === offsets.length && expected.every(({length,start}, i) =>
    length === 32 && start === offsets[i] && (!i || offsets[i-1]+32 <= start)), 'immutable mapping ' + role);
}

const hash = x => typeof x === 'string' && /^0x[0-9a-f]{64}$/.test(x) && x !== ZeroHash;
const data = x => typeof x === 'string' && /^0x(?:[0-9a-f]{2})*$/.test(x);
const height = x => Number.isSafeInteger(x) && x > 0;
const quantity = x => typeof x === 'string' && /^0x(?:0|[1-9a-f][0-9a-f]*)$/.test(x);
function shape(value, fields, label) {
  requireMatch(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === fields.length && fields.every(k=>Object.hasOwn(value,k)),label);
}

function validate(a) {
  shape(a,['chainId','checkpoint','contracts','keyHash','deploymentDomain'],'anchor fields');
  requireMatch(a.chainId===11155111 && hash(a.keyHash) && hash(a.deploymentDomain),'chain or wallet binding');
  shape(a.checkpoint,['number','hash'],'checkpoint fields');
  requireMatch(height(a.checkpoint.number) && hash(a.checkpoint.hash),'checkpoint');
  shape(a.contracts,roles,'expected four contracts');
  const addresses = new Set(), transactions = new Set();
  const blocks = new Map([[a.checkpoint.number,a.checkpoint.hash]]);
  let previous = 0;
  for (const role of roles) {
    const c = a.contracts[role];
    shape(c,['address','tx','block','blockHash','runtimeKeccak256'],role+' fields');
    requireMatch(typeof c.address==='string' && /^0x[0-9a-fA-F]{40}$/.test(c.address),role+' address');
    c.address = getAddress(c.address);
    requireMatch(c.address!==ZeroAddress && !addresses.has(c.address) &&
      hash(c.tx) && !transactions.has(c.tx) && hash(c.runtimeKeccak256),role+' deployment identity');
    requireMatch(height(c.block) && c.block >= previous && c.block <= a.checkpoint.number &&
      hash(c.blockHash) && (!blocks.has(c.block) || blocks.get(c.block)===c.blockHash),role+' block');
    addresses.add(c.address);
    transactions.add(c.tx);
    blocks.set(c.block,c.blockHash);
    previous = c.block;
  }
  requireMatch(new Set(blocks.values()).size===blocks.size,'duplicate block hash');
  return blocks;
}

function checkCreation(role, raw, c, values) {
  requireMatch(data(raw) && raw.length <= 262146 && keccak256(raw)===c.tx, role+' raw transaction');
  const tx = Transaction.from(raw);
  requireMatch(tx.isSigned() && tx.serialized===raw && [0,1,2].includes(tx.type) &&
    tx.chainId===11155111n && tx.to===null && tx.value===0n &&
    getCreateAddress({from:tx.from,nonce:tx.nonce})===c.address, role+' signed creation');
  const length = {TestCaw:0,CawUsernameRegistration:32,FundedNames:32,FundedWallet:2080}[role];
  const input = Buffer.from(getBytes(tx.data)), offset = input.length-length;
  requireMatch(offset>0 && sha(input.subarray(0,offset))===pins[role].creationSha256,role+' creation code');
  const tail = '0x'+input.subarray(offset).toString('hex');
  let expected = '0x';
  if (role==='CawUsernameRegistration') expected = values.token;
  if (role==='FundedNames') expected = values.registry;
  if (role==='FundedWallet') {
    // Three ABI head words, one length word, then 1,952 bytes of public key.
    const key = input.subarray(offset+128);
    requireMatch(keccak256(key)===values.keyHash,'wallet key hash');
    expected = coder.encode(['bytes','bytes32','address'], [key,values.deploymentDomain,'0x'+values.ledger.slice(-40)]);
  }
  requireMatch(tail===expected,role+' constructor arguments');
  return tx;
}

export function checkRuntime(role, code, c, values) {
  requireMatch(data(code) && code.length<=49154 && keccak256(code)===c.runtimeKeccak256,role+' runtime hash');
  const normalized = Buffer.from(getBytes(code));
  for (const [binding,offsets] of Object.entries(bindings[role])) {
    for (const offset of offsets) {
      requireMatch('0x'+normalized.subarray(offset,offset+32).toString('hex')===values[binding],
        role+' immutable '+binding);
      normalized.fill(0,offset,offset+32);
    }
  }
  requireMatch(sha(normalized)===pins[role].templateSha256,role+' runtime template');
}

function receiptRecord(rc, tx, block, c, role) {
  requireMatch(rc?.status==='0x1' && rc.transactionHash===c.tx && rc.blockHash===c.blockHash &&
    rc.blockNumber===toQuantity(c.block) && rc.type===toQuantity(tx.type) && rc.to===null &&
    rc.from?.toLowerCase()===tx.from.toLowerCase() && rc.contractAddress?.toLowerCase()===c.address.toLowerCase(),
    role+' creation receipt');
  const index = block.transactions.indexOf(c.tx);
  requireMatch(index>=0 && block.transactions.lastIndexOf(c.tx)===index && rc.transactionIndex===toQuantity(index),
    role+' transaction position');
  requireMatch(quantity(rc.gasUsed) && quantity(rc.cumulativeGasUsed) &&
    BigInt(rc.gasUsed)>0n && BigInt(rc.gasUsed)<=BigInt(rc.cumulativeGasUsed) &&
    BigInt(rc.cumulativeGasUsed)<=BigInt(block.gasUsed) && data(rc.logsBloom) &&
    rc.logsBloom.length===514 && Array.isArray(rc.logs),role+' receipt fields');
  const logs = rc.logs.map(log=>{
    requireMatch(log.blockHash===c.blockHash && log.blockNumber===rc.blockNumber &&
      log.transactionIndex===rc.transactionIndex && log.transactionHash===c.tx && log.removed===false &&
      quantity(log.logIndex) && data(log.data) && Array.isArray(log.topics) &&
      log.topics.every(t=>data(t) && t.length===66),role+' receipt log');
    return [getAddress(log.address),log.logIndex,log.topics,log.data];
  });
  if (role==='TestCaw') {
    const topics = [id('Transfer(address,address,uint256)'),ZeroHash,zeroPadValue(c.address,32)];
    requireMatch(logs.length===1 && logs[0][0]===c.address &&
      JSON.stringify(logs[0][2])===JSON.stringify(topics) && logs[0][3]===coder.encode(['uint256'],[supply]),
      'test token reserve');
  } else requireMatch(logs.length===0,role+' unexpected constructor logs');
  return {index,from:tx.from,receiptSummarySha256:sha(JSON.stringify([
    rc.transactionHash,rc.blockHash,index,rc.status,rc.type,rc.gasUsed,rc.cumulativeGasUsed,rc.logsBloom,logs
  ]))};
}

async function observe(rpc, anchors, blocks, timing) {
  const {contracts:c,checkpoint,keyHash,deploymentDomain} = anchors;
  const values = {token:zeroPadValue(c.TestCaw.address,32), registry:zeroPadValue(c.CawUsernameRegistration.address,32),
    ledger:zeroPadValue(c.FundedNames.address,32), keyHash,deploymentDomain};
  const headers = new Map();
  const canonical = blockHash => ({blockHash,requireCanonical:true});
  async function readHeaders() {
    requireMatch(await rpc('eth_chainId',[])==='0xaa36a7','chain ID');
    for (const [number,expected] of blocks) {
      const b = await rpc('eth_getBlockByNumber',[toQuantity(number),false]);
      requireMatch(b?.number===toQuantity(number) && b.hash===expected && Array.isArray(b.transactions) &&
        b.transactions.every(hash) && (!blocks.has(number-1) || b.parentHash===blocks.get(number-1)),
        'canonical block '+number);
      if (timing.localAnvil) encodeHeader(b);
      else verifySepoliaHeader(b,{number,hash:expected,now:timing.now,maxFutureSeconds:timing.maxFutureSeconds,
        maxAgeSeconds:number===checkpoint.number ? timing.maxAgeSeconds : timing.now});
      if (headers.has(number)) requireMatch(JSON.stringify(headers.get(number).transactions)===JSON.stringify(b.transactions),
        'transaction list changed at '+number);
      headers.set(number,b);
    }
  }
  await readHeaders();
  const result = {};
  let previous;
  for (const role of roles) {
    const anchor = c[role];
    const tx = checkCreation(role,await rpc('eth_getRawTransactionByHash',[anchor.tx]),anchor,values);
    const rc = await rpc('eth_getTransactionReceipt',[anchor.tx]);
    const record = receiptRecord(rc,tx,headers.get(anchor.block),anchor,role);
    requireMatch(previous?.block!==anchor.block || previous.index<record.index,'creation order');
    previous = {block:anchor.block,index:record.index};
    const deployed = await rpc('eth_getCode',[anchor.address,canonical(anchor.blockHash)]);
    checkRuntime(role,deployed,anchor,values);
    const current = await rpc('eth_getCode',[anchor.address,canonical(checkpoint.hash)]);
    requireMatch(current===deployed,role+' changed at checkpoint');
    result[role] = {...anchor,...record};
  }
  const getters = {
    TestCaw:{decimals:18n, totalSupply:supply},
    CawUsernameRegistration:{paymentToken:values.token},
    FundedNames:{registry:values.registry,token:values.token},
    FundedWallet:{registry:values.registry,CAW:values.token,ledger:values.ledger,keyHash,deploymentDomain}
  };
  for (const [role, fields] of Object.entries(getters)) {
    for (const [getter,expected] of Object.entries(fields)) {
      const call = {to:c[role].address,data:id(getter+'()').slice(0,10)};
      const actual = await rpc('eth_call',[call,canonical(checkpoint.hash)]);
      requireMatch(actual===(typeof expected==='bigint'?coder.encode(['uint256'],[expected]):expected),
        role+'.'+getter+'()');
    }
  }
  await readHeaders();
  return result;
}

export async function verifyDeployment({views, anchors, localAnvil=false,
  now=Math.floor(Date.now()/1000), maxAgeSeconds=3600, maxFutureSeconds=30}) {
  requireMatch(Array.isArray(views) && views.length===2 && views[0]!==views[1] &&
    views.every(view=>typeof view==='function'),'two RPC views required');
  requireMatch(typeof localAnvil==='boolean' && [now,maxAgeSeconds,maxFutureSeconds].every(n=>
    Number.isSafeInteger(n) && n>=0),'header policy');
  const input = structuredClone(anchors);
  const blocks = validate(input);
  const timing = {localAnvil,now,maxAgeSeconds,maxFutureSeconds};
  const [first,second] = await Promise.all(views.map(view=>observe(view,input,blocks,timing)));
  requireMatch(JSON.stringify(first)===JSON.stringify(second),'RPC views disagree');
  return {scope:'Two RPC observations at operator-supplied anchors',chainId:input.chainId,
    checkpoint:input.checkpoint,headerPolicy:localAnvil?'local-anvil':'sepolia',manifestSha256,
    contracts:first,keyHash:input.keyHash,
    deploymentDomain:input.deploymentDomain,viewsMatched:2,independentOperatorsVerified:false,
    executionReplayed:false,receiptInclusionProved:false,stateProofVerified:false,finalityVerified:false,
    deploymentEnabled:false};
}
