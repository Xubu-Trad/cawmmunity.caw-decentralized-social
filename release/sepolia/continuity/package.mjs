// Additive source check. No network, signer, EVM or stage transition.
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,writeFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';

const root=new URL('../../../',import.meta.url);
const url=name=>new URL(name,root);
const read=name=>{
  assert.ok(lstatSync(url(name)).isFile(),name);
  return readFileSync(url(name));
};
const sha=data=>createHash('sha256').update(data).digest('hex');
const parent='release/sepolia/browser/adapter/';
const prior=sha(read(parent+'manifest.json'));
assert.equal(prior,'6c3c37b909a696c3e6f193c6703e15271479a78a44490923686b3b0206ed84c5');
for(const file of [parent+'package.mjs','release/sepolia/continuity/privacy/check.mjs'])
  execFileSync(process.execPath,[fileURLToPath(url(file))],{stdio:'inherit'});

const paths=[
  'docs/C001_REGISTRATION_DECISION_PACKET.md',
  'docs/DATA_AVAILABILITY_AND_REBUILD.md',
  'release/sepolia/browser/continuity/archive.css',
  'release/sepolia/browser/continuity/archive.js',
  'release/sepolia/browser/continuity/check.mjs',
  'release/sepolia/browser/continuity/collect.mjs',
  'release/sepolia/browser/continuity/evidence.mjs',
  'release/sepolia/browser/continuity/exercise.mjs',
  'release/sepolia/browser/continuity/export.mjs',
  'release/sepolia/browser/continuity/index.html',
  'release/sepolia/browser/continuity/match.mjs',
  'release/sepolia/browser/continuity/test-browser.py',
  'release/sepolia/browser/continuity/worker.mjs',
  'release/sepolia/continuity/README.md',
  'release/sepolia/continuity/archive.sha256',
  'release/sepolia/continuity/decisions/README.md',
  'release/sepolia/continuity/decisions/reconcile.mjs',
  'release/sepolia/continuity/decisions/reconcile.test.mjs',
  'release/sepolia/continuity/package.mjs',
  'release/sepolia/continuity/privacy/README.md',
  'release/sepolia/continuity/privacy/check.mjs',
  'release/sepolia/continuity/privacy/inventory.json',
  'release/sepolia/funded-rehearsal.local.json',
  'sites/SHA256SUMS',
  'sites/cinzel-license.txt',
  'sites/cinzel.woff2',
  'sites/immersion/README.md',
  'sites/immersion/baseline.py',
  'sites/immersion/build.mjs',
  'sites/immersion/test.py',
  'sites/immersion/veil.css',
  'sites/immersion/veil.js',
  'sites/mark.svg',
  'sources/MANIFESTO_REQUIREMENTS.tsv',
  'sources/SPEC_CONFLICTS.md',
  'sources/primary/manifesto-pinned.md',
  'sources/primary/r2-message.txt'
];
const manifest='release/sepolia/continuity/manifest.json';
const expected=Buffer.from(JSON.stringify({
  schema:'caw-recovery-review/1',parentCommit:'8e00a687ed3d9e5116eaa01de0e3aec54cb39a55',walletManifestSha256:prior,
  stage:'PREPARATION',publicAcceptance:'NOT_RUN',publicDeployment:'BLOCKED',
  independentReview:'PENDING',scope:'LOCAL_ANVIL',publicSigning:false,
  files:Object.fromEntries(paths.map(name=>[name,sha(read(name))]))
},null,2)+'\n');
const args=process.argv.slice(2);
assert.ok(!args.length || (args.length===1 && args[0]==='--record'));
if(args.length)writeFileSync(url(manifest),expected,{flag:'wx'});
assert.ok(expected.equals(read(manifest)),'Recovery package changed');
console.log('Recovery package SHA-256',sha(expected));
