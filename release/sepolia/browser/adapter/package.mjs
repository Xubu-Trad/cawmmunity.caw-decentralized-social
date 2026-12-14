// Verify an additive wallet review without modifying the earlier candidate.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,writeFileSync} from 'node:fs';
import {checkPackage} from '../../review/package.mjs';

const base='cbde98b0c30495f01243061870c6f570e9b15cb3';
const parentHash='f2008f3e44751403811910d3fd36261bcb1462c26bbc891bd52812476be2c1cc';
const sha=data=>createHash('sha256').update(data).digest('hex');
const read=path=>{
  const url=new URL('../../../../'+path,import.meta.url);
  assert.ok(lstatSync(url).isFile(),'Not a regular file '+path);
  return readFileSync(url);
};
const paths=[
  'integration/local-console/registration/web-art/vale0.webp',
  'release/sepolia/browser/adapter/README.md',
  'release/sepolia/browser/adapter/artifacts.mjs',
  'release/sepolia/browser/adapter/bundle.test.mjs',
  'release/sepolia/browser/adapter/dispatch.mjs',
  'release/sepolia/browser/adapter/fixture.mjs',
  'release/sepolia/browser/adapter/http.mjs',
  'release/sepolia/browser/adapter/http.test.mjs',
  'release/sepolia/browser/adapter/index.html',
  'release/sepolia/browser/adapter/intent.mjs',
  'release/sepolia/browser/adapter/intent.test.mjs',
  'release/sepolia/browser/adapter/journal.mjs',
  'release/sepolia/browser/adapter/journal.test.mjs',
  'release/sepolia/browser/adapter/observe.mjs',
  'release/sepolia/browser/adapter/package.mjs',
  'release/sepolia/browser/adapter/pins.mjs',
  'release/sepolia/browser/adapter/public.mjs',
  'release/sepolia/browser/adapter/receipts.mjs',
  'release/sepolia/browser/adapter/rehearsal-server.mjs',
  'release/sepolia/browser/adapter/rehearsal.mjs',
  'release/sepolia/browser/adapter/relay.mjs',
  'release/sepolia/browser/adapter/relay.test.mjs',
  'release/sepolia/browser/adapter/serve.mjs',
  'release/sepolia/browser/adapter/sponsor.mjs',
  'release/sepolia/browser/adapter/test-browser.py',
  'release/sepolia/browser/adapter/wallet.css',
  'release/sepolia/browser/adapter/wallet.mjs',
  'release/sepolia/browser/adapter/wallet.test.mjs'
];
const parent=read('release/sepolia/review/manifest.json');
assert.equal(sha(parent),parentHash,'Wrong base manifest');
const stage=checkPackage(parent);
assert.equal(stage.stage,'PREPARATION');
for(const flag of ['signingEnabled','deploymentEnabled','broadcastEnabled','walletEnabled'])
  assert.equal(stage[flag],false,flag);

function build(){
  return Buffer.from(JSON.stringify({
    schema:'caw-wallet-relay-review/1',baseCommit:base,baseManifestSha256:parentHash,
    chainId:11155111,publicPreview:'READ_ONLY',sponsoredDelivery:'LOCAL_REHEARSAL_ONLY',
    publicDeployment:'BLOCKED',publicAcceptance:'NOT_RUN',independentReview:'PENDING',
    sources:Object.fromEntries(paths.map(path=>[path,sha(read(path))]))
  },null,2)+'\n');
}

const output=new URL('./manifest.json',import.meta.url);
const args=process.argv.slice(2);
assert.ok(!args.length || (args.length===1 && args[0]==='--record'),'Usage: node package.mjs [--record]');
const expected=build();
if(args.length)writeFileSync(output,expected,{flag:'wx'});
assert.ok(expected.equals(read('release/sepolia/browser/adapter/manifest.json')),'Wallet review inputs differ');
assert.ok(expected.equals(build()),'Inputs changed while reading');
console.log(JSON.stringify({walletManifestSha256:sha(expected),sources:paths.length,baseCommit:base,
  baseManifestSha256:parentHash,stage:stage.stage,preview:'READ_ONLY',publicTransactions:false,
  independentReview:'PENDING',compilerRebuilt:false,browserRebuilt:false},null,2));
