// Offline replay of named historical controls. Compare the inputs to the
// reviewed source first. No URL, chain selection, wallet or signing surface.
import assert from 'node:assert/strict';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {snapshot} from '../replay/independent/acquire.mjs';
import {decode} from '../replay/independent/anchor.mjs';
import {restore,verifyAddresses} from './restore.mjs';
import {replay} from './witness.mjs';
import {reconcileFunding} from './package.mjs';
import {sha,need} from './roots.mjs';

const read=name=>readFileSync(new URL('./results/'+name+'.json',import.meta.url));
const print=value=>Buffer.from(JSON.stringify(value,null,2)+'\n');
const make=dir=>mkdirSync(dir,{mode:0o700});
const put=(dir,name,bytes)=>writeFileSync(join(dir,name+'.json'),bytes,{mode:0o600,flag:'wx',flush:true});

// Only the history-contract path goes into the witness replay. No
// before/after proofs or account values can enter via the RPC tape.
export function separate(dir,tape){
  const source=name=>snapshot(join(dir,name+'.json'));
  const {chainId,ring}=decode(source('proof'));
  need(chainId && ring,'missing block history');
  make(tape);
  put(tape,'history',print({chainId,ring}));
  for(const name of ['block','receipts'])put(tape,name,source(name));
}

export function match(execution,pin){
  const expected=JSON.parse(read('execution'));
  // A local build may produce a different Ethrex binary. Record the
  // difference and require the digest selected *before* the run. All
  // engine results and every other field still have to be identical.
  need(/^[0-9a-f]{64}$/.test(pin) && execution.binarySha256===pin,'local binary pin');
  assert.deepEqual(execution,{...expected,binarySha256:pin});
  return {localBinarySha256:pin,referenceBinarySha256:expected.binarySha256,
    sameBinary:expected.binarySha256===pin};
}

export async function repeat(inputs,batch,work,engine){
  need(engine.binary && engine.eels?.source && engine.eels.python &&
    /^[0-9a-f]{64}$/.test(engine.binarySha256),'prepare pinned execution engines first');
  const index=readFileSync(new URL('./snapshots/input-sha256.txt',import.meta.url));
  need(index.equals(snapshot(join(inputs,'SHA256SUMS'),8192)),'input index');
  make(work);
  const old=join(work,'old'),periods=join(old,'history');
  const onlineRecord=await restore(inputs,old);
  assert.deepEqual(onlineRecord,JSON.parse(read('offline')));
  put(work,'offline',print(onlineRecord));
  const latest=await verifyAddresses(periods,join(work,'addresses'));
  put(work,'preflight',print(latest));
  const tape=join(work,'public');
  separate(join(old,'second','proof'),tape);
  const {digest,slot,root}=onlineRecord.reports[1].checkpoint;
  const execution=await replay({dir:join(old,'second','record'),periods,digest,slot:String(slot),root},
    tape,batch,join(work,'engines'),engine);
  const build=match(execution,engine.binarySha256);
  const funding=reconcileFunding(onlineRecord,execution);
  assert.equal(latest.wei,funding.historicalBalanceWei);
  assert.equal(latest.nonce,execution.delta.after.nonce);
  put(work,'execution',print(execution));
  const report={result:'PASS_WITHIN_SCOPE',scope:'OFFLINE_REPEAT_OF_FIXED_PUBLIC_INPUTS',
    ...build,funding,preflightBlock:latest.block,checkedRoots:onlineRecord.reports.length+1,
    latestNonce:latest.nonce,addressesAbsent:latest.allAbsent,publicCawDeploymentVerified:false,
    independentOperatorProven:false,liveBalance:false,pendingNonceChecked:false,
    signatureRequested:false,broadcast:false,
    results:Object.fromEntries(['offline','preflight','execution'].map(name=>
      [name,sha(snapshot(join(work,name+'.json')))]))};
  put(work,'summary',print(report));
  return report;
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [inputs,batch,work,...rest]=process.argv.slice(2);
  need(inputs&&batch&&work&&!rest.length,'usage: node repeat.mjs INPUTS BATCH.zst NEW_DIRECTORY');
  const {CAW_ETHREX:binary,CAW_ETHREX_SHA256:binarySha256,CAW_EELS_SOURCE:source,CAW_EELS_PYTHON:python}=process.env;
  console.log(JSON.stringify(await repeat(resolve(inputs),resolve(batch),resolve(work),
    {binary,binarySha256,eels:{python,source}}),null,2));
}
