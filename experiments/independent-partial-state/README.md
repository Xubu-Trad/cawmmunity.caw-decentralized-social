# OI-09 R-03 — Consecutive Partial-State Execution Research

**Research contribution; documentation only. Original research hypothesis: UNESTABLISHED.**

This directory records a restricted research question, the results reported by earlier development audits, the unresolved findings, and a possible route for independent investigation. It does not release an R-03 implementation, test fixture, executable harness or raw execution evidence. It is not a production receiver or a completed verification of two blocks.

## Why this research?

[PR #54](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/54) reported independent state and receipt commitment reconstruction for individual synthetic parent/child pairs. R-03 asks a different question: can a sparse receiver start from authenticated partial state, carry its own state and gas accounting across two consecutive blocks, and agree with both a separate full-state implementation and the producer's headers, without materializing an opaque subtree?

## Present status

| Item | Status |
| --- | --- |
| Original R-03 hypothesis | **UNESTABLISHED** |
| Original sealed research sequence | SUSPENDED; not executed |
| Partial-state candidate, P R04 independent audit | CORRECTION_REQUIRED |
| Full-state candidate, R baseline independent audit | CORRECTION_REQUIRED |
| R R01 completion | UNCONFIRMED |
| Historical evidence discrepancy, 2P-A1-E01 | OPEN |
| OI-01 / OI-09 | OPEN / OPEN |

The P audit reported positive results in four fresh synthetic worlds. The R audit independently reported positive results in two different synthetic worlds. These were not paired runs on the same input. No R-03 result establishes agreement among P, R and the producer headers for one consecutive interval.

## Documents

- [Research report](RESEARCH_REPORT.md): the question, reported development observations and scientific boundaries.
- [Known limitations](KNOWN_LIMITATIONS.md): unresolved findings, evidence gaps and the distinction between computation and execution assurance.
- [Reproduction and future research](REPRODUCTION.md): published R-02 reproduction references and a prospective, non-executed design for independent research on new synthetic inputs.

The earlier R-02 source and evidence are referenced at their published locations; they are not copied into this contribution. R-03 audit observations are attributed to their reports, but the underlying R-03 sources and raw evidence are not available in this package. The contribution is therefore an open research record and proposal, not an independently reproducible R-03 execution bundle.

Independent checks, alternative implementations, and counterexamples are welcome. Participation, successful reproduction, and eventual integration are not presumed.

## License

Copyright (c) 2026 ahdmesh (to the extent of the contributor's rights). The four newly authored research documents in this directory are contributed under the [MIT License](../../LICENSE); referenced materials retain their existing rights.
