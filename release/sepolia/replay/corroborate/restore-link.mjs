// Replace a lost execution link without changing the original observation,
// receipts or pins. Only public historical data goes into this operation.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync,openSync,fsyncSync,closeSync,lstatSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {bridge,inputs} from './bridge.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';

const sha=v=>createHash('sha256').update(v).digest('hex');
const json=v=>Buffer.from(JSON.stringify(v)+'\n');
const header='number hash parentHash nonce mixHash sha3Uncles logsBloom stateRoot miner difficulty extraData gasLimit gasUsed timestamp transactionsRoot receiptsRoot baseFeePerGas withdrawalsRoot blobGasUsed excessBlobGas parentBeaconBlockRoot requestsHash blockAccessListHash slotNumber'.split(' ');
const proof='address accountProof balance codeHash nonce storageHash storageProof'.split(' ');
const storage=['key','value','proof'];
const profile=['schema','bootstrap','slot','child','targets','headers','proofs'];
const hex=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
const hash=s=>typeof s==='string'&&/^0x[0-9a-f]{64}$/.test(s);

function fields(keys,source){
  assert(source&&typeof source==='object'&&!Array.isArray(source)&&
    Object.keys(source).length===keys.length&&keys.every(k=>Object.hasOwn(source,k)),'unexpected record');
  return Object.fromEntries(keys.map(k=>[k,source[k]]));
}

// Fixed serialization for this Amsterdam reader. Change only object key
// order. Do not sort arrays, drop values, normalize strings or edit a header.
export function serialize(bytes){
  assert(bytes.length<=1<<20,'response limit');
  const input=decode(bytes);
  const out=fields(profile,input);
  assert(out.schema==='caw-sepolia-history/1'&&Array.isArray(out.headers)&&
    out.headers.length>=2&&out.headers.length<=5&&Array.isArray(out.proofs)&&
    out.proofs.length+1===out.headers.length,'history profile');
  // The finalized head in this recording uses lexical key order.
  // The older records use the execution archive's historical field order.
  out.headers=out.headers.map((h,i)=>fields(i?header:header.toSorted(),h));
  out.proofs=out.proofs.map(p=>{
    const response=fields(proof,p);
    assert(Array.isArray(response.storageProof)&&response.storageProof.length>0,'missing proof');
    response.storageProof=response.storageProof.map(s=>fields(storage,s));
    return response;
  });
  assert.deepEqual(out,input,'conversion changed values');
  return json(out);
}

function evidence(bytes,expected){
  assert(hex(expected)&&sha(bytes)===expected,'missing or different receipt input');
  return decode(bytes);
}

function anchor(dir,pin){
  const at=p=>snapshot(join(dir,p),p==='checkpoint/witness.json'?3<<20:32768);
  const w=at('checkpoint/witness.json'),record=evidence(w,pin);
  assert(record.follow===null,'only a direct signed epoch for this exchange');
  const p=at('choice.json'),policy=evidence(p,record.policy);
  const e=at('checkpoint/pki/external.json'),observed=evidence(e,record.external);
  const r=at('checkpoint/pki/receipt.json'),receipt=evidence(r,observed.receiptSha256);
  assert(receipt.mode==='node'&&hash(receipt.beacon)&&hash(receipt.execution)&&hex(receipt.linkSha256)
    &&Number.isSafeInteger(receipt.slot)&&receipt.slot>policy.slot&&receipt.slot-policy.slot<=4*8192
    &&Number.isSafeInteger(policy.slot)&&policy.slot>0&&policy.slot%32===0&&
    Number.isSafeInteger(policy.child)&&policy.child>0&&policy.child<2**40,'old receipt');
  return {w,p,e,r,receipt,policy};
}

function sync(dir){
  const fd=openSync(dir,'r');
  try{fsyncSync(fd)}finally{closeSync(fd)}
}
function create(dir){
  mkdirSync(dir,{mode:0o700});
  sync(dirname(dir));
}
function save(file,bytes){
  writeFileSync(file,bytes,{flag:'wx',mode:0o600,flush:true});
  sync(dirname(file));
}

const consensus='https://lodestar-sepolia.chainsafe.io';
const archive='https://sepolia.rpc.thirdweb.com';
function fetchLink(file,{receipt,policy}){
  // The operator explicitly selects this pair. No URL from either input
  // or the previous directory is passed to the online collector.
  const script=fileURLToPath(new URL('../independent/anchor.mjs',import.meta.url));
  execFileSync(process.execPath,[script,'collect',receipt.beacon,receipt.execution,file,
    consensus,archive,String(policy.slot),String(policy.child),String(policy.child+1)],
    {stdio:['ignore','pipe','pipe'],timeout:165000,maxBuffer:65536,killSignal:'SIGKILL'});
}

export function recovered(altBytes,pin,expected){
  evidence(altBytes,pin);
  const link=serialize(altBytes);
  evidence(link,expected);
  return link;
}

export async function restore(argv){
  const [mode,fresh,...args]=argv;
  assert((mode==='--fetch'||mode==='--offline')&&fresh,'operation');
  const offline=mode==='--offline';
  const path=offline?args.shift():join(fresh,'alternate.json');
  const digest=offline?args.shift():null;
  const options=inputs(args);
  assert(!options.online&&(!offline||hex(digest)),'only existing signed observations');
  const a=anchor(options.gap,options.six);
  assert(!lstatSync(join(options.gap,'checkpoint/pki/link.json'),{throwIfNoEntry:false}),
    'use a separate incomplete directory');
  create(fresh);
  if(!offline)fetchLink(path,a);
  const bytes=snapshot(path),fingerprint=offline?digest:sha(bytes);
  const link=recovered(bytes,fingerprint,a.receipt.linkSha256);
  const target=join(fresh,'gap');
  create(target);create(join(target,'checkpoint'));create(join(target,'checkpoint/pki'));
  for(const [file,raw] of [['choice.json',a.p],['checkpoint/witness.json',a.w],
    ['checkpoint/pki/external.json',a.e],['checkpoint/pki/receipt.json',a.r],
    ['checkpoint/pki/link.json',link]])save(join(target,file),raw);
  const check=await bridge([options.mode,options.policy,...options.old,target,
    options.six,options.folder,options.seven,options.proof]);
  assert(check.paired&&check.gap.fingerprint===options.six&&check.latest.checkpoint===options.seven);
  const result={schema:'caw/sepolia/alternate-history/1',scope:check.scope,
    method:offline?'OFFLINE_SEPARATELY_PINNED':'READ_ONLY_THIRDWEB',fingerprint,
    originalLink:a.receipt.linkSha256,preservedOriginalBytes:true,
    differentSourceBytes:!bytes.equals(link),oldLinkAbsent:true,unchangedOutsidePins:true,
    gap:options.six,route:check.gap.route,pair:options.seven,
    checkedSlot:check.latest.slot,checkedHeight:check.latest.height,
    completeChecks:check.checkpoints,readersAgree:check.latest.readersAgree,
    initialTrustEstablished:false,providerIndependenceProved:false,offlineProofOfTLS:false,
    signingEnabled:false,publicTransactions:false,fundedDeployment:false};
  // A partial directory on its own is never a verified recovery.
  save(join(fresh,'verified.json'),json(result));
  return result;
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  restore(process.argv.slice(2)).then(r=>console.log(JSON.stringify(r,null,2))).catch(()=>{
    console.error('INCOMPLETE. Keep the original pins. Check the missing link, alternate response and signed chain.');
    process.exitCode=1;
  });
}
