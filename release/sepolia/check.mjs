import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { parseBoundedJson } from '../../public/bounded-json.mjs';
import { keccak256Hex } from '../../reference/keccak256.mjs';
import { verifyFundedInputs } from './funded-inputs.mjs';
const testTokenRuntimeHash = '0x00509ca7bafaa5dd4b946522dd8c4c6f341eb73306120262525e0c225263c37f';
const testTokenCreationHash = '0x29c8dc67f3d57c6c97060b0552358c460987d4a7fa75ff11f4b98b46ffd4ce4c';

const registration = 'integration/local-console/registration/';
const capture = 'reference/fixtures/caw-token-publicnode.json';
const tokenSource = 'experiments/token-source/StandardERC20.sol';
const review = 'experiments/token-source/compilation-review.json';
const localRuntime = registration + 'disposable-runtime.json';
const runtimeKeccak256 = '0x6ee560d3e6b1f881a8711e0be0b30a0e8e0cf8b915ce8f75ea05002126c94256';

// Only open repository paths chosen here. No path or endpoint comes from a candidate.
const inputs = [
  tokenSource, review, capture, 'experiments/account-authority/CawAccountCustodyProbe.sol',
  'experiments/account-authority/authority-build.json', 'integration/local-console/UsernameTerms.sol',
  'integration/local-console/package-lock.json', registration + 'package-lock.json', localRuntime,
  ...['UsernameRegistration', 'CawUsernameRegistration', 'StakedNamePosts', 'PaidLikes',
    'PaidReCAWs', 'PaidFollows', 'quantum/CawPostQuantumCustody', 'quantum/CawUsernameCustody']
    .map(name => registration + name + '.sol'),
  registration + 'single-post-proof.mjs', registration + 'multi-post-proof.mjs',
  'reference/ethereum-block-transactions.mjs',
  ...['TestCaw.sol','test-token.mjs','PaidLikes.sol','social-build.mjs',
    'test-post-inclusion.mjs','test-registration.mjs','test-social.mjs']
    .map(name => registration + 'sepolia/' + name)
];
const sha256 = bytes => createHash('sha256').update(bytes).digest('hex');
const decode = bytes => new TextDecoder('utf-8', {fatal: true, ignoreBOM: true}).decode(bytes);
const emptyContract = {address: null, deploymentTxHash: null, deploymentBlockHash: null, runtimeKeccak256: null};
const emptyCustody = {...emptyContract, deploymentDomain: null, keyHash: null};

// Local compiler pins cannot fill public evidence or enable a deployment.
const plan = {
  schema: 'caw-sepolia-preparation/3', network: 'ethereum-sepolia', chainId: '0xaa36a7', status: 'BLOCKED',
  sites: {public: 'cawmmunity.tech', docs: 'cawmmunity.codes', plannedTestnet: 'testnet.cawmmunity.tech'},
  rpcUrls: [], walletEnabled: false, signingEnabled: false, deploymentEnabled: false, broadcastEnabled: false,
  blockers: [
    'CANDIDATE_REVIEW_PENDING', 'PUBLIC_CLIENT_AND_CHECKPOINT_PENDING',
    'INDEPENDENT_REPLAY_PENDING', 'PUBLIC_DECISIONS_PENDING', 'PUBLIC_DEPLOYMENT_MISSING'
  ],
  rehearsal: {
    chainId: 11155111, network: 'isolated-anvil', token: 'tCAW', decimals: 18,
    testTokenRuntimeHash, testTokenCreationHash, grants: 10000, grantTokens: '2000000000000',
    deploymentOrder: ['TestCaw', 'CawUsernameRegistration', 'FundedNames', 'FundedWallet'],
    publication: 'ledger-author-at-publication', staking: 'weighted-tree-excludes-paying-owner',
    earnings: 'credited-to-current-name', browserChainId: 1337, publicWalletTested: false,
    feeUnits: 'whole-tCAW', fees: {publish:5000, like:2000, reCAW:4000, follow:30000},
    direct: {publish:0, like:1600, reCAW:2000, follow:24000}
  },
  checkpoint: {blockNumber: null, blockHash: null, independentSource: null},
  testToken: {...emptyContract, sourceSha256: null, decimals: null, supplyAndAuthorityRecord: null},
  contracts: {
    registry: emptyContract, fundedNames: emptyContract, fundedWallet: emptyCustody
  },
  custody: {format: 'FundedNameTrialV1', transferFormat: 'CommunityCawTransferV4',
    deploymentDomain: 'immutable-nonzero-bytes32-per-deployment', maxWindowSeconds: 86400},
  evidence: {
    reviewedBuildSha256: null, constructorArgumentsSha256: null, receiptBundleSha256: null,
    independentReplaySha256: null, publicDecisionRecord: null
  }
};

export function checkCandidate(bytes) {
  const candidate = parseBoundedJson(decode(bytes), 16384);
  const pins = candidate?.localOnly?.inputSha256;
  const fundedInputsSha256 = candidate?.localOnly?.fundedInputsSha256;
  const localOnly = {chainId: '0x539', capturedTokenRuntimeKeccak256: runtimeKeccak256,
    inputSha256: pins, fundedInputsSha256};
  if (!isDeepStrictEqual(candidate, {...plan, localOnly}) ||
      typeof fundedInputsSha256 !== 'string' || !/^[0-9a-f]{64}$/.test(fundedInputsSha256) ||
      !isDeepStrictEqual(Object.keys(pins ?? {}).sort(), [...inputs].sort())) {
    throw Error('Expected the blocked Sepolia plan, empty evidence and exact local input list.');
  }

  const records = new Map();
  for (const file of inputs) {
    const raw = readFileSync(new URL('../../' + file, import.meta.url));
    if (sha256(raw) !== pins[file]) throw Error('Local SHA-256 mismatch for ' + file);
    if ([capture, review, localRuntime].includes(file)) records.set(file, parseBoundedJson(decode(raw)));
  }
  const captured = records.get(capture), compiled = records.get(review), fixture = records.get(localRuntime);
  const code = captured.calls.filter(call => call.request.method === 'eth_getCode');
  if (code.length !== 1 || code[0].request.params[0] !== captured.token ||
      code[0].request.params[1] !== captured.block_number ||
      keccak256Hex(code[0].response.result) !== runtimeKeccak256 ||
      fixture.chainId !== localOnly.chainId || fixture.contracts.token.address.toLowerCase() !== captured.token ||
      fixture.contracts.token.runtimeKeccak256 !== runtimeKeccak256 ||
      compiled.source_sha256 !== pins[tokenSource] || compiled.observed_runtime_keccak256 !== runtimeKeccak256 ||
      compiled.exact_unpatched_runtime_match !== false) {
    throw Error('The retained local token evidence has changed.');
  }
  const fundedInputsChecked = verifyFundedInputs(fundedInputsSha256);
  return {
    candidateSha256: sha256(bytes), localInputsChecked: inputs.length + fundedInputsChecked,
    fundedInputsSha256, fundedInputsChecked, compiledArtifactsChecked: false,
    capturedTokenRuntimeKeccak256: runtimeKeccak256, exactUnpatchedRuntimeMatch: false,
    rehearsal: candidate.rehearsal, sepolia: 'BLOCKED', deploymentEnabled: false, blockers: candidate.blockers
  };
}

// Earlier Node versions lack import.meta.main. Never silently skip the CLI gate there.
if (import.meta.main ?? (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.length && !isDeepStrictEqual(args, ['--require-ready'])) {
      throw Error('Usage: node release/sepolia/check.mjs [--require-ready]');
    }
    const result = checkCandidate(readFileSync(new URL('./candidate.json', import.meta.url)));
    console.log(JSON.stringify(result, null, 2));
    if (args.length) process.exitCode = 2;
  } catch (error) {
    console.error('Sepolia preparation rejected. ' + error.message);
    process.exitCode = 1;
  }
}
