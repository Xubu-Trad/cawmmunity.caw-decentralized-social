# A second way to find the starting checkpoint

[Check your retained starting point through a committee change](ENTRY-CROSSING.md). The offline example compares the original inputs with two full public responses. The example operator records are fictional. Outside authentication and separately held archives remain open.

[Reopen the observer's original bootstrap before the archive](STANDING.md). Three signed observations and two later historical state proofs are required in this stricter mode. The operator test and current starting trust remain open.

[Compare a separately retained outside history](OUTSIDE.md). Check both block and state roots from before the cutoff through the new reservation. Every extra observation can stop the comparison. External capture is open.

[Verify a later state from the earlier holder root using three files](HOLDER.md). The short reader and full 13-checkpoint reader reached the same execution block. Both records are historical. Independent starting trust remains open.

This is a read-only Sepolia experiment. It does not start from a root suggested by a CAW archive. Its result is relative to the operator's own choice of sources and local time. It does not prove that the sources are run independently, and does not settle [weak subjectivity](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/).

[Verify the direct beacon path and renew in one run](LINEAGE.md) · [Compare two nodes before reading an archive](OBSERVERS.md) · [Reopen an expired checkpoint and require the next signed observation](RENEWAL.md) · [Compare your own synced client](RENEWAL.md#ask-a-different-operator-to-start-from-their-own-client) · [Tests](CHECKS.md)

## Retain the previous signed history

[Follow the eleventh checkpoint and require both prior ancestors](CORROBORATION.md). The December 21 experiment reached execution height 12,380,003 and recorded a separate own-policy report. The supplied start expires and no separately authenticated observer pair is claimed.

## What was observed on 20 December 2026 UTC

1. The local collector pinned dRPC and Thirdweb by HTTPS origin and certificate public key. Both returned Sepolia chain ID 11155111 and the same recomputed finalized execution header at **12,378,943**. Thirdweb supplied the storage proof. A proof provider cannot select a different state root.
2. In that state the [beacon roots contract](https://eips.ethereum.org/EIPS/eip-4788) committed to the parent beacon root at slot **11,839,200**, `0x06d7f72e0be4b7b56b4a44e1f3969acfc7317fb57e51643751617aacc411975c`. The reader checks the contract code, timestamp and root in the two storage slots. For this Gloas reader the finalized header is at the previous execution slot. It deliberately looks back two epochs and requires occupied slots. A skipped boundary can prevent a reading.
3. Separately pinned PublicNode supplied the same header as finalized, canonical and non-optimistic. Its five beacon fields match the locally hashed bootstrap. Two other header probes (PandaOps and ChainSafe) did not supply usable answers. They are not counted for this header check. PublicNode also participates on the older path. Endpoint counts are **not** operator counts.
4. From the new root the JavaScript reader authenticated the bootstrap committee and a signed finality update at 11,839,264 corresponding to the exact first execution block. A second update finalized 11,839,296, with **485/512** participants at signature slot 11,839,362. A [historical block hash proof](https://eips.ethereum.org/EIPS/eip-2935) under the later state verified that the earlier execution block was its ancestor, 32 heights behind.
5. Independently reopening the prior eight observations and a ninth yielded the same signed head and the same execution block **12,378,975**. The long path independently checks the signatures in Go Ethereum from its built-in Sepolia checkpoint at slot 9,032,384 through **343** committee transitions. It also verifies the earlier roots in the later state using two proof sources. This is consensus and state evidence, not execution replay of this public block or a funded CAW account.
6. With network access removed, a fresh process matched both paths at **22:42:49 UTC**. Its one-hour local acceptance window had 1,031 seconds left. The boundary at **23:00 UTC** is inclusive. After that the saved observation is historical only. A second cold process reopened it under the historical label and emitted the same data except for scope and freshness fields. Compare [the timed result](reference/when-recent.json) and [the historical result](reference/historical.json).

## Offline reproduction

Use the Node 24 dependencies under `integration/local-console` and Go modules described in the [parent reader](../README.md). Retain your own copy of the 35 entries pinned by [periods.sha256](../../checkpoint-cases/periods.sha256). The time-limited current command cannot be reproduced as fresh by setting the clock back. Run from the repository root.

```sh
base=release/sepolia/replay/corroborate
node --test "$base"/origin/*.test.mjs
export HISTORY=/absolute/path/to/period-history
bash "$base"/origin/reproduce.sh > /tmp/checkpoint-historical.json
cmp /tmp/checkpoint-historical.json "$base"/origin/reference/historical.json
```

The historical script includes exact pins for all nine observations and both policies. These public pins support reproduction only. The two online observations are [exact](reference/proof1.json) and [later](reference/proof2.json). The test checks their file hashes, both branches, substituted keys, conflicts, future and expired observations, omission, and a real change from committee 1444 to 1445 in step eight. No new committee was needed between steps eight and nine. The historical script cannot issue a current result.

## Starting a new observation

Use a private empty working directory and a reliable independent clock. Review the two example policy files, select sources under separate control, and authenticate each HTTPS SPKI SHA-256 over DER through another trusted route **before** acquisition. Do not auto-learn a replacement from a failed connection. The CLI accepts only bare HTTPS origins. Trust your local policy file and keep its digest separately. Failure of a selected origin, key, chain, boundary, or proof stops the check. Do not switch providers until they agree.

From the parent `corroborate` directory, set absolute filenames in these variables. `POLICY` and `DIRECT` name your policies, `P` and `D` their preselected digests, and `R` a new directory. Keep each newly printed digest outside that directory as an independent local record. Set `O` from the first command's observation field and `H` and `F` from the respective digest fields. Use fresh output paths, never an overwritten file.

```sh
node origin/collect.mjs --online "$POLICY" "$P" "$R/start.json"
node origin/header.mjs --online "$POLICY" "$P" "$R/start.json" "$O" "$DIRECT" "$D" "$R/header.json"
node origin/follow.mjs --online "$POLICY" "$P" "$R/start.json" "$O" "$R/proof.json"
```

The first command needs two identical finalized execution headers in at most 90 seconds. The header query has 30 seconds. The third uses the existing Lodestar and Tenderly readers for untrusted supporting data. For a rotation it requires a signed transition and committee proof. A transition predating the chosen slot requires a same-period bridge with the same committee. The short path supports one boundary per hour. The long reader limits a hop to four transitions and at most sixteen retained points. If these limits, fork, ring coverage or freshness fail, acquire a newly reviewed anchor. Do not silently skip an interval.

Independently run the [continuation reader](../continue.mjs) for the same signed head. Follow the input order in [reproduce.sh](reproduce.sh), including the exact expected count and every external record and state digest. Retain the last complete set on a separate medium. Never infer the latest count by scanning the archive. A later or earlier signed head is not interchangeable. Refresh the observations if the two routes race a finality change.

```sh
node origin/bind.mjs current "$POLICY" "$P" "$R/start.json" "$O" "$DIRECT" "$D" \
  "$R/header.json" "$H" "$R/proof.json" "$F" "$SLOT" "$ROOT" "$COUNT" tenderly "${retained[@]}"
```

Pass a separately checked slot and root from your own synced consensus client. A disagreement is fatal. Passing two literal dashes instead records the absence of this check, as in this rehearsal. A root supplied twice by the same caller is not evidence of a second operator. The command checks age again **after** replay. Treat any nonzero exit, missing proof or partial directory as incomplete. Never consume output from the collection or short path as a long-chain result.

## Remaining trust and review

The third HTTPS answer was checked live. Files cannot independently attest to earlier TLS sessions, clock accuracy or service independence. The quorum still relies on local pin selection, CA roots, time, the older Go bootstrap, Gloas rules and independently retained history. Two aliases may share an upstream. A coordinated rewrite of all local evidence and external pins is outside this experiment. Ask a different operator to select their own policy, compare with their own synced client, repeat at a different boundary and report disagreement as well as success. No trust, custody, deployment or signing gate is opened here.
