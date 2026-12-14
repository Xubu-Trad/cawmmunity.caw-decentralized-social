# Sepolia review stages

**Current stage — PREPARATION.** There are no accepted reviewer keys, approval signatures or complete independent checks for this package. The [preparation checker](../check.mjs) still requires a blocked record. Keep it in the release checks.

[The stage evaluator](stage-gate.mjs) reports which reviews have been evidenced for **one** package of the proposed funded social trial on Ethereum Sepolia (11155111). It cannot authorize deployment, wallet use, signing or broadcasting. A result applies only to the verifier's disclosed review policy. It confers no permanent authority. Private messaging and permanent media storage remain outside this trial.

| Stage | Evidence required to reach this point |
| --- | --- |
| `PREPARATION` | Start with the independently recomputed SHA-256 of the review package. No public activation. |
| `REVIEWED_CANDIDATE` | Record [trial decisions and deviations](rules-v1.md), reproduce the build, check contract powers, accounting and funded transfers, test the browser and relayer, verify the proposed deployment plan and resolve objections for this scope. Acceptance covers a controlled test only. |
| `PILOT_DEPLOYMENT` | Verify the [actual Sepolia deployment](../observer/deployment.md), including network, addresses, authenticated checkpoint, receipts, runtime code, immutable configuration, token distribution and authority. Independently replay deployment. Withhold public promotion. |
| `PUBLIC_TESTNET_READY` | Verify access to test assets, mobile and desktop clients, [three independent participants and the funded handoff](acceptance.md), withdrawal, independent execution and account state, clean recovery, operation without the builder's services and the final public review record. This is a scoped assessment of the trial only. |

## Independent verification procedure

1. Rebuild the package from the reviewed revision and compare its lowercase 64-digit SHA-256. Keep approval rounds outside the package to avoid a circular digest. Call `evaluateStage(packageSha256)` for preparation. The result lists the next stage and its required evidence names in `outstanding`.
2. Use the exported `requirements` list in order. For each name, obtain nonempty bytes for that report or bundle, with reproducible inputs, findings and limitations. Keep failed attempts public. A local chain using the same chain ID, a screenshot and an older revision's review cannot establish pilot or public acceptance.
3. Independently run the required checks against the same package and predecessor. Only after each check succeeds, add its exact artifact SHA-256 to a local `checked` Map keyed by requirement name. Never populate this map by copying the submitter's digest list or by hashing unexamined reports. Record the reviewers required by an openly agreed process for this scope and authenticate their Ed25519 public keys independently. If there is no agreed process or any check is incomplete, stop at the preceding stage.
4. Use `reviewStatement(packageSha256, stage, previous, artifacts, reviewers)` to inspect the exact bytes for approval. The predecessor is `null` at the first review, then the preceding accepted `statementSha256`. Each reviewer signs those bytes separately. The UTF-8 JSON array commits to the format version, network, scope, package digest, stage, predecessor, ordered name and digest pairs, and sorted reviewer key fingerprints. A fingerprint is the lowercase SHA-256 of the DER SPKI public key.
5. Call `evaluateStage(packageSha256, { rounds }, trusted)`. Each consecutive round has only `artifacts` (name to Uint8Array) and `approvals` (fingerprint to lowercase hex signature). Supply `trusted` separately as a local Map from stage to `{ packageSha256, previous, checked, reviewers }`. Reviewers are the required Node public KeyObjects for this round. Every listed key must sign. No roster or quorum is embedded here. Never accept a policy from the submission.
6. Reject errors and withhold the claimed stage. For changed package bytes, begin again at preparation. For changed evidence, repeat that round and its successors. Publish the policy, evidence, limitations and decision record alongside any reported result.

The evaluator checks continuity, evidence digests and signatures offline. It cannot judge the meaning of a report, authenticate a reviewer's identity or establish independence by itself. Supplying fabricated local trust inputs can produce a meaningless result. There is currently no automated source of accepted public evidence. No URLs, commands or executable checks are read from submissions.

From the repository root, run `node --test release/sepolia/review/stage-gate.test.mjs`. Synthetic fixtures exercise all four stages, rejection paths and disabled activation. These fixtures supply no release approvals.
