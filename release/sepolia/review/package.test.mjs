import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {buildManifest, checkBrowser, checkContracts, checkPackage} from './package.mjs';

const read = name => readFileSync(new URL(name, import.meta.url));
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const encode = value => Buffer.from(JSON.stringify(value, null, 2) + '\n');

test('browser pins require exactly the expected sources, checksums and blocked scope', () => {
  const bytes = read('../browser/review.json');
  const sums = read('../../../sites/SHA256SUMS');
  const {sourceSha256, fundedInputsChecked} = JSON.parse(bytes);
  const check = (record, checksums = sums) => checkBrowser(record, checksums, sourceSha256, fundedInputsChecked);
  check(bytes);
  for (const mutate of [
    x => x.publicDeployment = 'READY',
    x => x.sourceSha256['../../unlisted'] = sha('test'),
    x => delete x.sourceSha256['release/sepolia/browser/build.mjs'],
    x => x.outputSha256['sites/dist/cawmmunity.codes/proof-reader.js'] = sha('test')
  ]) {
    const record = JSON.parse(bytes);
    mutate(record);
    assert.throws(() => check(encode(record)), /Browser inventory/);
  }
  assert.throws(() => check(bytes, Buffer.concat([sums,sums])), /one checksum/);
});

test('compiler inventory must agree with funded pins and contain no deployed values', () => {
  const bytes = read('contracts.json');
  const pins = read('../funded-build.json');
  const dir = 'integration/local-console/';
  const files = Object.fromEntries(['package-lock.json','registration/package-lock.json']
    .map(name => [dir + name, sha(read('../../../' + dir + name))]));
  checkContracts(bytes, pins, files);
  for (const mutate of [
    x => x.chainId = 1,
    x => x.compiler.lockfilesSha256['package-lock.json'] = sha('test'),
    x => x.contracts.FundedWallet.address = '0x00',
    x => x.contracts.FundedNames.abi.pop(),
    x => x.contracts.TestCaw.creationSha256 = sha('test'),
    x => x.contracts.FundedWallet.immutables.keyHash.ranges.pop(),
    x => x.contracts.CawUsernameRegistration.constructor.inputs[0].value = '0x00'
  ]) {
    const record = JSON.parse(bytes);
    mutate(record);
    assert.throws(() => checkContracts(encode(record), pins, files));
  }
});

test('deterministic package covers transaction, replay and review sources without enabling release', () => {
  const bytes = buildManifest();
  const {sourceSha256} = JSON.parse(bytes);
  const keys = Object.keys(sourceSha256);
  assert.deepEqual(keys, [...keys].sort());
  assert.ok(!keys.includes('release/sepolia/review/manifest.json'));
  for (const path of [
    'integration/local-console/registration/changes.mjs',
    'release/sepolia/browser/transaction.mjs', 'release/sepolia/browser/review.json',
    'release/sepolia/replay/geth/main.go', 'release/sepolia/replay/geth/go.sum',
    'release/sepolia/review/contracts.json', 'release/sepolia/review/rules-v1.md',
    'release/sepolia/review/package.mjs', 'release/sepolia/review/package.test.mjs'
  ]) assert.equal(sourceSha256[path], sha(read('../../../' + path)));
  const result = checkPackage(bytes);
  assert.equal(result.packageSha256, sha(bytes));
  assert.equal(result.stage, 'PREPARATION');
  assert.equal(result.deploymentEnabled, false);
  assert.equal(result.broadcastEnabled, false);
  assert.equal(result.signingEnabled, false);
  assert.equal(result.walletEnabled, false);
});

test('reject edited bytes, activation claims and input substitution without following submitted paths', () => {
  const original = buildManifest();
  for (const mutate of [
    x => x.independentReview = 'APPROVED',
    x => x.deploymentEnabled = true,
    x => x.sourceSha256['../../unlisted'] = sha('test'),
    x => delete x.sourceSha256['release/sepolia/replay/account-change.mjs']
  ]) {
    const record = JSON.parse(original);
    mutate(record);
    assert.throws(() => checkPackage(encode(record)), /Review package drift/);
  }
  assert.throws(() => checkPackage(Buffer.concat([original, Buffer.from(' ')])), /Review package drift/);
});
