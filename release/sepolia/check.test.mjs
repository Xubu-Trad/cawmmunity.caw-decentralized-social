import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkCandidate } from './check.mjs';

const bytes = readFileSync(new URL('./candidate.json', import.meta.url));
const plan = JSON.parse(bytes);
const word = '0x' + '42'.repeat(32);
const address = '0x' + '42'.repeat(20);

function reject(change, pattern = /blocked Sepolia plan/) {
  const changed = structuredClone(plan);
  change(changed);
  assert.throws(() => checkCandidate(Buffer.from(JSON.stringify(changed))), pattern);
}

test('the reviewed input set reproduces a blocked report with the historical mismatch intact', () => {
  const report = checkCandidate(bytes);
  assert.equal(report.sepolia, 'BLOCKED');
  assert.equal(report.deploymentEnabled, false);
  assert.equal(report.localInputsChecked, 27);
  assert.equal(report.capturedTokenRuntimeKeccak256, plan.localOnly.capturedTokenRuntimeKeccak256);
  assert.equal(report.exactUnpatchedRuntimeMatch, false);
  assert.deepEqual(report.blockers, plan.blockers);
  assert.equal(report.candidateSha256, '973d7e8a45bb33f71cfbb0ece6599a73d0824f6459415314f188bf3dd7fa1fae');
});

test('chain substitutions, host changes and removing blockers are rejected', () => {
  for (const chain of ['0x1', '0x539', 11155111, null]) reject(p => { p.chainId = chain; });
  reject(p => { p.localOnly.chainId = p.chainId; });
  for (const role of Object.keys(plan.sites)) reject(p => { p.sites[role] = 'example.invalid'; });
  reject(p => { p.status = 'READY'; });
  reject(p => { p.blockers.pop(); });
});

test('neither a configuration flag nor an additional field can enable a wallet or transport', () => {
  for (const field of ['walletEnabled', 'signingEnabled', 'broadcastEnabled', 'deploymentEnabled']) {
    reject(p => { p[field] = true; });
    reject(p => { delete p[field]; });
  }
  reject(p => { p.rpcUrls = ['https://example.invalid']; });
  reject(p => { p.rpc = 'http://127.0.0.1:8545'; });
  reject(p => { p.contracts.registry.proxy = address; });
});

test('test token, contract, checkpoint and acceptance claims cannot be filled in', () => {
  reject(p => { p.testToken.address = '0xf3b9569f82b18aef890de263b84189bd33ebe452'; });
  reject(p => { p.testToken.runtimeKeccak256 = p.localOnly.capturedTokenRuntimeKeccak256; });
  reject(p => { p.testToken.decimals = 18; });
  for (const name of Object.keys(plan.contracts)) {
    reject(p => { delete p.contracts[name]; });
    for (const key of Object.keys(plan.contracts[name])) {
      reject(p => { p.contracts[name][key] = key === 'address' ? address : word; });
    }
  }
  reject(p => { p.checkpoint.blockHash = word; });
  reject(p => { p.evidence.publicDecisionRecord = 'accepted'; });
  reject(p => { p.evidence.receiptBundleSha256 = word.slice(2); });
});

test('custody policy requires V4, an immutable domain per deployment and a one-day window', () => {
  reject(p => { p.custody.format = 'V3'; });
  reject(p => { p.custody.deploymentDomain = p.sites.plannedTestnet; });
  reject(p => { p.custody.maxWindowSeconds++; });
});

test('local source, lockfile, runtime and fixture pin substitutions are rejected', () => {
  reject(p => { p.localOnly.capturedTokenRuntimeKeccak256 = word; });
  reject(p => { p.localOnly.inputSha256['../../unused'] = word.slice(2); });
  for (const file of Object.keys(plan.localOnly.inputSha256)) {
    reject(p => { delete p.localOnly.inputSha256[file]; });
    reject(p => { p.localOnly.inputSha256[file] = word.slice(2); }, /Local SHA-256 mismatch/);
  }
});

test('rejects duplicate decoded keys, malformed UTF-8, invalid JSON and oversized candidates', () => {
  const duplicate = bytes.toString().replace('{', '{"\\u0073tatus":"READY",');
  assert.throws(() => checkCandidate(Buffer.from(duplicate)), {code: 'BOUNDED_JSON_DUPLICATE_KEY'});
  assert.throws(() => checkCandidate(Buffer.from([255])), {code: 'ERR_ENCODING_INVALID_ENCODED_DATA'});
  assert.throws(() => checkCandidate(Buffer.from('{')), {code: 'BOUNDED_JSON_SYNTAX'});
  assert.throws(() => checkCandidate(Buffer.alloc(16385, 32)), {code: 'BOUNDED_JSON_LIMIT'});
});

test('CLI distinguishes local consistency, blocked readiness and invalid invocation', () => {
  const script = fileURLToPath(new URL('./check.mjs', import.meta.url));
  const run = (...args) => spawnSync(process.execPath, [script, ...args], {encoding: 'utf8'});
  const inspection = run(), gate = run('--require-ready');
  assert.equal(inspection.status, 0, inspection.stderr);
  assert.equal(gate.status, 2, gate.stderr);
  assert.equal(inspection.stdout, gate.stdout);
  assert.equal(JSON.parse(gate.stdout).sepolia, 'BLOCKED');
  assert.equal(run('--deploy').status, 1);
  assert.equal(run('--require-ready', '--force').status, 1);
});

test('A rehearsal cannot attest a public deployment or change the reviewed limits', () => {
  for (const key of Object.keys(plan.rehearsal)) {
    reject(p => { delete p.rehearsal[key]; });
    reject(p => { p.rehearsal[key] = word; });
  }
  reject(p => { p.rehearsal.address = address; });
});
