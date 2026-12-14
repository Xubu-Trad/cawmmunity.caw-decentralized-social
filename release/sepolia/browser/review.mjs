// Read paths from this checkout only. No inventory entry selects a file or a URL.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {checkCandidate} from '../check.mjs';

const root=new URL('../../../',import.meta.url);
const inventory=new URL('./review.json',import.meta.url);
const digest=bytes=>createHash('sha256').update(bytes).digest('hex');
const paths=(prefix,files)=>files.trim().split(/\s+/).map(file=>prefix+file);
const inputs=[
  ...paths('release/sepolia/',`
    candidate.json check.mjs funded-build.json funded-inputs.json funded-inputs.mjs
  `),
  ...paths('release/sepolia/browser/',`
    package.json package-lock.json build.mjs bytes.mjs display.mjs worker.mjs
    local-test.mjs test-local.py test-browser.py test-throttle.py test-rejections.py
    review.mjs review.md
  `),
  ...paths('release/sepolia/observer/',`
    account.mjs checkpoint.mjs checkpoint-store.mjs deployment.mjs deployment-local.mjs
    finality.mjs headers.mjs state.mjs state-local.mjs transport.mjs witnesses.mjs
    previous-period.json rotation.json advanced-tip.json beacon-state.json
    providers.test.mjs observed-2026-12-13.json
  `),
  ...paths('integration/local-console/',`
    package.json package-lock.json registration/package.json registration/package-lock.json
    registration/verified-funds.mjs registration/funded-actions.mjs registration/single-post-proof.mjs
  `),
  'public/bounded-json.mjs','reference/ethereum-state-proof.mjs','reference/keccak256.mjs',
  ...paths('sites/',`
    build.mjs build-worker.mjs SHA256SUMS codes/index.html observer.js tools.js
    style.css town.css motion.css motion.js test-observer.py
  `)
];
const outputs=paths('sites/dist/cawmmunity.codes/','index.html tools.js proof-reader.js style.css town.css motion.css motion.js');

function hashes(files) {
  return Object.fromEntries(files.slice().sort().map(file=>{
    const url=new URL(file,root);
    if(!lstatSync(url).isFile()) throw Error('Expected regular file '+file);
    return [file,digest(readFileSync(url))];
  }));
}

export function buildInventory() {
  const source=hashes(inputs);
  const candidate=checkCandidate(readFileSync(new URL('../candidate.json',import.meta.url)));
  if(candidate.sepolia!=='BLOCKED' || candidate.deploymentEnabled!==false)
    throw Error('Review scope changed');
  // This rebuilds in memory and compares every byte of the packaged websites,
  // including the worker, before accepting any inventory or writing a new one.
  execFileSync(process.execPath,['sites/build.mjs','--check'],{cwd:fileURLToPath(root)});
  const built=hashes(outputs);
  if(JSON.stringify(source)!==JSON.stringify(hashes(inputs))) throw Error('Source changed during verification');
  return Buffer.from(JSON.stringify({
    schema:'caw-sepolia-browser-review/1',chainId:11155111,
    publicDeployment:'BLOCKED',independentReview:'PENDING',
    fundedInputsChecked:candidate.fundedInputsChecked,
    sourceSha256:source,outputSha256:built
  },null,2)+'\n');
}

export function checkInventory(expected,actual) {
  if(!expected.equals(actual)) throw Error('Browser inventory mismatch. Check the revision, inputs and packaged outputs.');
  return digest(actual);
}

if(import.meta.main ?? (process.argv[1] && pathToFileURL(process.argv[1]).href===import.meta.url)) {
  try {
    const args=process.argv.slice(2);
    if(args.length && !(args.length===1 && args[0]==='--record'))
      throw Error('Usage: node release/sepolia/browser/review.mjs [--record]');
    const expected=buildInventory();
    if(args.length) writeFileSync(inventory,expected);
    const sha256=checkInventory(expected,readFileSync(inventory));
    console.log(JSON.stringify({inventorySha256:sha256,sourceFiles:inputs.length,
      outputs:outputs.length,recorded:args.length===1,independentReview:'PENDING',deploymentEnabled:false}));
  } catch(error) {
    console.error(error.message);
    process.exitCode=1;
  }
}
