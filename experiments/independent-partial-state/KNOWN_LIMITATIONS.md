# Known Limitations and Outstanding Findings

The evidence below is limited to the reported development and independent audits of specific candidate revisions. It is not an acceptance decision or a source-level security audit of the code distributed here (there is no R-03 code in this package).

## Status

| Item | Disposition |
| --- | --- |
| Original Research Hypothesis | UNESTABLISHED |
| Original Sealed Research | SUSPENDED |
| P R04 Independent Audit | CORRECTION_REQUIRED |
| R baseline Independent Audit | CORRECTION_REQUIRED |
| R R01 latest completion | UNCONFIRMED |
| 2P-A1-E01 | OPEN |
| OI-01 / OI-09 | OPEN / OPEN |

No same-input P/R/Producer Header result exists in the reported R-03 research position. No formal C01–C12 research control sequence was executed. Pausing work does not resolve any finding or convert a correction requirement into PASS.

## P — partial-state candidate

| Finding / boundary | What the audit reported |
| --- | --- |
| MC-1 | Validation order within a phase did not consistently implement a declared first-error order for inputs with multiple defects. The actual error classification can depend on that order. |
| MC-2 | Some failure locations do not identify the offending input package. A correct rejection and a precise diagnostic are different claims. |
| MC-3 | The intended research-shape admission path was not reached by the supported entry. The synthetic request was denied earlier, rather than demonstrating rejection at the designated disabled-research boundary. This is not evidence of an unauthorized successful execution. |
| Fee-source fault sensitivity | A deliberately incorrect burn-accounting source passed internal checks; an independent oracle detected the incorrect result. Positive agreement does not establish that internal checks identify every incorrect calculation. |
| Opacity observation | No prohibited opaque access was reported within the observed Python paths, and the independent full-root derivation preserved the commitment. Native access, alternate copies and OS-wide exclusion were not established. |

The four positive worlds were new audit-generated development cases, not the original sealed research case or a test shared with the R baseline. The observed fixed call surface is not a universal claim about all reachable behavior.

**2P-A1-E01 remains OPEN.** The later P R04 independent audit reported that its examination of the retained historical mutation archive supported 28 records, 9 detections by the author suite and 20 detections by the A1 suite. The earlier report stated 29/9/22. These counts remain in disagreement; this document does not reconstruct, reconcile, or replace the historical evidence. Neither a new mutation score nor an aggregate passing score is claimed.

## R — full-state candidate

The baseline R independent audit reported two fresh positive synthetic worlds with state and gas continuity, but retained the following corrections or evidence gaps. The labels refer to that audit, not a later candidate.

| Finding | What remains unresolved or limited |
| --- | --- |
| A1-F01 | Some malformed envelopes of a known typed-transaction kind could be classified as valid-but-out-of-scope rather than invalid. |
| A1-F02 | Internal disagreement was in some cases attributed to an environment, invalid input or unsupported execution. The technical cause needs to be distinguished from those categories. |
| A1-F03 | The baseline development adapter did not emit the separately required bounded result manifest. |
| A1-F04 | The appropriate classification for omission of indispensable authenticated code versus a supplied wrong code was not fully settled; this is an ambiguity, not proof that every missing-field case is a defect. |
| A1-F05 / A1-F07 | The observed audit environment was checked separately, but the development entry did not establish immutable runtime enforcement or trusted research authorization. |
| A1-F06 | A test-only wrong-parent-gas mutation could complete despite the internal fee checks agreeing; the independent oracle found the difference. The unmodified positive computation was reported to use the live gas value. |
| 2R-F02 | An earlier extraction-before-verification incident and retained earlier staging state leave a retrospective provenance gap. Later clean reproduction is useful evidence but does not prove that no earlier influence was possible. No contamination or innocence is inferred. |

The limited R01 correction was specified, but its completion report and later independent audit were not confirmed for this contribution. No R01 result, corrected status or readiness is claimed.

## Research execution and independence limits

- The planned separate comparator's Stage A operator report offered conditional ELIGIBLE_WITHIN_SCOPE. The subsequent entry decision found the role ineligible; the operator recommendation and the final entry decision are distinct. No independent comparison implementation or eligible research comparison is established.
- The enforcement launcher was assessed as ENVIRONMENT_BLOCKER for the examined environment. Partial runtime observations did not establish the required combined OS-level isolation, resource enforcement and protected input/output boundary. Its implementation and the original research execution were not completed.
- Distinct implementations, independent operators, withheld expected outcomes and enforced isolation are different forms of assurance. A different AI session or implementation language alone does not prove critical-code independence or lack of outcome exposure.
- New public inputs and results may be known to operators. A public reproduction demonstrates what can be checked from shared artifacts; it does not prove that the operators were outcome-blind. Prospective input selection, separate calculation paths and explicit provenance reduce some risks, not all of them.
- Earlier R-02 results used a deliberately restricted local London profile. The independent reference adjusted the difficulty value to select the intended pre-Merge London rules; the exercised bytecode did not inspect difficulty or randomness. The historical producer binary, public-chain authentication and general production operation were not independently established.

## Exclusions

No R-03 source, audited dependency set, runtime, synthetic fixture bytes, raw test harness or evidence archive is distributed here. As a result, the reported P/R audit runs cannot be independently rerun from this package. The omission is a disclosure and rights boundary, not a statement that the code has been corrected or that more work is required before discussing the hypothesis.

The narrow profile excludes general EVM support, typed-transaction execution, nonempty-log coverage, arbitrary state updates, live network or node operations, consensus/finality, actual recovery actions, a production receiver, and production acceptance. Nothing here authorizes those operations.

Any later independent experiment should retain failures and report its actual input, code, profile and evidence scope. Do not silently convert a disagreement into agreement by rewriting the target after observing the result.
