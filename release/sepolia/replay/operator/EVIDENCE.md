# What would move this candidate out of preparation?

**PREPARATION · Sepolia 11155111 · blocked.** The [pilot](../../pilot/manifest.json) has fourteen open decisions, zero completed public exercises out of twelve and a zero spending allowance. The [review unit](../../review/manifest.json) and the pilot are different manifests. Hash both and record the checkout you actually reviewed. The new historical replay does not change either one.

This table uses the seven names in [the stage evaluator](../../review/stage-gate.mjs). All seven require substantive external review. A check of a file or a test fixture cannot approve it.

| Requirement | Evidence | Reproduction from the repository root | Independent status | Unresolved question | Next action |
|---|---|---|---|---|---|
| publicDecisions | [14 passages and competing interpretations](../../pilot/RULES.md) and [proposals](../../review/rules-v1.md) | `node --test release/sepolia/pilot/decisions.test.mjs`. Check the passage references against [the manifesto](../../../../sources/primary/manifesto-pinned.md) and [R2](../../../../sources/primary/r2-message.txt). | No decision accepted | Does the community accept each provisional value and deviation? | Record a decision, objection and evidence for each numbered item below. Preserve dissent. |
| reproducibleBuild | [Build inputs](../../funded-inputs.json), [compiler result](../../funded-build.json) and [contract record](../../review/contracts.json) | Use the [locked verifier instructions](../../review/contracts.md) and compare the four creation and runtime templates with `node release/sepolia/review/contracts.mjs "$verifier_dir"`. | External clean rebuild pending | Compiler identity, linked sources, constructor values and final immutable substitutions still need independent confirmation. | Exchange digests from separate checkouts and investigate any difference before proposing addresses. |
| contractsAndAuthority | [Interface rights](../../pilot/rights.mjs), [contract notes](../../review/contracts.md) and [asset scope](../../pilot/asset.mjs) | `node --test release/sepolia/pilot/rights.test.mjs release/sepolia/pilot/asset.test.mjs`. Compare runtime and immutables separately using the deployment checklist after an authorized trial. | Interface review only | Four interface records cannot establish the privileges or fee routing of an undelivered installation. | Document effective minting, fees, pause and replacement powers, privileged beneficiaries, admin paths and any censorship dependence. Withhold acceptance on any unexplained power. |
| accountingAndTransfer | [Funded rehearsal](../../funded-rehearsal.md) and [six transfer outcomes](../../pilot/manifest.json) | Reproduce the local fixture using `node release/sepolia/funded-rehearsal.mjs "$verifier_dir"` in the isolated [candidate setup](../../README.md). Compare every component, including withdrawals. | Separate funded run pending | The same authorization can deliver a different amount at inclusion. Equal totals can hide composition changes. | Test both consent paths, nonce, ownership epoch, late inclusion, expired signatures, earlier owner rejection, subsequent earnings, exit and fresh recovery. State whether terms are enforced at execution. |
| browserAndRelay | [Client](../../browser/review.md) and [signed data display](../../browser/transaction.mjs) | `node --test release/sepolia/browser/transaction.test.mjs` and the isolated local [separate relay rehearsal](../../review/README.md). | Independent device and submitter pending | Public client access, chain selection, provider independence, visible fees and replacement of the first submitter are unconfirmed. | Test on two independently operated devices and an alternative submitter. Compare consent bytes, fee recipients, settlement and duplicate handling. Keep website readers separate. |
| deploymentPlan | [Plan](../../pilot/plan.mjs), [observer procedure](../../observer/deployment.md) and [handoff](README.md) | `node --test release/sepolia/pilot/plan.test.mjs`. Run the offline handoff and check the initial root and provenance separately. | Historical Ethereum check by one operator | Authenticated recent checkpoint, deployed contracts, immutable arguments, test token authority and independent replay are missing. | Obtain reviewer-selected trust and archive evidence, record the deployment plan and separately authorize any future deployment. |
| reviewDisposition | [Review policy](../../review/stages.md) and [three-party acceptance](../../review/acceptance.md) | `node --test release/sepolia/review/stage-gate.test.mjs` exercises the evaluator. Compare the exact source, review manifest, previous round and all evidence digests independently. | No accepted policy, approvals or completed public exercises | Who authenticated the reviewers and checked the evidence? | Record reviewer selection, limitations, objections, resolutions and disposition for the exact review unit. Restart the affected rounds after changes. |

## Decision record to obtain

The following amounts describe the local example in CAW units. They are provisional. No ETH or CAW changes hands here. Decoding the text leaves authorship and consent unverified.

| ID | Open decision and minimum comparison |
|---|---|
| 01 | Compare a zero-address send, a supply reduction and credit to a nonzero sink. A sink balance alone cannot prove a burn. |
| 02 | Confirm all eight length tiers and the boundary from eight to nine. |
| 03 | Choose exact name alphabet and length limits, including normalization and duplicate handling. |
| 04 | Compare the 5,000 publication split and the empty-pool case. |
| 05 | Compare like distribution of 1,600 to the name and 400 to the pool against full direct credit. |
| 06 | Compare reCAW distribution of 2,000 to each side against full direct credit. |
| 07 | Confirm the 24,000 and 6,000 follow split and whether a transferred relationship remains consumed. |
| 08 | Define stake eligibility, exclusion of the payer’s other names and rounding at each branch. Reconcile the entire pool. |
| 09 | Define the Unicode unit for the 420 limit and verify multi-codepoint emoji, combining marks and byte limits. |
| 10 | Separate gifts from sales. Specify price and the credit, stake and withdrawable amount a recipient accepts. Earned credit is included in spendable balance. |
| 11 | Keep private messages outside this pilot. Define transfer, access and prior-copy limitations separately. |
| 12 | Test media retention, Ledger reconstruction and retrieval from an independent archive with builder services unavailable. |
| 13 | Document submission costs, any sponsor, censorship resistance and a fallback when the first submitter is unavailable. |
| 14 | Check the absence of a special fee path, developer control, proxy, multisig or backdoor against actual implementation and community review. |

For a machine-checkable inventory run `node release/sepolia/replay/operator/status.mjs`. It returns a **blocked record**, never a release decision.
