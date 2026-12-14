import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { checkCandidate } from './check.mjs';
import { describeFundedArtifacts, verifyFundedArtifacts, roles } from './funded-build.mjs';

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
  assert.equal(report.localInputsChecked, 148);
  assert.equal(report.fundedInputsChecked, 121);
  assert.equal(report.compiledArtifactsChecked, false);
  assert.equal(report.capturedTokenRuntimeKeccak256, plan.localOnly.capturedTokenRuntimeKeccak256);
  assert.equal(report.exactUnpatchedRuntimeMatch, false);
  assert.deepEqual(report.blockers, plan.blockers);
  assert.equal(report.candidateSha256, createHash('sha256').update(bytes).digest('hex'));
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

test('funded actions and V4 transfers keep distinct signatures, domains and a one-day window', () => {
  reject(p => { p.custody.format = 'V4'; });
  reject(p => { p.custody.transferFormat = 'FundedNameTrialV1'; });
  reject(p => { p.custody.deploymentDomain = p.sites.plannedTestnet; });
  reject(p => { p.custody.maxWindowSeconds++; });
});

test('funded release refuses a legacy pool, reordered contracts, changed fees or a public browser claim', () => {
  assert.deepEqual(plan.rehearsal.deploymentOrder,roles);
  assert.deepEqual(Object.keys(plan.contracts),['registry','fundedNames','fundedWallet']);
  reject(p => { p.contracts.posts=p.contracts.fundedNames; });
  reject(p => { p.rehearsal.deploymentOrder.reverse(); });
  reject(p => { p.rehearsal.headerWindow=256; });
  reject(p => { p.rehearsal.browserChainId=11155111; });
  reject(p => { p.rehearsal.publicWalletTested=true; });
  reject(p => { p.rehearsal.fees.like++; });
  reject(p => { p.rehearsal.direct.follow--; });
});

test('funded input list binds ledger, wallet, wallet server, browser UI, reader and replay', () => {
  const raw = readFileSync(new URL('./funded-inputs.json',import.meta.url));
  assert.equal(plan.localOnly.fundedInputsSha256,createHash('sha256').update(raw).digest('hex'));
  const names = Object.keys(JSON.parse(raw));
  assert.equal(names.length,121);
  for (const name of ['FundedNames.sol','FundedWallet.sol','wallet-server.mjs','wallet.html','social.mjs',
    'funded-actions.mjs','lifecycle/reader.mjs','funded-build.json','funded-rehearsal.mjs','replay/execute.mjs',
    'changes.mjs','browser/transaction.mjs','replay/account-change.mjs','verified-funds.mjs'])
    assert.ok(names.some(path=>path.endsWith('/'+name)),name);
  reject(p => { delete p.localOnly.fundedInputsSha256; });
  reject(p => { p.localOnly.fundedInputsSha256='../../unknown'; });
  reject(p => { p.localOnly.fundedInputsSha256=word.slice(2); }, /manifest digest changed/);
});

test('compiler check rejects replacement builds and malformed constructor ranges', () => {
  const deployedBytecode = {object:'00'.repeat(65),immutableReferences:{'3':[{start:1,length:32}]}};
  const example = {abi:[{}],evm:{bytecode:{object:'6000'},deployedBytecode}};
  const artifacts = Object.fromEntries(roles.map(role=>[role,structuredClone(example)]));
  const record = describeFundedArtifacts(artifacts);
  assert.deepEqual(record.FundedWallet.immutableReferences,[{start:1,length:32}]);
  assert.throws(()=>verifyFundedArtifacts(artifacts), /TestCaw compiler output changed/);
  const code = artifacts.FundedNames.evm.deployedBytecode;
  code.object='ff'.repeat(65);
  assert.throws(()=>describeFundedArtifacts(artifacts),/immutable range/);
  code.object=deployedBytecode.object;
  for (const [start,length] of [[1,32],[15,32],[34,32],[33,30],[-1,32]]) {
    code.immutableReferences['4']=[{start,length}];
    assert.throws(()=>describeFundedArtifacts(artifacts),/immutable range/);
  }
  const pins=readFileSync(new URL('./funded-build.json',import.meta.url));
  assert.equal(createHash('sha256').update(pins).digest('hex'),
    '5c0d85a3069dad23305dd0b7502968ee1da80392a3b4600503e9151cb3dd4f38');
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
