# External recovery and execution diversity · 14 December 2026

**PREPARATION · public acceptance 0/12 NOT_RUN · cumulative integration HOLD**

[Reproduction instructions](README.md) · [Three-engine report](verified.json) · [Checkpoint sources and their limits](EXTERNAL.md) · [Parent handoff](../onboard/HANDOFF.md)

| Item | Reviewed inputs |
| --- | --- |
| Repository and branch | Xubu-Trad/cawmmunity.caw-decentralized-social · `research/sepolia-execution-diversity` |
| Executable revision | `896416a5cceef21749fad612cd320559484dd7a1` |
| Parent #78 | `bf0ef2392d4136752044c40bc9b0da0540f7a84f` |
| SHA-256 of [24 inputs inventory](SHA256SUMS) | `43e5bce723d57d63918dae428fc769734c0a96b75922324dd8035788e5d7483c` |
| SHA-256 of [report](verified.json) | `14d6b5c38675b15aae35fc7e56cd383b07792e4bb687bd5883fdba002d82433a` |
| Prior input ZIP, unchanged | `c599b4dfb8b3fa569a221d26d794bf32f90fa5c8499ad716cf5c30bcc9d7f24f` |

The documentation commit follows the executable revision. All 404 files checked against #78 matched before publication. The previous verifier and manifest are unchanged.

## Live checkpoint and historical recovery

**PASS_WITHIN_SCOPE.** Two services in the [Sepolia registry](https://github.com/eth-clients/checkpoint-sync-endpoints/blob/main/endpoints/sepolia.yaml), ethPandaOps and ChainSafe, returned epoch 368530. PublicNode confirmed a canonical, finalized, non-optimistic header at slot 11,792,960. The HTTPS clients required valid hostnames, certificate chains and separate, previously measured public-key pins. All three returned the Sepolia genesis identifiers. A deliberately incorrect TLS pin failed before enrollment.

The external checkpoint led back to the older starting slot through execution heights 12,335,737 → 12,327,546 → 12,319,355 → 12,315,964. A separate long replay from the embedded Geth root verified 337 committee rotations and reached finalized slot 11,793,024. With 495 of 512 participants, the signed update also verified using the external checkpoint's committee. The proof from block 12,335,797 to 12,335,739 confirmed the exact observed beacon root. A second live acquisition at slot 11,793,056 also confirmed it via 12,335,828. The committed example uses the first descendant.

**INCOMPLETE for independent operator provenance.** The pins were measured in earlier TLS connections. There was no independent out-of-band authentication of the organizations or publisher signatures. The bootstrap and history providers overlap the checkpoint organizations. The recorded fingerprint detects later substitution only when retained separately by the operator. Downloading this repository does not reproduce the original TLS sessions or select a fresh root. The old embedded checkpoint alone cannot establish current trust.

## Execution results

**PASS_WITHIN_SCOPE.** Geth 1.17.11 reconstructed both historic Sepolia blocks from the separate eth-act archive. Ethrex's native guest at `fc798864956e4c298c993d1926af38a817e3c0ec` and the Python execution specification at `4721bbed3f58027479ff930ba09e8c2ef7fd669e` executed the same raw inputs. Neither received Geth answers. Both returned valid verdicts with identical request commitments, chain ID and schema. An independent JavaScript SSZ implementation matched each request root. These are local executions of public Sepolia data, with no public transaction.

| Block | Geth receipts | Reverted | Ethrex and EELS | Geth-backed state reads |
| --- | ---: | ---: | --- | --- |
| 12,332,195 | 105 | 4 | Agreed | Original beacon transcript digest matched |
| 12,333,044 | 117 | 3 | Agreed | Original beacon transcript digest matched |

The independent guests validate the payload. Geth supplies the individual receipts, accounting and storage proofs. No third independent log-by-log reconstruction, full-node sync, zero-knowledge proof or continuous execution between the nonconsecutive blocks is claimed.

**Rejected evidence.** EELS 21.0.5 returned positive verdicts on both blocks but produced different request roots. These results failed the comparison. The captured archive declares 21.0.7. Its request type uses progressive SSZ and a 4,096-entry bound on versioned hashes. We retained both earlier outputs as [negative tests](execution.test.mjs). Removing the witness while retaining the same request root caused all three engines to reject each control.

## Checks and remaining decisions

- [Build and replay commands](README.md) passed with Node 24.20.0, Go 1.27.5, Rust 1.100.1 and Python 3.12 for EELS. Source staging reproduced the six original crate directories with the documented manifest exclusions. The locked Python installation passed its dependency check. The final comparison matched both earlier block reports exactly after removing the fixed #78 historical starting-slot assumption.
- `node --test --test-concurrency=1 release/sepolia/replay/diverse/*.test.mjs` passed 13/13 with no skips. The tests checked wrong TLS and genesis evidence, finality, bad fingerprints, request framing, wrong verdicts and replacement archive recovery. `node release/sepolia/replay/recovery/package.mjs` and the prior SHA-256 inventory passed.
- The goal is to let a replacement operator verify history without approval from the original host. No contract, economics, sponsor, wallet, visual, messaging or signing policy changed. Browser and physical-device tests were **NOT_RUN**. The reader runs separately from the browser.
- Online collection exposes IP addresses, slot ranges and block interests. Public account history remains linkable. The guests receive the block bytes locally, never the private lookup. Treat the tools, local machine and executable provisioning as trusted. No OS-level isolation or confidentiality of public transactions is claimed.
- **BLOCKED** for a positive public funded CAW transfer. Only public beacon controls were available. Public funded deployment, fresh owner-operated checkpoint evidence, non-overlapping operator proof, long-term availability and independent reproduction of this revision remain open. The local #78 transfer rehearsal is separate evidence.
- Prior review does not approve this revision. F02 remains partly addressed and open, F03 and F04 remain open, and all 14 trial decisions still require review. The formal gates are CANDIDATE_REVIEW_PENDING, PUBLIC_CLIENT_AND_CHECKPOINT_PENDING, INDEPENDENT_REPLAY_PENDING, PUBLIC_DECISIONS_PENDING and PUBLIC_DEPLOYMENT_MISSING.
- Next, request an independent cold run using separately obtained pins and a different archive operator. Compare the exact request and receipt commitments. Once review and authorized deployment permit it, run a real funded transfer through the same gate and independently verify both account epochs and mapped balances. No deployment, merge or public signing was performed.
