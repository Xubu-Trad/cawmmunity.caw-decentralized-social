# Sepolia checkpoint and receipt recovery · 14 December 2026

**PREPARATION · 0/12 public acceptance NOT_RUN · cumulative integration HOLD**

[Reproduce](README.md) · [Report](verified.json) · [Prior handoff](../diverse/HANDOFF.md)

| Item | Revision or SHA-256 |
| --- | --- |
| Repository | Xubu-Trad/cawmmunity.caw-decentralized-social |
| Review branch | research/sepolia-receipt-recovery |
| Executable commit | `728cb2087772f5f727a007a61c7b81bdfbb0ecf0` |
| Base #79 | `38ebf278897b7a396b3dd07ccde1a657ea060df2` |
| [15-file inventory](SHA256SUMS) | `15522bbec0ab8e3281c39018adbe434454c3c9148ec3a0fe0e79893bf2641010` |
| [Measured output](verified.json) | `9e0919be0199b1827405799fe0e83bfb871f6140ddf7465a245819e5d112b873` |
| Original #78 inputs ZIP | `c599b4dfb8b3fa569a221d26d794bf32f90fa5c8499ad716cf5c30bcc9d7f24f` |

The following documentation commit adds this handoff. The preceding 430 checked files matched #79. No earlier input manifest changed.

## Live Sepolia acquisition

**PASS_WITHIN_SCOPE.** A separate Windows HTTPS read from xrpc.cl/sepolia returned the parent beacon root of execution block 12,335,888 at slot 11,793,121. The caller supplied that root for slot 11,793,120 before enrollment. [Willow](https://api.willow.tech/verify/checkpoint.json) independently published the older comparator at slot 11,792,000. It exceeded one hour and was used for historical corroboration only.

The dRPC, Tenderly and Pocket endpoints were separate from the archive, historical proof and bootstrap origins. Windows and Linux measurements agreed on their TLS public keys. All three endpoints returned the same finalized execution header 12,336,004. The reader rehashed every header and proved both timestamps and both roots in the beacon contract under the agreed state root. The WebPKI and pinned keys apply to these three live head calls. xrpc.cl and Willow are operator-supplied policy inputs. The saved policy records what was selected.

The independently supplied root and the historical walk through 337 committee rotations both verified the signed update at slot 11,793,313 with 495 of 512 participants. Its finalized slot 11,793,248 committed to the agreed execution hash. The reverse link reached the exact child 12,335,888. The older history path 12,335,886 → 12,327,695 → 12,319,504 → 12,315,964 authenticated the bootstrap and both replay blocks. Reopening with the separately retained digest reproduced the checkpoint report byte for byte.

**Rejected or unavailable evidence.** OnFinality rate-limited a request. We obtained the separate input from xrpc.cl. An earlier candidate at 11,793,152 lacked an adjacent execution parent. The finalized update at 11,793,216 also had a skipped parent slot. Neither was accepted. Collection resumed at an eligible epoch with the original adjacency requirement. A deliberately incorrect execution-service TLS pin failed live.

**INCOMPLETE.** Operator control of the services and their underlying infrastructure was not established. An archived observation cannot prove another operator's TLS session, the independence of its data sources, continued availability or current trust. A new operator must supply their own authenticated root, policy and separately retained observation digest. This reader checks a bounded historical path. It cannot protect a machine whose local trust inputs an attacker can replace.

## Receipt comparison

**PASS_WITHIN_SCOPE.** From the same raw SSZ inputs, Geth 1.17.11 and the Python execution specification 21.0.7 independently executed each block and rebuilt both receipt tries. Ethrex checked the payload and request commitment. The comparator checked every signed transaction hash and every ordered consensus receipt envelope before allowing the account reader to run.

| Block | Receipts | Success | Reverted | Logs | Header gas | Cumulative receipt gas |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 12,332,195 | 105 | 101 | 4 | 285 | 44,160,390 | 60,663,023 |
| 12,333,044 | 117 | 114 | 3 | 343 | 18,720,599 | 30,341,116 |

The first comparator incorrectly equated block gas to the last cumulative receipt charge. Both controls exercise different Amsterdam gas totals. The corrected comparison checks the header against the larger of EELS execution and state gas, then checks the last receipt against the independently accumulated transaction charges. The two examples cover types 0 through 4. Both reconstructed beacon proof transcript hashes match #78. Derived RPC metadata and storage read proofs still rely on Geth. These nonconsecutive historical blocks contain beacon controls only.

## Verification and remaining work

- Used Node 24.20.0, Go 1.27.5, CPython 3.12 and the locked #79 Ethrex host. The [commands](README.md) cover collection, offline reopening, archive replay, both engine exports and tests. The nine new tests and 13 parent tests passed without skips. The parent recovery package and three earlier SHA-256 inventories passed. Initial test wiring omitted the observation digest. The check rejected it and passed with the retained value.
- Rejected cases included mismatched headers, changed policy, missing storage paths, substituted history, missing witnesses, reordered rows, wrong labels, altered status, gas, bloom, log addresses, topics or data. No partial account result is released on failure.
- Public funded CAW recovery is **BLOCKED** pending a reviewed public deployment. There was no signing, transaction, contract change, fee decision or deployment. Browser, physical-device and artwork comparisons were **NOT_RUN**. The change is confined to the recovery tool and evidence.
- Network providers can observe connection timing, IP and requested blocks. Only raw public block input goes to the guests. The private lookup stays local. This assumes trusted executables and host storage. OS-level isolation was **NOT_RUN**.
- [ahdmesh's R-01 review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/78#issuecomment-7699715674) accepted historical replay and local funded reconstruction within scope at #78 head bf0ef239. It does not cover this revision. F01 retains its scoped fix. F02 remains partially addressed and open. F03 and F04, including the mint sink and like/reCAW distribution, remain open. All 14 trial decisions need community review. The implementation advances independent recovery without changing the manifesto interpretation.
- The outstanding gates remain CANDIDATE_REVIEW_PENDING, PUBLIC_CLIENT_AND_CHECKPOINT_PENDING, INDEPENDENT_REPLAY_PENDING, PUBLIC_DECISIONS_PENDING and PUBLIC_DEPLOYMENT_MISSING. Next, have a separate operator obtain the starting root from a synchronized client, acquire the reverse proofs and archive independently, and compare the ordered receipt digests. Once authorized, repeat with a deployed funded CAW transfer and validate account changes for each action.
