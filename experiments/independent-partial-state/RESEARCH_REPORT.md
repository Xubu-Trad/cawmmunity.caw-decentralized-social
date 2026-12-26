# OI-09 R-03 — Research Report

## 1. Research objective

The question is whether authenticated partial state is sufficient to compute a short, dependent sequence of block transitions. This is a narrower question than building a complete Ethereum client or a CAW receiver.

Consider a selected synthetic parent header H0, two successive producer headers H1 and H2, and the ordered signed transaction bodies for blocks B1 and B2. The sparse implementation (P) starts with an authenticated union of the account, code and storage witnesses needed by the interval. The full-state implementation (R) independently builds the same H0 state from a complete allocation. Neither should use a producer post-state or a child receipt to compute its result.

The important extra step beyond a singleton witness update is the handoff. B2 must start from the state computed by B1 in each implementation, including the updated trie, slot, balances, nonces and gas context. A populated account subtree outside the touched paths should remain represented by an authenticated hash in P rather than being opened or replaced.

The intentionally small research profile has two ordered legacy transactions in B1 and one in B2, an existing sender, an existing contract, a distinct existing fee beneficiary and one nonzero storage slot. Each call increments the same slot. It uses a synthetic London execution schedule with explicitly declared no-reward finalization, no ommers, no withdrawals and no later-fork system operations. The supported positive path has a small straight-line opcode set and no external calls or emitted logs. This is not a claim about canonical public-chain London consensus or arbitrary EVM execution.

For each of the two blocks, the proposed experiment compares six header fields:

| Field | Evidence sought |
| --- | --- |
| Transaction Root | Reconstructed from the ordered raw signed body. |
| Receipt Root | Reconstructed from receipts actually derived during execution, including block-cumulative gas. |
| State Root | Independently derived after the declared block finalization. |
| Gas Used | Derived from execution and reconciled with the receipt gas counters. |
| Logs Bloom | Derived from execution; only the empty-log case is in the proposed profile. |
| Base Fee | Derived from the parent context; for B2, use B1's actual finalized computed gas, not an archived child value. |

In addition, record consecutive state continuity and opaque subtree preservation. Root equality alone does not establish that intermediate state was carried or that an opaque subtree was never opened. The latter requires input-inventory and read-set evidence in addition to commitment equality.

H0 binds the starting state relative to the selected header. H1 and H2 must be independently produced comparison targets, not headers constructed from the P or R answers. The profile, input identities and comparison rules should be set before the comparison; header linkage and body/context binding must also be checked.

## 2. Background and incremental contribution

[PR #54](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/54) reported a restricted independent Python implementation and a go-ethereum v1.17.5 reference for five retained synthetic fixtures (native transfer, storage increment, revert, storage clear and London refund cap). The reported state and receipt commitments agreed in those cases. The published review recorded PASS_WITHIN_SCOPE, not a general state-transition certificate.

The [public evidence description](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/54#issuecomment-7401375756) and [maintainer's reproduction report](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/54#issuecomment-7431160663) record a fresh checkout reproduction of the pinned Python revision, 127/127 manifest entries and 22/22 regression tests. This is a separate operator's reproduction of the published restricted checks. It did not independently rerun the historical Anvil binary or authenticate an external checkpoint, and it does not claim a new independent execution engine.

The five cases are individual parent/child pairs, not a linked two-block interval. An earlier review also reported that the historical parent roots could be rebuilt from the witnessed accounts in those small cases; the evidence of genuinely opaque state came from separate synthetic controls. It would be incorrect to infer dependent two-block sparse execution from the five historical comparisons.

Other relevant precedents include [PR #26](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/26), which reported full-state replay across consecutive blocks, and the [PR #37 cross-engine comparison](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/37#issuecomment-7100399050), which reported agreement between independent replay engines despite a mismatch with the retained producer headers. These motivate keeping strict producer-header comparison distinct from agreement between two implementations.

## 3. Reported R-03 development observations

The following are reported observations from the existing development and independent audit reports. No R-03 executable artifacts or raw audit records are distributed with this research note. The note does not rerun the tests, recompute roots, or independently verify the byte-level audit archives.

| Evidence | Reported result | Scope |
| --- | --- | --- |
| P R04 independent development audit | Four newly generated synthetic worlds completed and matched the original independent A1 oracle and the auditor's additional derivation. | P with its audit reference paths; not a paired P/R execution or producer-header comparison. |
| P continuity and opacity | Reported agreement for the three roots, gas, bloom and base fees, transaction-boundary state observations, B1-to-B2 carry and opaque references. One case included a populated multi-account opaque branch. | Python-level input/read observations and independent root construction, not enforced OS-level access denial. |
| P computation surface and controls | Reported the intended fixed primitive call surface in the observed paths, and distinguished deliberately incorrect state/gas/opacity paths in test controls. An accounting mutation passed internal checks and was detected by the external oracle. | A bounded audit of the candidate and test-only controls, not exhaustive dynamic coverage. |
| R baseline independent development audit | Two independently generated synthetic worlds matched an audit-owned Python oracle against the EthereumJS-based full-state implementation. Sequential execution on its own live state manager was observed. | These were different worlds from P's. Not the same P/R input, nor a producer-header comparison. |
| R negative and mutation observations | 18 unmodified-candidate process cases were reported: 16 matched the audit expectations and two had classification disagreements. Eight additional disposable-copy cases were used for controls, including one deliberately incorrect fee-source result detected by the independent oracle. | Not 26 passing cases; mutation runs are separate from observations on the unmodified candidate. |

The positive computation observations motivate the research question. They do not close the original hypothesis. Both the P R04 independent audit and R baseline independent audit recommended CORRECTION_REQUIRED. The R R01 completion and subsequent verification are UNCONFIRMED. The unresolved issues are summarized in [Known limitations](KNOWN_LIMITATIONS.md).

An important lesson is that two fee computations can agree while consuming the same wrong parent gas value. A future experiment should reconcile per-transaction gas accumulation, B1's finalized gas and the input actually consumed by B2, even if a substituted source happens to produce the same numeric fee. Likewise, independent comparison is valuable because internal conservation checks alone can miss a correlated accounting error.

## 4. Unestablished hypothesis and suspension

The planned original sealed experiment has been suspended without execution. There has been no R-03 run in which P, R and the producer headers were compared for one admitted consecutive interval. The original hypothesis remains UNESTABLISHED; neither proof nor a definitive counterexample has been established for it.

An auxiliary comparison component and a strongly confined execution environment were considered. Their planned roles were principally to strengthen independence, provenance and access-control assurance. The environment could not establish the required enforced confinement, and the comparison role did not enter implementation. Completing these systems would add a distinct infrastructure project to the narrow computation experiment. The research is being documented rather than treating that work as a prerequisite for peer review.

This does not retroactively establish outcome-blind execution, resolve findings, or reduce the criteria for the original sealed claim. A transparent experiment on new, non-secret synthetic inputs would be a different experiment with an explicitly weaker execution-assurance claim.

## 5. Open research questions

1. Can a witness union authenticated under one parent remain sufficient for both dependent blocks without recovering an opaque subtree?
2. Can independent sparse and complete-state calculations agree with independently obtained raw producer headers at both heights under exactly the same declared profile?
3. Can evaluation distinguish stale state, an incorrect gas-source handoff, missing or incorrect proofs, and a genuine producer/header mismatch at their intended boundaries?
4. What minimal observations distinguish opaque-reference preservation from a calculation that reconstructs the whole state or copies a post-state? Which shared export, decode or execution components could hide a correlated error?

These questions can be examined with a newly chosen synthetic fixture, a different implementation, or a critique of the existing assumptions. No participation is required. Failure to reproduce a documented claim, or a carefully diagnosed counterexample, is valuable research evidence.

A potential CAW application is better understanding of what a future read-only state-verification component can reconstruct from authenticated evidence. This is not a verification of account authority, public-chain canonicality, token custody, recovery actions, or production safety. OI-01 and OI-09 remain OPEN.

## 6. References

- [OI-09 R-02: PR #54 and published evidence](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/54)
- [Consecutive full-state replay: PR #26](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/26)
- [Cross-engine agreement and strict header disagreement: PR #37 comment](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/37#issuecomment-7100399050)
- [EIP-1559: base-fee rules](https://eips.ethereum.org/EIPS/eip-1559)
- [EIP-1186: account and storage proof format](https://eips.ethereum.org/EIPS/eip-1186)

The R-03 specification and development audit reports were used to prepare this summary, but are not public source files in this contribution. Their observations are explicitly reported rather than independently reproduced here. The public R-02 reproduction route and the proposed R-03 research protocol are separate: see [Reproduction](REPRODUCTION.md).
