// Offline source inventory. Only paths in this module and checkCandidate's pinned
// lists are read. No submitted JSON chooses files, code, trust policy or endpoints.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync, readFileSync, writeFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../public/bounded-json.mjs';
import {checkCandidate} from '../check.mjs';
import {roles} from '../funded-build.mjs';
import {evaluateStage} from './stage-gate.mjs';

const root = new URL('../../../', import.meta.url);
const output = new URL('./manifest.json', import.meta.url);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const paths = (dir, names) => names.trim().split(/\s+/).map(name => dir + name);
const sepolia = 'release/sepolia/';
const consoleDir = 'integration/local-console/';

// Mirror the browser inventory's exact paths. A change in its scope needs review.
// Rebuilding the websites and compiler outputs is a separate reviewer step.
const browserSources = [
  ...paths(sepolia, 'candidate.json check.mjs funded-build.json funded-inputs.json funded-inputs.mjs'),
  ...paths(sepolia + 'browser/', `
    package.json package-lock.json build.mjs bytes.mjs display.mjs worker.mjs
    local-test.mjs test-local.py test-browser.py test-throttle.py test-rejections.py
    review.mjs review.md
  `),
  ...paths(sepolia + 'observer/', `
    account.mjs checkpoint.mjs checkpoint-store.mjs deployment.mjs deployment-local.mjs
    finality.mjs headers.mjs state.mjs state-local.mjs transport.mjs witnesses.mjs
    previous-period.json rotation.json advanced-tip.json beacon-state.json
    providers.test.mjs observed-2026-12-13.json
  `),
  ...paths(consoleDir, `
    package.json package-lock.json registration/package.json registration/package-lock.json
    registration/verified-funds.mjs registration/funded-actions.mjs registration/single-post-proof.mjs
  `),
  'public/bounded-json.mjs', 'reference/ethereum-state-proof.mjs', 'reference/keccak256.mjs',
  ...paths('sites/', `
    build.mjs build-worker.mjs SHA256SUMS codes/index.html observer.js tools.js
    style.css town.css motion.css motion.js test-observer.py
  `)
].sort();
const browserOutputs = paths('cawmmunity.codes/',
  'index.html tools.js proof-reader.js style.css town.css motion.css motion.js').sort();
export const inputs = Object.freeze([
  ...browserSources,
  ...paths(sepolia + 'review/', `
    package.mjs package.test.mjs README.md contracts.mjs contracts.test.mjs contracts.json
    contracts.md stage-gate.mjs stage-gate.test.mjs stages.md rules-v1.md acceptance.md
  `),
  ...paths(sepolia + 'replay/', `
    account-change.mjs execute.mjs execute.test.mjs FINALIZED.md local-change.mjs local.json
    README.md replay-finalized.mjs replay-finalized.test.mjs run.mjs selection-fixture.test.mjs
    selection.md selection.mjs selection.test.mjs sepolia-tip.json
    geth/go.mod geth/go.sum geth/main.go geth/main_test.go
  `),
  ...paths(sepolia + 'observer/', `
    checkpoint.test.mjs checkpoint-store.test.mjs deployment.md deployment.test.mjs
    finality.json FINALITY.md finality.test.mjs FOLLOW.md follow.mjs headers.test.mjs
    observe.mjs README.md resumed-tip.json rotate.mjs ROTATION.md rotation.test.mjs
    sample-header.json sample-parent.json STATE.md state.test.mjs verify-finality.mjs
  `),
  ...paths(sepolia + 'browser/', 'README.md review.json transaction.mjs transaction.test.mjs recorded-transaction.test.mjs'),
  ...paths(sepolia, `
    README.md check.test.mjs funded-build.mjs funded-rehearsal.mjs funded-rehearsal.local.json
    funded-rehearsal.md capture-mixed-post.mjs verify-mixed-post.mjs mixed-post.local.json
    mixed-post-pins.local.json mixed-post.test.mjs
  `),
  ...paths(consoleDir + 'registration/', 'changes.mjs disposable-runtime.json multi-post-proof.mjs'),
  ...paths('reference/', 'ethereum-block-transactions.mjs ethereum-block-receipts.mjs ethereum-execution-header.mjs'),
  ...paths('sources/', 'SPEC_CONFLICTS.md primary/manifesto-pinned.md primary/r2-message.txt')
].sort());
assert.equal(inputs.length, new Set(inputs).size, 'Duplicate package input');

function read(file) {
  const url = new URL(file, root);
  assert.ok(lstatSync(url).isFile(), 'Expected regular file ' + file);
  return readFileSync(url);
}
const parse = bytes => parseBoundedJson(new TextDecoder('utf-8', {fatal:true, ignoreBOM:true}).decode(bytes));

export function checkBrowser(bytes, sums, files, fundedInputsChecked) {
  const lines = sums.toString('utf8').trimEnd().split('\n');
  const outputs = browserOutputs.map(path => {
    const matches = lines.filter(line => line.endsWith('  ' + path));
    assert.equal(matches.length, 1, 'Expected one checksum for ' + path);
    const digest = matches[0].slice(0, 64);
    assert.match(digest, /^[a-f0-9]{64}$/);
    assert.equal(matches[0], digest + '  ' + path);
    return ['sites/dist/' + path, digest];
  });
  assert.deepEqual(parse(bytes), {
    schema:'caw-sepolia-browser-review/1', chainId:11155111,
    publicDeployment:'BLOCKED', independentReview:'PENDING', fundedInputsChecked,
    sourceSha256:Object.fromEntries(browserSources.map(path => [path, files[path]])),
    outputSha256:Object.fromEntries(outputs)
  }, 'Browser inventory differs from checked sources or site checksums');
}

export function checkContracts(bytes, build, files) {
  const review = parse(bytes);
  const pins = parse(build);
  assert.equal(review.schema, 'caw-sepolia-contract-review/1');
  assert.equal(review.chainId, 11155111);
  assert.equal(review.status, 'BLOCKED');
  assert.equal(review.deploymentEnabled, false);
  assert.equal(review.fundedBuildSha256, sha(build));
  assert.equal(review.fundedBuildSha256, '5c0d85a3069dad23305dd0b7502968ee1da80392a3b4600503e9151cb3dd4f38',
    'Frozen funded compiler pins changed');
  assert.deepEqual(review.creationOrder, roles);
  assert.deepEqual(Object.keys(review.contracts), roles);
  assert.deepEqual(review.compiler.lockfilesSha256, {
    'package-lock.json': files[consoleDir + 'package-lock.json'],
    'registration/package-lock.json': files[consoleDir + 'registration/package-lock.json']
  });
  for (const role of roles) {
    const contract = review.contracts[role];
    assert.equal(contract.address, null);
    assert.equal(contract.deployedRuntimeKeccak256, null);
    assert.equal(contract.abiSha256, sha(JSON.stringify(contract.abi)), role + ' ABI drift');
    for (const input of contract.constructor.inputs) assert.equal(input.value, null);
    const immutableReferences = Object.values(contract.immutables).flatMap(binding => {
      assert.equal(binding.value, null);
      return binding.ranges;
    }).sort((a,b) => a.start - b.start);
    const {creationSha256, templateSha256, abiSha256} = contract;
    assert.deepEqual({creationSha256, templateSha256, abiSha256, immutableReferences},
      pins[role], role + ' compiler inventory mismatch');
  }
}

export function buildManifest() {
  const files = Object.fromEntries(inputs.map(path => [path, sha(read(path))]));
  const candidate = checkCandidate(read(sepolia + 'candidate.json'));
  assert.equal(candidate.sepolia, 'BLOCKED');
  assert.equal(candidate.deploymentEnabled, false);
  assert.equal(candidate.candidateSha256, files[sepolia + 'candidate.json']);
  assert.equal(candidate.fundedInputsSha256, files[sepolia + 'funded-inputs.json']);
  checkBrowser(read(sepolia + 'browser/review.json'), read('sites/SHA256SUMS'), files, candidate.fundedInputsChecked);
  checkContracts(read(sepolia + 'review/contracts.json'), read(sepolia + 'funded-build.json'), files);
  for (const path of inputs) assert.equal(sha(read(path)), files[path], 'Changed during review: ' + path);
  return Buffer.from(JSON.stringify({
    schema:'caw-sepolia-review-package/1', chainId:11155111, scope:'funded-social-tCAW',
    publicDeployment:'BLOCKED', independentReview:'PENDING', deploymentEnabled:false,
    signingEnabled:false, broadcastEnabled:false, walletEnabled:false,
    localInputsChecked:candidate.localInputsChecked, fundedInputsChecked:candidate.fundedInputsChecked,
    sourceSha256:files
  }, null, 2) + '\n');
}

// The stored manifest is compared as opaque bytes. Never evaluate claims from it.
export function checkPackage(actual) {
  const expected = buildManifest();
  assert.ok(expected.equals(actual), 'Review package drift. Compare the checked revision and source hashes.');
  return evaluateStage(sha(expected));
}

if (import.meta.main ?? (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.length && !(args.length === 1 && args[0] === '--record'))
      throw Error('Usage: node release/sepolia/review/package.mjs [--record]');
    const stat = lstatSync(output, {throwIfNoEntry:false});
    if (stat) assert.ok(stat.isFile() && stat.nlink === 1, 'Expected a regular standalone manifest');
    if (args.length) writeFileSync(output, buildManifest());
    const result = checkPackage(readFileSync(output));
    console.log(JSON.stringify({...result, sourceFiles:inputs.length, recorded:args.length === 1,
      compilerRebuilt:false, browserRebuilt:false, independentReview:'PENDING'}, null, 2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
