import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { evaluateStage, requirements, reviewStatement } from './stage-gate.mjs';

const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const pkg = sha256('synthetic package');
const other = sha256('different synthetic package');
const stages = Object.keys(requirements);

// Ephemeral test keys and synthetic checker results, never release evidence.
function fixture() {
  const pairs = [generateKeyPairSync('ed25519'), generateKeyPairSync('ed25519')];
  const reviewers = pairs.map(pair => pair.publicKey);
  const trusted = new Map();
  const rounds = [];
  let previous = null;
  for (const stage of stages) {
    const checked = new Map();
    const artifacts = {};
    for (const name of requirements[stage]) {
      artifacts[name] = Buffer.from('synthetic ' + name);
      checked.set(name, sha256('synthetic ' + name));
    }
    trusted.set(stage, { packageSha256: pkg, previous, checked, reviewers });
    const statement = reviewStatement(pkg, stage, previous, artifacts, [...reviewers].reverse());
    const approvals = {};
    for (const { publicKey, privateKey } of pairs) {
      const id = sha256(publicKey.export({ format: 'der', type: 'spki' }));
      approvals[id] = sign(null, statement.bytes, privateKey).toString('hex');
    }
    rounds.push({ artifacts, approvals });
    previous = statement.sha256;
  }
  return { rounds, trusted };
}

test('unsigned package stays in preparation and no submitted status or policy is accepted', () => {
  const result = evaluateStage(pkg);
  assert.equal(result.stage, 'PREPARATION');
  assert.equal(result.statementSha256, null);
  assert.equal(result.nextStage, 'REVIEWED_CANDIDATE');
  assert.deepEqual(result.outstanding, requirements.REVIEWED_CANDIDATE);
  assert.throws(() => evaluateStage(''), /SHA-256/);
  for (const claim of [{ status: 'READY' }, { rounds: [], trusted: {} }, { deploymentEnabled: true },
    { rounds: null }, { rounds: Array(4) }]) assert.throws(() => evaluateStage(pkg, claim));
  const { rounds } = fixture();
  assert.throws(() => evaluateStage(pkg, { rounds }), /independent checks/);
});

test('only consecutive reviewed evidence advances the stage, never activation', () => {
  const { rounds, trusted } = fixture();
  for (let count = 0; count <= rounds.length; count++) {
    const result = evaluateStage(pkg, { rounds: rounds.slice(0, count) }, trusted);
    assert.equal(result.stage, ['PREPARATION', ...stages][count]);
    assert.equal(result.nextStage, stages[count] ?? null);
    assert.deepEqual(result.outstanding, requirements[stages[count]] ?? []);
    for (const flag of ['walletEnabled', 'signingEnabled', 'deploymentEnabled', 'broadcastEnabled']) {
      assert.equal(result[flag], false);
    }
  }
  assert.throws(() => evaluateStage(pkg, { rounds: rounds.slice(1) }, trusted), /expected exactly/);
  trusted.get(stages[2]).previous = other;
  assert.throws(() => evaluateStage(pkg, { rounds }, trusted), /independent checks/);
});

test('all mandatory proof digests must match separate checks for this package', () => {
  const { rounds, trusted } = fixture();
  for (const stage of stages) {
    const { checked } = trusted.get(stage);
    for (const [name, digest] of [...checked]) {
      checked.delete(name);
      assert.throws(() => evaluateStage(pkg, { rounds }, trusted), new RegExp(name));
      checked.set(name, digest);
    }
  }
  rounds[1].artifacts.deploymentReceipts = Buffer.from('different receipts');
  assert.throws(() => evaluateStage(pkg, { rounds }, trusted), /check for deploymentReceipts/);
  trusted.get(stages[1]).checked.set('deploymentReceipts', sha256('different receipts'));
  assert.throws(() => evaluateStage(pkg, { rounds }, trusted), /invalid approval/);
});

test('signatures cannot follow a package change, alternate predecessor or reviewer substitution', () => {
  const { rounds, trusted } = fixture();
  const first = trusted.get(stages[0]);
  first.packageSha256 = other;
  assert.throws(() => evaluateStage(other, { rounds }, trusted), /invalid approval/);
  first.packageSha256 = pkg;
  const [a, b] = first.reviewers;
  first.reviewers = [];
  assert.throws(() => evaluateStage(pkg, { rounds }, trusted), /no trusted reviewers/);
  first.reviewers = [a, a];
  assert.throws(() => evaluateStage(pkg, { rounds }, trusted), /duplicate reviewer/);
  first.reviewers = [a, generateKeyPairSync('ed25519').publicKey];
  assert.throws(() => evaluateStage(pkg, { rounds }, trusted), /expected exactly/);
  first.reviewers = [a, b];
  const second = reviewStatement(pkg, stages[1], other, rounds[1].artifacts, [a, b]);
  assert.notEqual(second.sha256, trusted.get(stages[2]).previous);
  rounds[2].approvals = rounds[1].approvals;
  assert.throws(() => evaluateStage(pkg, { rounds }, trusted), /invalid approval/);
  delete rounds[0].approvals[Object.keys(rounds[0].approvals)[0]];
  assert.throws(() => evaluateStage(pkg, { rounds }, trusted), /expected exactly/);
});
