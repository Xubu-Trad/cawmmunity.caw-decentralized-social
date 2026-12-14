// Review the two historical targets and the disposable account together.
// No saved verdict, remote endpoint, signer, unseal or submission interface.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isAbsolute,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {run} from './historical.mjs';
import {historicalSample} from './sample.mjs';
import {fixture} from './local.mjs';

const path=name=>fileURLToPath(new URL(name,import.meta.url));
const configSha256='2b7da3daeb7d88a62e0892862a12a49dbd959b66c6968a17322bda0e4d312e11';
const sourceSha256='bc078bbf116f7ceb5d50fa300f5df0015f4d28130546c55455e5895e034f5ac1';
const pin='97571f9a5d23fd918ee75c5096b39eb7ef908910c0acdc26eb7402ccf6c5af74';
const actions=['register','deposit','stake','follow','like','recaw','unstake','withdraw','publish','move'];
const totals={before:166,after:186,proofs:120,slots:331,code:95,getters:137,matched:352};

export function reconcile(history,reference,digest,sample,local){
  assert.match(digest,/^[a-f0-9]{64}$/);
  assert.equal(history.result,'PASS_WITHIN_SCOPE');
  assert.equal(history.publicFundedAccountVerified,false);
  const expected=structuredClone(reference);
  assert.equal(expected.blocks.length,2);
  // Separate reproducible protocol measurements from the native binary.
  // The reader checks the operator's actual digest before running Ethrex.
  for(const block of expected.blocks)block.binarySha256=digest;
  assert.deepStrictEqual(history,expected);
  assert.equal(history.source.pin,pin);
  assert.equal(history.source.trustlessBootstrap,false);
  assert.equal(history.source.operatorIndependenceEstablished,false);
  assert.equal(sample.scope,'HISTORICAL_SEPOLIA_PUBLIC_SAMPLE');
  assert.equal(sample.result,'PASS_WITHIN_SCOPE');
  assert.equal(sample.observationSha256,pin);
  assert.equal(sample.number,history.checkpoint.descendant.block);
  assert.equal(sample.hash,history.checkpoint.descendant.hash);
  assert.equal(sample.publicFundedAccountVerified,false);
  assert.equal(sample.currentBalance,false);
  assert.equal(sample.signingEnabled,false);
  assert.deepEqual(local.map(x=>x.op),actions);
  const counts={};
  for(const key of Object.keys(totals)){
    counts[key]=local.reduce((n,x)=>n+x.counts[key],0);
  }
  assert.deepStrictEqual(counts,totals);
  const [transfer]=local.at(-1).accounts;
  assert.equal(transfer.totalChange,'0.0');
  assert.equal(transfer.after.total,'39000.0');
  assert.equal(transfer.after.availableIncludingPending,'38950.0');
  assert.equal(transfer.after.staked,'50.0');
  assert.equal(transfer.after.lifetimeStaking,'5000.0');
  assert.notEqual(transfer.before.owner,transfer.after.owner);
  assert.equal(BigInt(transfer.before.epoch)+1n,BigInt(transfer.after.epoch));
  const blocks=history.blocks.map(({block,receipts,accounts})=>({
    block,matched:receipts.matched,reverted:receipts.reverted,logs:receipts.logs,
    reads:accounts.matched,slots:accounts.slots
  }));
  return {result:'PASS_WITHIN_SCOPE',observation:pin,ethrex:digest,blocks,
    accountSample:sample.number,local:{scope:'LOCAL_PARTIAL_TRIES',actions:actions.length,counts},
    publicFundedAccountVerified:false,signingEnabled:false,trustlessBootstrap:false};
}

async function main(){
  const {CAW_ONBOARD_INPUTS:input,CAW_ETHREX:binary,CAW_ETHREX_SHA256:binarySha256,
    CAW_EELS_PYTHON:python,CAW_EELS_SOURCE:source,CAW_RECOVERY_DATA:data}=process.env;
  const files=process.argv[2];
  assert.ok(process.argv.length===3 && [files,input,binary,python,source,data].every(s=>s && isAbsolute(s)));
  const periods=join(input,'history');
  const eels={python,source};
  const measured=await run({configFile:path('./operators.example.json'),configSha256,
    dir:path('./record'),sourceSha256,pin,periods},{binary,binarySha256,eels},files,join(input,'stateless'));
  const {report}=await historicalSample(periods);
  const local=[];
  for(const op of actions)local.push(await fixture(op,eels));
  const expected=JSON.parse(readFileSync(path('./verified.json'),'utf8'));
  console.log(JSON.stringify(reconcile(measured,expected,binarySha256,report,local),null,2));
}

if(process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url){
  main().catch(()=>{
    console.error('INCOMPLETE. Verify the source inputs, engine pins and local fixture separately.');
    process.exitCode=1;
  });
}
