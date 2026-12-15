// Additive inventory. Revalidate the parent chain without changing its gates.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';

const base=new URL('../../../../',import.meta.url);
const file=p=>new URL(p,base);
function sha(p){
  assert.ok(lstatSync(file(p)).isFile(),p);
  return createHash('sha256').update(readFileSync(file(p))).digest('hex');
}
const prior=sha('release/sepolia/continuity/manifest.json');
assert.equal(prior,'18c6a4be731f9977265863a8b165bfa30129badec719dafd7e9bb84abda65453');
execFileSync(process.execPath,[fileURLToPath(file('release/sepolia/continuity/package.mjs'))],{stdio:'inherit'});
const inputs=[
  'public/bounded-json.mjs',
  'release/sepolia/browser/package-lock.json',
  'release/sepolia/observer/checkpoint-store.mjs',
  'release/sepolia/observer/deployment.mjs',
  'release/sepolia/observer/finality.mjs',
  'release/sepolia/observer/follow.mjs',
  'release/sepolia/observer/headers.mjs',
  'release/sepolia/observer/previous-period.json',
  'release/sepolia/observer/rotation.json',
  'release/sepolia/observer/state.mjs',
  'release/sepolia/observer/transport.mjs',
  'release/sepolia/replay/account-change.mjs',
  'release/sepolia/replay/geth/go.mod',
  'release/sepolia/replay/geth/go.sum',
  'release/sepolia/replay/geth/main.go',
  'release/sepolia/replay/geth/main_test.go',
  'release/sepolia/replay/recovery/README.md',
  'release/sepolia/replay/recovery/funded.mjs',
  'release/sepolia/replay/recovery/funded.test.mjs',
  'release/sepolia/replay/recovery/index.go',
  'release/sepolia/replay/recovery/package.mjs',
  'release/sepolia/replay/recovery/recover.mjs',
  'release/sepolia/replay/recovery/recover.test.mjs',
  'release/sepolia/replay/recovery/sample.mjs',
  'release/sepolia/replay/recovery/sepolia.json',
  'release/sepolia/replay/replay-finalized.mjs',
  'release/sepolia/replay/replay-finalized.test.mjs',
  'release/sepolia/replay/sepolia-tip.json',
  'sites/lantern/README.md',
  'sites/lantern/build.mjs',
  'sites/lantern/lantern.css',
  'sites/lantern/lantern.js',
  'sites/lantern/measure.py',
  'sites/lantern/test.py',
];
const json=JSON.stringify({
  schema:'caw-finalized-recovery/1',parentRevision:'fc622e71db2159b3ecb211503c7b0335f1b84e61',
  parentManifestSha256:prior,stage:'PREPARATION',publicAcceptance:'NOT_RUN',
  publicSigning:false,publicCawDeploymentVerified:false,independentReview:'PENDING',
  files:Object.fromEntries(inputs.map(name=>[name,sha(name)]))
},null,2)+'\n';
const dest=new URL('./manifest.json',import.meta.url);
const args=process.argv.slice(2);
assert.ok(!args.length || args.length===1 && args[0]==='--record');
if(args.length)writeFileSync(dest,json,{flag:'wx'});
assert.equal(readFileSync(dest,'utf8'),json,'Review package changed');
console.log('Finalized recovery SHA-256',createHash('sha256').update(json).digest('hex'));
