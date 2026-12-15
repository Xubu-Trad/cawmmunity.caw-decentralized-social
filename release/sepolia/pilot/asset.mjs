// A single historical Fulu window for the registration decision, never a live
// account oracle. Keep mainnet anchors separate from the Sepolia pilot.
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {parseBoundedJson} from '../../../public/bounded-json.mjs';
import {inspectHeaderBoundCode} from '../../../reference/header-bound-state-proof.mjs';
import {cwd,offline} from '../replay/onboard/source.mjs';
const require=createRequire(new URL('../../../integration/local-console/package.json',import.meta.url));
const {bls12_381:bls}=require('@noble/curves/bls12-381');
const validators='0x4b363db94e286120d76eb905340fdd4e54bfe9f06bf33ff6cf5ad27f511bfe95';
const token='0xf3b9569f82b18aef890de263b84189bd33ebe452';
const codeHash='0x6ee560d3e6b1f881a8711e0be0b30a0e8e0cf8b915ce8f75ea05002126c94256';
const snapshotSha256='bf741b09df801a6a5f20574611f1c163672d0070ecfd00efed956eacb3546619';
const two='0x'+'2'.padStart(64,'0');

// Same SSZ primitives as the pinned Sepolia observer. The body, state
// indices, genesis and domain below are specifically for Ethereum Fulu.
const zero = Buffer.alloc(32);
const hash = (a,b)=>createHash('sha256').update(a).update(b).digest();
const hex = b=>'0x'+b.toString('hex');
function check(ok,reason) {
  if (!ok) throw Error('CAW historical asset: '+reason);
}
function bytes(value,n=32) {
  check(typeof value==='string' && value.length===2*n+2 && /^0x[0-9a-f]+$/.test(value),'hex');
  return Buffer.from(value.slice(2),'hex');
}
function number(v) {
  check(typeof v==='string' && /^(0|[1-9][0-9]{0,15})$/.test(v) && Number.isSafeInteger(+v),'integer');
  return +v;
}
function chunk(v) {
  const out=Buffer.alloc(32);
  out.writeBigUInt64LE(BigInt(number(v)));
  return out;
}
function tree(nodes) {
  while(nodes.length>1) {
    const next=[];
    for(let i=0;i<nodes.length;i+=2) next.push(hash(nodes[i],nodes[i+1]));
    nodes=next;
  }
  return nodes[0];
}
function prove(leaf,index,branch,root,reason) {
  check(Array.isArray(branch) && branch.length===Math.floor(Math.log2(index)),reason);
  for(const sibling of branch) {
    const node=bytes(sibling);
    leaf=index%2===1 ? hash(node,leaf) : hash(leaf,node);
    index>>=1;
  }
  check(index===1 && hex(leaf)===root,reason);
}
function keyRoot(pk) {
  return hash(pk.subarray(0,32),Buffer.concat([pk.subarray(32),Buffer.alloc(16)]));
}

const period = slot => Math.floor(slot/8192);
function committeeKeys(c,index,branch,state) {
  check(Array.isArray(c.pubkeys) && c.pubkeys.length===512,'committee size');
  const keys=c.pubkeys.map(k=>bytes(k,48));
  const committee=hash(tree(keys.map(keyRoot)),keyRoot(bytes(c.aggregate_pubkey,48)));
  prove(committee,index,branch,state,'committee branch');
  return keys;
}
function payload(h) {
  const e=h.execution;
  const pad=b=>Buffer.concat([b,Buffer.alloc(32-b.length)]);
  check(/^0x([0-9a-f]{2}){0,32}$/.test(e.extra_data),'extra data');
  const data=Buffer.from(e.extra_data.slice(2),'hex');
  const bloom=bytes(e.logs_bloom,256);
  check(typeof e.base_fee_per_gas==='string' && /^(0|[1-9][0-9]{0,77})$/.test(e.base_fee_per_gas)
    && BigInt(e.base_fee_per_gas)<2n**256n,'base fee');
  const fee=Buffer.from(BigInt(e.base_fee_per_gas).toString(16).padStart(64,'0'),'hex').reverse();
  check(typeof e.fee_recipient==='string'&&/^0x[0-9a-fA-F]{40}$/.test(e.fee_recipient),'recipient');
  return tree([bytes(e.parent_hash),pad(bytes(e.fee_recipient.toLowerCase(),20)),
    bytes(e.state_root),bytes(e.receipts_root),tree(Array.from({length:8},(_,i)=>bloom.subarray(i*32,i*32+32))),
    bytes(e.prev_randao),chunk(e.block_number),chunk(e.gas_limit),chunk(e.gas_used),chunk(e.timestamp),
    hash(pad(data),chunk(String(data.length))),fee,bytes(e.block_hash),bytes(e.transactions_root),
    bytes(e.withdrawals_root),chunk(e.blob_gas_used),chunk(e.excess_blob_gas),...Array(15).fill(zero)]);
}
function beacon(h) {
  const b=h.beacon,s=number(b.slot);
  check(s>=15872000 && s<=15873161 && number(h.execution.timestamp)===1606824023+12*s,'slot');
  prove(payload(h),25,h.execution_branch,b.body_root,'execution payload branch');
  return tree([chunk(b.slot),chunk(b.proposer_index),bytes(b.parent_root),bytes(b.state_root),
    bytes(b.body_root),zero,zero,zero]);
}
function verifyUpdate(u,keys,base) {
  const sig=number(u.signature_slot),att=number(u.attested_header.beacon.slot),fin=number(u.finalized_header.beacon.slot);
  check(sig<=15873161 && sig>att && att>=fin && fin>base && period(sig)===period(base),'signature slot');
  const attested=beacon(u.attested_header),finalized=beacon(u.finalized_header);
  prove(finalized,169,u.finality_branch,u.attested_header.beacon.state_root,'finality branch');
  const bits=bytes(u.sync_aggregate.sync_committee_bits,64);
  const voters=keys.filter((_,i)=>bits[i>>3] & (1<<(i%8)));
  check(voters.length*3>=512*2,'insufficient participation');
  // DOMAIN_SYNC_COMMITTEE and mainnet Fulu version at signature_slot - 1.
  const forkData=hash(Buffer.concat([bytes('0x06000000',4),Buffer.alloc(28)]),bytes(validators));
  const domain=Buffer.concat([bytes('0x07000000',4),forkData.subarray(0,28)]);
  const signature=bytes(u.sync_aggregate.sync_committee_signature,96);
  const publicKey=bls.aggregatePublicKeys(voters);
  check(bls.verify(signature,hash(attested,domain),publicKey,
    {DST:'BLS_SIG_BLS12381G2_XMD:SHA-256_SSWU_RO_POP_'}),'committee signature');

  return {sig,att,fin,participants:voters.length,finalized:hex(finalized)};
}

export function assetSample() {
  const b=readFileSync(new URL('./snapshots/c001.gz',import.meta.url));
  check(createHash('sha256').update(b).digest('hex')===snapshotSha256,'sample');
  return parseBoundedJson(gunzipSync(b,{maxOutputLength:131072}).toString(),131072);
}

export function verifyAsset({bootstrap,updates,proof,header,code},root) {
  const b=bootstrap.data,base=number(b.header.beacon.slot);
  check(bootstrap.version==='fulu' && base===15872000 && hex(beacon(b.header))===root,'external root');
  const keys=committeeKeys(b.current_sync_committee,86,b.current_sync_committee_branch,b.header.beacon.state_root);
  check(Array.isArray(updates) && updates.length===2 && updates.every(u=>u.version==='fulu'),'two updates');
  const verified=updates.map(u=>verifyUpdate(u.data,keys,base));
  check(verified[0].sig<verified[1].sig && verified[0].finalized===verified[1].finalized,'distinct matching updates');
  const e=updates[0].data.finalized_header.execution;
  const {state,codeBytes}=inspectHeaderBoundCode(JSON.stringify({header,proof,code}),JSON.stringify({
    schema:'caw-header-code-selection/1',profile:'prague-21',hash:e.block_hash,
    address:token,storageKeys:[two],expectedCodeHash:codeHash}));
  const supply=BigInt(state.proof.storage[0].value).toString();
  check(number(e.block_number)===26632656 && e.state_root===header.stateRoot
    && supply==='666666666666666000000000000000000','asset facts');
  return {chainId:1,base,root,verified,block:number(e.block_number),hash:e.block_hash,stateRoot:e.state_root,
    token,codeHash,codeBytes,supply,supplySlot:2,externalRootAuthenticated:false,live:false};
}
export function exerciseAsset(root) {
  const input=assetSample();
  const facts=verifyAsset(input,root);
  const behavior=JSON.parse(execFileSync('go',['run','-mod=readonly',fileURLToPath(new URL('./asset.go',import.meta.url))],
    {input:input.code,timeout:180000,cwd,env:offline(),maxBuffer:4096}).toString());
  check(behavior.supplyAfter===facts.supply && behavior.sinkGain===behavior.charge
    && behavior.zeroRejected && behavior.delegatedZeroRejected && behavior.allowanceAfter==='0','local behavior');
  return {schema:'caw-registration-asset/1',snapshotSha256,facts,behavior,publicPayment:false,ruleAccepted:false};
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  console.log(JSON.stringify(exerciseAsset(process.argv[2]),null,2));
