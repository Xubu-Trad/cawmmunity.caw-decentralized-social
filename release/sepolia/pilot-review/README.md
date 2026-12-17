# What have independent readers reproduced?

**16 December 2026 · [Read the seven findings and 14 open decisions](REVIEW.md)**

The [report at 33f64c8](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82) is still at **PREPARATION**. All seven requirements remain incomplete. All twelve public exercises remain `NOT_RUN`. The report and source are unchanged. There are 38 pinned files and two regenerated records in the index. A link to evidence does not grant it approval.

## Disposition of the independent results

[ahdmesh](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7724767184) repeated the original 96 cases. **FIXED_WITHIN_TESTED_SCOPE** applies to the shared receipt commitment issue only.

| Rejected | Prior #80 | Reviewed #82 |
| --- | ---: | ---: |
| Single-sided | 42/42 | 42/42 |
| Shared | 30/42 | 42/42 |
| Supplemental | 10/12 | 10/12 |
| Total | 82/96 | 94/96 |

The additional report has 13/13 ordered-trie vectors, 14/14 author pairs refused, and 15/15 ordered transaction controls refused. **One prerequisite failed and eight supplementary cases were skipped.** The two unrefused increments affect execution gas at 12332195 and state gas at 12333044. Neither changes the maximum or the receipt commitment. Independent aggregation matched the original values. No incorrect normal export was demonstrated.

[Separate work on the two amounts](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/85) measured both in Geth and EELS and exercised those two cases. Its historical overlap matches the three pinned transaction roots, receipt roots and ordered digests. This is a builder result on a different branch. It does not change the table or provide independent review of #85. The public ZIP is a record of results. The private harness is unavailable here.

[WD-27](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7724820247) reproduced the report and parent, manifest, contract record, four artifacts, choices, authority inventory, six transfer outcomes, three seeded ledgers and original-token comparison. Whole-trial gas was 89,538,718 compared with 89,528,086, a difference of 10,632 gas. Keep both measurements. The fresh run is evidence of economic agreement with gas differences. WD-27 did not run independent checkpoint selection, archive acquisition, funding replay, lost-reference recovery, the remaining regression groups, website or Ledger checks. The useful next test starts with an independent checkpoint and a separately operated archive, then attempts a return without the original reference.

For choice 10, [a separate consent experiment](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/83) tests execution-time terms. It changes no pilot contract and cannot settle which rights should travel with the name. For choice 01, observe both the recipient balance and total supply. A nonzero destination is a deviation from the literal zero route. Choices 04–08 still require independent agreement on recipients and exclusion rules.

## Rebuild the register

Use Node 24.20.0, Git with both commits available, and the [locked #82 environment](../pilot/RUN.md). Use LF checkouts. No reviewer policy or key is read. The verifier uses the pilot's actual stage evaluator. The ordinary test command checks the pinned peer result. Use the additional Python procedure below to independently re-read the public evidence.

~~~sh
r=release/sepolia/pilot-review
out=$(mktemp -d)
node "$r/coverage.mjs" . > "$out/index.json"
sha256sum "$out/index.json"
node --test "$r/index.test.mjs"
node "$r/review.mjs" > "$out/review.md"
cmp "$r/REVIEW.md" "$out/review.md"
~~~

Expected index SHA-256 `817760c3d676552e9fc1c725660374af522515be0d789d4e6076c8bcc0cbfc9b`. To check against another local clone, pass that path instead of `.` and set `CAW_REPORT_CLONE` to it for the tests. The JSON contains the complete file, source and tree identities. The evaluator receives the pinned package digest alone. Every accepted artifact is null. Changing candidate bytes requires a fresh evaluation.

## Recheck the review record offline

Save the public files under these six names in a separate directory. Preserve the exact bytes. The comment checker uses the GitHub REST JSON and normalizes CRLF in the body only. Stop and read any revised source when a digest changes. No code from the archive is executed.

| Filename | Public source |
| --- | --- |
| manifesto | [Original README at 37399ae](https://github.com/cawdevelopment/manifesto/blob/37399aeb55974d4b09d404014865b5ef8918e9de/README.md) |
| cipher | [Original 2,884 hex characters](https://github.com/Xubu-Trad/caw-lab/blob/8f9da9c32b3aa4ff9f3fb095d9995fd38a8f54a6/layers/R2-020_hex_transposition/EVIDENCE/zrUfKaKV.hex) |
| origin | [Original ordering](https://github.com/Xubu-Trad/caw-lab/blob/8f9da9c32b3aa4ff9f3fb095d9995fd38a8f54a6/layers/R2-020_hex_transposition/EVIDENCE/origin.txt) |
| 7724767184.json | [Receipt review](https://api.github.com/repos/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/comments/7724767184) |
| 7724820247.json | [Build review](https://api.github.com/repos/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/comments/7724820247) |
| peer.zip | [13,143-byte public evidence](https://github.com/user-attachments/files/36363157/CAWmmunity_PR82_R01_PUBLIC_EVIDENCE_CANDIDATE.zip) |

Separately obtain or reproduce [the six-block JSON at b8de209](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/b8de209b99eed81887318a874c4b4d8bddd83c2c/release/sepolia/replay/dimensions/result.json). Its SHA-256 is `2a8dc458abe7da313e27be99b8c4ba189550a2e3a6e2c2333a4c381ffed67b56`. Set `inputs` to that six-file directory and `result` to this JSON file.

~~~sh
python3 -B "$r/peer.py" "$inputs" "$result" > "$out/checked.json"
cmp "$r/checked-peer.json" "$out/checked.json"
python3 -B "$r/test_peer.py" "$inputs" "$result"
~~~

The check reconstructs both 1,442-byte R2 orderings and both inverses, compares the primary files, checks identities and body hashes, checks seven ZIP member digests, counts dispositions and matches historical commitments. It does not authenticate authorship, reviewer keys, initial trust, independent operator control or public execution. Reviewers must choose and verify their own evidence and policy. No standing protocol role follows from this process.

## Repeat the commitment checks

The Python reader derives the case results from the pinned public inputs. The [control runner](controls.mjs) goes one step further. It takes historical bytes, rebuilds the ordered commitments and recomputes each reported change. Its inputs are ordinary Sepolia archive reads. A reviewer can supply their own source.

For each of 12332195, 12333044 and 12339359, create a directory named NUMBER-reference under an empty directory called `history`. Supply three JSON files with the RPC result values, without the RPC wrapper.

* `header.json` contains the block header including number, hash, transactionsRoot and receiptsRoot.
* `body.json` contains a transactions array of raw encoded hex values in block order. Use each block transaction's original bytes.
* `receipts.json` contains the array of RPC receipts in block order.

Use the Go environment in [the replay module](../replay/geth) with its pinned dependencies available. From the repository root, keep the earlier value of `r` and set `history` to the parent of the three directories.

~~~sh
(cd release/sepolia/replay/geth && GOPROXY=off go run ../../pilot-review/boundary.go) > "$out/boundaries.json"
node "$r/controls.mjs" "$history" "$out/boundaries.json" > "$out/controls.json"
cmp "$r/controls.json" "$out/controls.json"
~~~

The [result](controls.json) covers 384 ordered receipts, all 15 transaction changes and 14 receipt changes. The runner checks the altered roots as well as each refusal. We had the peer's 13 boundary answers only. We took the same list sizes and supplied a new byte recipe to JavaScript and Geth. The subsequent disclosure and fresh reproduction follow below. The three historical headers serve as committed fixtures for this check. No new finality, client execution, operator independence or public acceptance follows.

## Reproduce the three boundary series offline

From the repository root, run `node --test release/sepolia/pilot-review/series.test.mjs`. This check needs only Node and the checkout. It imports the repository's Keccak implementation. It constructs the trie independently of the ordered commitment runner and reads the two hash-pinned tables only for comparison.

| Inputs | What to check |
|---|---|
| [ahdmesh’s original recipe](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/86#issuecomment-7788855471) | The 13 resulting roots match the original answers transcribed in [checked-peer.json](checked-peer.json). |
| [Replacement bytes](boundary.go) | All 13 match [controls.json](controls.json). Only the one-entry case coincides with the first series. |
| [ahdmesh’s additional recipe](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/86#issuecomment-7789501990) | [series.json](series.json) includes the 13 computed roots. The review provides the recipe but no third table for a byte comparison. |

The third series hashes the ASCII domain `CAW-PR86-R02-V09` followed by the four-byte, unsigned, big-endian index starting at zero. All series use raw bytes at RLP-encoded integer keys. The test also checks the refusal of empty and 4,097-entry inputs. The ZIP’s `NOT_SUPPLIED` describes its contents when reviewed. The later disclosure is a separate source. This calculation uses the pinned public records. It does not depend on a fresh copy of the ZIP or a private test harness.

## Reviewer attribution

Both comment digests cover the UTF-8 body with CRLF normalized to LF. They do not bind the complete REST object or edit history. After checking identity, revision and digest, the reader requires one unambiguous observation for each commenter. Trial gas, the failed prerequisite and skipped work flow into the prose from the same records as the numeric comparison. Changed comments still require explicit review. Decision 10 links directly to WD-27’s six transfer outcomes.

The historical 94/96 result, other two gas dimensions, seven requirements, fourteen open decisions and all twelve public exercises keep their own status. A matching trie calculation does not authenticate a chain, execute its transactions or authorize a funded release.
