import { createHash, KeyObject, verify } from 'node:crypto';

// Evidence only. Nothing here unlocks the preparation record or calls a wallet.
export const requirements = Object.freeze({
  REVIEWED_CANDIDATE: Object.freeze([
    'publicDecisions', 'reproducibleBuild', 'contractsAndAuthority', 'accountingAndTransfer',
    'browserAndRelay', 'deploymentPlan', 'reviewDisposition'
  ]),
  PILOT_DEPLOYMENT: Object.freeze([
    'sepoliaDeploymentRecord', 'authenticatedCheckpoint', 'deploymentReceipts',
    'runtimeAndImmutables', 'tokenAndAuthority', 'independentDeploymentReplay'
  ]),
  PUBLIC_TESTNET_READY: Object.freeze([
    'testAssetAccess', 'publicClientMobileAndDesktop', 'threePartyAcceptance',
    'fundedHandoffAndWithdrawal', 'independentExecutionAndState', 'cleanRecovery',
    'withoutBuilderServices', 'publicReviewDisposition'
  ])
});
const stages = Object.keys(requirements);
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const validHash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
function requireCheck(condition, message) {
  if (!condition) throw new Error('Sepolia review: ' + message);
}
function fields(value, names) {
  requireCheck(value && Object.getPrototypeOf(value) === Object.prototype &&
    Object.keys(value).length === names.length && names.every(name => Object.hasOwn(value, name)),
    'expected exactly ' + names.join(', '));
}
function reviewerId(key) {
  requireCheck(key instanceof KeyObject && key.type === 'public' &&
    key.asymmetricKeyType === 'ed25519', 'expected a trusted Ed25519 public key');
  return hash(key.export({ format: 'der', type: 'spki' }));
}

// Produces bytes for independent inspection. Computing these hashes proves no claim.
export function reviewStatement(packageSha256, stage, previous, artifacts, reviewers) {
  requireCheck(validHash(packageSha256), 'invalid package SHA-256');
  requireCheck(stages.includes(stage) && (stage === stages[0] ? previous === null : validHash(previous)),
    'invalid stage or predecessor');
  requireCheck(Array.isArray(reviewers) && reviewers.length > 0, 'no trusted reviewers');
  const keys = Array.from(reviewers, reviewerId).sort();
  requireCheck(new Set(keys).size === keys.length, 'duplicate reviewer');
  fields(artifacts, requirements[stage]);
  const context = ['caw-sepolia-review/1', 11155111, 'funded-social-tCAW', packageSha256, stage, previous];
  const evidence = requirements[stage].map(name => {
    const bytes = artifacts[name];
    requireCheck(bytes instanceof Uint8Array && bytes.byteLength > 0, 'missing bytes for ' + name);
    return [name, hash(bytes)];
  });
  const bytes = Buffer.from(JSON.stringify([...context, evidence, keys]));
  return { bytes, sha256: hash(bytes), evidence };
}

// Third argument belongs to the independent checker, never to the submitted package.
// Each local policy supplies required public keys and independently validated evidence
// digests for this exact package, stage and predecessor. No built-in reviewer roster.
export function evaluateStage(packageSha256, submission = {}, trusted = new Map()) {
  requireCheck(validHash(packageSha256), 'invalid package SHA-256');
  fields(submission, submission && Object.hasOwn(submission, 'rounds') ? ['rounds'] : []);
  const rounds = Object.hasOwn(submission, 'rounds') ? submission.rounds : [];
  requireCheck(Array.isArray(rounds) && rounds.length <= stages.length, 'invalid review rounds');
  let previous = null;
  for (const [index, round] of rounds.entries()) {
    const stage = stages[index];
    fields(round, ['artifacts', 'approvals']);
    const policy = trusted instanceof Map && trusted.get(stage);
    requireCheck(policy && policy.packageSha256 === packageSha256 && policy.previous === previous &&
      policy.checked instanceof Map, 'missing independent checks for ' + stage);
    const statement = reviewStatement(packageSha256, stage, previous, round.artifacts, policy.reviewers);
    for (const [name, digest] of statement.evidence) {
      requireCheck(policy.checked.get(name) === digest, 'missing or mismatched check for ' + name);
    }
    fields(round.approvals, policy.reviewers.map(reviewerId));
    for (const key of policy.reviewers) {
      const signature = round.approvals[reviewerId(key)];
      requireCheck(typeof signature === 'string' && /^[a-f0-9]{128}$/.test(signature) &&
        verify(null, statement.bytes, key, Buffer.from(signature, 'hex')), 'invalid approval for ' + stage);
    }
    previous = statement.sha256;
  }
  const nextStage = stages[rounds.length] ?? null;
  return {
    packageSha256, stage: stages[rounds.length - 1] ?? 'PREPARATION', statementSha256: previous,
    nextStage, outstanding: requirements[nextStage] ?? [],
    walletEnabled: false, signingEnabled: false, deploymentEnabled: false, broadcastEnabled: false
  };
}
