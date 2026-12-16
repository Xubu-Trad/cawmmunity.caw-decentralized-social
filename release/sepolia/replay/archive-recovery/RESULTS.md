# What the archive recovery reproduced

**16 December 2026 · Sepolia · two fixed historical blocks · one operator**

On this machine, Geth and EELS regenerated the same 222 ordered receipts and agreed on the listed account and storage values before and after each block. Ethrex validated the execution payloads. The seven reverts are historical transaction results. No transaction was submitted. See the [receiver steps](README.md) and [numeric observations](observed.json). The observations describe this run only. The readers do not import them.

This work follows the [operator package at 48ce07d](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/48ce07d1547f7e1906318a7fc484b4b8aa2100c2/release/sepolia/replay/operator) above [#98](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/98). It addresses [ahdmesh’s R-01 interruption](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96#issuecomment-7761238332) and [R-02 investigation](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96#issuecomment-7769063583). Those investigations describe a different operator’s observations. Their incomplete acquisition remains recorded.

## What failed and what changed

* At 10:33:59 UTC, the first PublicNode proof for the parent of 12,332,195 again returned HTTP 200 and RPC 4444. The collector stopped. The response SHA-256 was `ce1bda0c9118398af9e704bb1cb313652b6c45cbe7c2a0a6ec9f91fc3d2af7a6`. The early collector hashed the serialized request with a trailing LF in its log. The current version hashes the exact request body without that extra LF. This affects the log's request identifier only.
* The separate HTTP 429 after 39 proofs was the reviewer’s observation. For the resumption rehearsal I took the first 39 proof records in request order from earlier local data. With those records the reader stopped at `12332195/proof-37-0.json`. A changed first balance caused rejection even with a good second copy. With the originals restored in a separate trial it kept the same 39 digests and imported the remaining 495 and 637 records. This exercise does not authenticate the reviewer’s files.
* Two new public batch downloads matched the pinned compressed bytes and member digests. The ordinary two-witness reconstruction stopped after 1,178 of 1,179 proof, code and sibling records. The first block was complete. The second lacked a child at `a3`. Separately selected ethPandaOps and Thirdweb proof responses supplied that commitment. The original incomplete observation is preserved.
* The two target archive members and another member of the second batch now suffice for all execution data. The extractions used retained copies of the same pinned compressed bytes. ChainSafe Lodestar supplied the bootstrap and 34 period files. This static route needs no prior operator packet. The offline reader also accepts complete ordinary proof folders alone with the body and historical data, eliminating the upstream stateless witnesses from that route.

## Why the additional member works

The missing child is `0x8b80e90907592819ccf3995df0de957edea894cd42b77cce30e48c720e5272df`. Earlier proof observations helped identify it. In the later members for 12,333,074 and 12,333,097 a candidate leaf has the same terminal value but a longer path. The recovered earlier branch consumes one more hex digit. The reader checks the prefix, re-encodes the remaining **62** nibbles instead of **63**, and requires one exact match to the child commitment. The donor leaf is unusable as-is.

The derived node must complete a verified EIP-1186 account and storage proof against the earlier parent root. Both donors gave the same proof bytes, SHA-256 `ca9d55b606ae2ca220b9cba7ba1d3ebc67eeac2ca218b17a125a1c08e7da9758`. The receiver never imports a donor execution outcome. Neither donor block gained execution credit. They share an archive and a compression batch.

The static converter re-created all eight local files from the two original stateless inputs. Against a separate historical retrieval, both header pairs had identical RLP. All 19 payload fields agreed after address normalization. The raw fee recipient and withdrawal address casing differed. Thirteen modifications per block, including a changed source member, were rejected. A generated file remains labeled synthetic even when it matches a public response.

## Historical replay

The 35 historical inputs matched the versioned locks. Relative to the Geth source at beacon slot 9,032,384, the continuity check covered 338 rotations to finalized slot 11,801,472. The final signature used 499 participants. The existing selection, child headers, bootstrap evidence and ancestry path in [points](../portable-inputs/points/) remain required. The empty first archive in the extended replay is a deliberate local failure. It is separate from the public endpoint failure.

| Block | Receipts | Success | Revert | Logs | Account rows | Storage words | Changed words | Cleared |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| 12,332,195 | 105 | 101 | 4 | 285 | 301 | 832 | 405 | 7 |
| 12,333,044 | 117 | 114 | 3 | 343 | 343 | 1,159 | 499 | 8 |
| Both | 222 | 215 | 7 | 628 | 644 | 1,991 | 904 | 15 |

Counts are per block. The same address may occur in both. The first plan required 362 proof responses, 169 code records and 3 supplements. The second required 427, 206 and 4. The transaction search used only the fixed sender and unsigned signing digest. Both references occurred once in 12,333,044. Index 0 succeeded with 150,436 gas and three logs. Index 76 reverted with 91,032 gas and no logs.

| Block | Ordered transaction and receipt SHA-256 |
|---|---|
| 12,332,195 | `7999b7ba5ddf5ec2dfd6498066ae2822de094a6a8291e615b5cf9f4aeaff5af4` |
| 12,333,044 | `cb6383edc94c1e7c419d775cc64f9673ba4d8ab838c1135912a17bd13b943423` |

The comparison uses ordered pairs of transaction hash and typed receipt bytes. Header gas and the sum of transaction charges use different rules here. See the individual fields in [observed.json](observed.json). The regular extended path also compares its fresh measurements with the gas observer’s locked results.

The first `local.mjs` run used freshly unpacked data from the static 46-record packet with donor 12,333,097. It took 2 minutes 55 seconds after inputs were prepared. It needed no separate observer checkout, saved results or original control file. The signed history, receipt and account fields matched the extended reader exactly within their common scope. Ten altered receipt inputs were rejected. The separate extended reader also measured per-transaction execution and state gas dimensions.

The independent proof-folder route, the supplied sibling route, both donor routes and the run with older operator observations agreed on the extended measurements. The private packet digests in [observed.json](observed.json) identify this capture. They do not identify the operator or authenticate the source. Recollecting public data can produce different packet bytes. Compare the measured roots, receipt digests and account results.

## Which deletion paths were needed

**Keep all seven in the ordinary plan.** The three distinct measurements below answer different questions.

1. **Acquisition.** All seven are required by the current file reader. No input planner was relaxed.
2. **Storage reconstruction.** The inferred five-row selection reproduced the published totals of 177 words, 135 changes and eight clears. The account indices are an inference. The selection is recorded so the reviewer can correct it. A second experiment covered all 170 writing account rows, including unchanged words in that selection. It checked 1,697 words, 904 changes and 15 clears. Each selection used all 24 masks in three final write orders and an additional after-each-index check. Across 192 cases, 24 matched and 168 stopped at a specific missing commitment. The full selection's reference traces cover 133 and 186 per-account steps. These are intermediate storage roots for the indexed account writes. They cannot establish every global intermediate execution root.
3. **Full block execution.** Each of 24 candidate payloads was evaluated in Geth, EELS and Ethrex. All three agreed in every case. In the 21 rejected cases, Geth identified the hash of an omitted node. EELS and Ethrex returned explicit negative responses for the same request root, chain and schema. A timeout or unclassified failure would stop the experiment. The three accepted cases had identical Geth/EELS ordered receipt and charge reports to the corresponding full controls.

| Block | Bit order from least significant | Accepted decimal masks |
|---|---|---|
| 12,332,195 | `966b8`, `ffa`, `f2410` | 7 |
| 12,333,044 | `ad0`, `a59d`, `6c`, `a3` | 15 and 7 |

The only successful reduction omits `a3` for the second block. Its execution input SHA-256 is `7a9eeca78722e7a19b11ca9d8c18dc33230688286f5c20fab5600f71f91f27b6`. No general minimality rule follows from those two controls. The [per-mask data](observed.json) record each input digest, first missing path and verdict.

## What still needs independent evidence

These measurements share an operator and codebase. Earlier ethPandaOps and Thirdweb source folders supplied the ordinary proof rehearsal. The static path used the public batches. In the optional 99-record earlier operator comparison, four retained sets of 105 receipts matched. Only ethPandaOps and Thirdweb supplied the complete earlier history and state set. The retained Tenderly response had code −32099 and PublicNode had code 4444. Those overlapping observations add **zero** unique receipts.

An external operator must still choose and authenticate a recent starting point, independently acquire and retain data, verify the toolchain and report any missing step. Nothing here establishes control of a username, a funded CAW position, private-message recovery, a current CAW deployment, or authority to spend or sign. The [manifesto and Riddle Two release conditions](../operator/EVIDENCE.md) remain in force.
