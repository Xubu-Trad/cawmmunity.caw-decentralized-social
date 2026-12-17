# Recover the two historical Sepolia examples

[PR #96](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96#issuecomment-7761238332) reported two distinct interruptions. The independently chosen execution endpoint returned HTTP 200 with RPC error 4444 at the first parent proof. A different route returned HTTP 429 after 39 saved proof records. This reader lets a reviewer keep those records, resume from a separate archive and see which conclusions survive at each stage. Preserve unsuccessful observations. [New measured results](RESULTS.md) include the second review, an archive-only path and the complete deletion experiment.

This directory builds on the [operator case](../operator/README.md) and [the original search](../portable-inputs/README.md). It reads two fixed historical blocks on chain 11155111. It does not connect a wallet, create a transaction, retry a submission, trust a provider receipt or establish a live checkpoint. Every tool here leaves funding and activation decisions outside the result. The manifesto and Riddle Two requirements for an independently recoverable username and its CAW position remain open. A historical Ethereum balance is insufficient evidence about either.

## What you can establish

| Stage | Inputs | Interpretation |
|---|---|---|
| `headersAndPayloads` | Chain ID, two headers and payloads, pinned request descriptors | `REFERENCES_ONLY` checks the ordered transaction roots and uniquely recovers the two references. No outcome is inferred. |
| `parentState` | Parent headers, account and storage paths, code, required sibling nodes | `VERIFIED_INPUTS` reconstructs both inputs and binds them to their parent roots. |
| `retainedExecution` | Explicit historical root, 35 pinned history files, local builds, reconstructed inputs | `VERIFIED_HISTORICAL_ONLY` requires the signed history walk, account comparison, Geth and EELS receipt and gas comparisons, Ethrex payload check and controls. |
| `priorOperatorCheck` | Optional older R-02 observations and original control | Only `--historical` enables this comparison. The others leave it `NOT_RUN`. The 105 overlapping receipts count once. |

An `INCOMPLETE` result can contain partial successes. Inspect `stages` and `firstUnavailable` before continuing. Exit code 2 records an incomplete recovery. A reference match alone has neither a receipt status nor execution credit. Block gas and receipt cumulative gas are different fields. Never add the totals of two runs of the same blocks.

## Prepare a receiver

Run from a reviewed checkout on Linux using LF line endings. Follow the [pinned setup and offline preflight](../operator/README.md#what-to-provision). Provision all three Node dependency trees, Geth, EELS, Ethrex and the independent observer separately. Keep tools, input directories and outputs disjoint. Run the commands at repository root. Use absolute paths for the data, output and observer folders. Keep the evidence private and obtain expected digests separately. An attached archive must never supply executable code or environment settings.

Select the **historical** root separately. The only root this example can replay is the archived Geth checkpoint at beacon slot 9,032,384. Its identifier is recorded in [the historical selector](../onboard/history.mjs). Treat the selector as a constraint. Comparing its bytes cannot establish initial trust, current freshness or independent custody. In the commands below `ROOT` is the operator's explicit historical selection (`0x48a89c9ea7ba19de2931797974cf8722344ab231c0edada278b108ef74125478` for this dated replay). For extended checks `OBSERVER` is a clean checkout of observer revision `b8de209b99eed81887318a874c4b4d8bddd83c2c`. No secret material is needed.

Prepare each checkout separately while dependencies are available. `browser/continuity/match.mjs` imports the registration package even in input-only mode. For extended checks, set `OBSERVER` to the absolute path of the original clean checkout first.

```sh
set -eu
for tree in "$PWD" ${OBSERVER:+"$OBSERVER"}; do
  for d in integration/local-console integration/local-console/registration release/sepolia/browser; do
    (cd "$tree/$d" && npm ci --ignore-scripts)
  done
done
```

Run the following offline. For the observer routes, run `python3 -B "$op/preflight.py" --observer "$OBSERVER"` as well. A missing import or changed dependency lock should stop you before a long replay.

```sh
set -eu
umask 077
export GOTOOLCHAIN=local GOWORK=off GOPROXY=off CGO_ENABLED=0
export GOMAXPROCS=2 GOMEMLIMIT=240MiB PIP_NO_INDEX=1
export PYTHONDONTWRITEBYTECODE=1
unset NODE_PATH NODE_OPTIONS PYTHONPATH PYTHONHOME GOFLAGS
a=release/sepolia/replay/archive-recovery
op=release/sepolia/replay/operator
out=$(mktemp -d)
node --test "$a"/*.test.mjs
python3 -B "$a/proof_packet_test.py"
sha256sum -c "$op/toolchain.sha256"
python3 -B "$op/preflight.py" > "$out/tools.json"
```

Only extended replay, the prior operator comparison and the complete deletion experiment require the separate gas observer checkout. The Node and proof transport tests exercise the reader and transport with no public requests. Provision the local dependencies before running them. Restrict network access separately on the receiver.

### A separately reviewed Ethrex build

The default observer expects its original executable. As [WD-27 reported](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96#issuecomment-7778197677), another build can pass local replay but still require explicit review for the observer. Keep the original pin and your local pin in the record. Review the toolchain independently. Set `CAW_ETHREX_SHA256` from your trusted installation record and separately specify your approved SHA-256. Never learn either value from an archive, a report or a hash calculated on the fly by the replay command.

For a different approved build, append **one** `--operator-reviewed-binary "$APPROVED_SHA256"` after **all** positional arguments to `--batch-replay`, `--archive-replay`, `--path-replay`, `--historical` or `deletions.mjs`. The digest must be lower-case, 64 hex characters. Input-only commands refuse the option. Both commands require the configured and reviewed digests to agree with the executable. The observer policy and all receipt, gas and state checks remain in effect.

After preparing your own packet and inputs, the two affected commands are

```sh
node "$a/recover.mjs" --batch-replay "$ROOT" "$out/received" "$out/batch-run" "$OBSERVER" \
  --operator-reviewed-binary "$APPROVED_SHA256" > "$out/extended.json"
node "$a/deletions.mjs" "$OBSERVER" "$out/batch-run/assembled" \
  --operator-reviewed-binary "$APPROVED_SHA256" > "$out/subsets.json"
```

Use a fresh output directory or a verified resumption of your own work. A refusal is incomplete. Keep the first failed stage and the bounded diagnostic. Avoid posting private paths or executable files.

## Start with the two public batches if a proof endpoint stops

The [R-02 follow-up](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96#issuecomment-7769063583) distinguishes external receipt commitments from receipt reconstruction. This route requests **no provider receipts, state proofs, Ethereum execution RPC or beacon payload body**. You need two [public archive batches](../independent/fixtures.mjs) and the 35 matching light-client files. All three selected archive members are in those two batches. For a separate independent experiment, bring your own ordinary proof records instead.

### Collect on another machine

Keep acquisition and offline execution separate. The example collector downloads about 158 MB of compressed batch data and uses the existing ChainSafe Lodestar endpoint for light-client records. Public requests are optional. Stop at a refusal and retain the acquisition log.

```sh
node "$a/collect.mjs" --online batch "$out/witness" > "$out/batches.json"
node "$a/collect.mjs" --online bootstrap "$out/base" > "$out/bootstrap.json"
node "$a/periods.mjs" --online "$ROOT" "$out/periods" "$out/base" > "$out/history.json"
```

Alternatively, with local copies of both exact compressed files and a history directory, replace the three commands above with these. Use a new directory. The second command set selects donor 12,333,097. Use 12,333,074 to repeat the default online selection. Both come from the **same** archive.

```sh
batch1="$BATCHES/12332100-12332199.tar.zst"
batch2="$BATCHES/12333000-12333099.tar.zst"
mkdir -p "$out/witness/12332195" "$out/witness/12333044"
node "$a/../independent/extract.mjs" 12332195 "$batch1" "$out/witness/12332195/external.json"
node "$a/../independent/extract.mjs" 12333044 "$batch2" "$out/witness/12333044/external.json"
node "$a/neighbor.mjs" --extract 12333097 "$batch2" "$out/witness/neighbor.json"
node "$a/periods.mjs" --files "$ROOT" "$out/periods" "$HISTORY" > "$out/history.json"
```

Now produce the views and packet. This is a data conversion. The header hash, transaction root, withdrawals root, block access list and exact round trip of each original stateless input must agree. The JSON files are synthetic. For a field comparison, append your separately collected block directory as the second argument to `static-check.mjs`. Keep it separate from the packet.

```sh
node "$a/static.mjs" "$out/witness" "$out/views" > "$out/views.json"
node "$a/static-check.mjs" "$out/witness" > "$out/static-check.json"
python3 -B "$a/packet.py" pack-batch "$out/views" "$out/witness" "$out/witness/neighbor.json" "$out/periods" "$out/static.zip"
```

### Recover on the receiver

Set `MEDIA` to the packet path and `EXPECTED` to the separately checked SHA-256 of your own packet. Use the setup above in a fresh shell. You can finish the first replay without a separate gas observer checkout. Keep the pinned engine builds, tool checks and explicit root selection.

```sh
python3 -B "$a/packet.py" unpack-batch "$MEDIA" "$EXPECTED" "$out/received"
node "$a/recover.mjs" --batch-inputs "$ROOT" "$out/received" "$out/prepared" > "$out/prepared.json"
node "$a/local.mjs" "$ROOT" "$out/prepared/periods" "$out/prepared/assembled" > "$out/local.json"
```

`local.mjs` takes only period files and the complete ordinary file tree, including block views. It verifies historical continuity, selects the transactions first, replays both blocks, reconstructs ordered Geth and EELS receipts and checks the Ethrex payload decision. It compares each selected cumulative gas difference, log count and success bit against the separate Geth selection. It also checks before and after account reads. It does not import the observer checkout or consult a prior outcome file. Its result is `LOCAL_RECEIPT_REPLAY_ONLY`. In this profile the independent per-transaction execution and state gas traces remain unavailable.

For the **extended comparison** run the following in a new work directory. This runs the observer, measures the charges and compares them with the observer's pinned measurements. Retained operator observations and original control files remain excluded. Both profiles require the reviewed chain points, source code, historical anchor and locked local dependencies.

```sh
node "$a/recover.mjs" --batch-replay "$ROOT" "$out/received" "$out/batch-run" "$OBSERVER" > "$out/extended.json"
```

The first pass records the missing sibling. The second derives it from a later member, checks it against the earlier parent root and verifies the complete inputs again. The third member supplies a candidate byte string only. It proves nothing about the later block's execution. If one member is missing or different, retain the incomplete run and collect the exact item from another source. Never replace the missing item with a result file.

## Recover from ordinary proof responses

This path takes one to four directories containing partial or complete records. It needs no upstream stateless witness, receipt file or original R-02 reference. Use your own retained data where possible. A proof directory contains subdirectories named `12332195` and/or `12333044`. Responses use the existing [read plan](../portable-inputs/plan.mjs) and contain the JSON result, with names of the form `proof-I-J.json`, `code-0xHASH.json` and `sibling-0xHASH.json`. Storage batches contain at most eight keys. Neither I nor J is a count of all files.

The core directory contains `blocks/HEIGHT/{chain,header,payload,parent}.json` and `periods/` with a bootstrap and 34 updates. If you have the folders already, skip transport. Otherwise, on the collecting machine package the core separately from each proof source. For the pack commands, point each proof folder variable directly at the directory containing the records for that height. Unpacking adds the height subdirectory. These commands illustrate two complete folders and an optional partial source.

```sh
python3 -B "$a/packet.py" pack-core "$BLOCKS" "$PERIODS" "$out/core.zip"
python3 -B "$a/proof_packet.py" pack 12332195 "$FIRST_FOLDER" "$out/a.zip"
python3 -B "$a/proof_packet.py" pack 12333044 "$SECOND_FOLDER" "$out/b.zip"
python3 -B "$a/proof_packet.py" pack 12332195 "$FOLDER_39" "$out/partial.zip"
```

On the receiving machine, set `MEDIA` here to the directory containing those packets. Supply each expected digest from your own record. The unpacker checks the canonical index, file limits and allowed names. It refuses existing destinations. Transport checks alone grant zero execution or trust credit.

```sh
python3 -B "$a/packet.py" unpack-core "$MEDIA/core.zip" "$CORE_SHA" "$out/core"
python3 -B "$a/proof_packet.py" unpack "$MEDIA/a.zip" "$A_SHA" "$out/a"
python3 -B "$a/proof_packet.py" unpack "$MEDIA/b.zip" "$B_SHA" "$out/b"
node "$a/references.mjs" "$out/core/blocks" > "$out/references.json"
node "$a/recover.mjs" --path-inputs "$ROOT" "$out/core" "$out/work" "$out/a" "$out/b" > "$out/inputs.json"
node "$a/recover.mjs" --path-replay "$ROOT" "$out/core" "$out/work" "$OBSERVER" "$out/a" "$out/b" > "$out/execution.json"
```

The second command on the same work directory validates every retained input before replay. Use a fresh work directory to demonstrate what each source can supply on its own. Only missing files permit the next source. A malformed or inconsistent record stops the run even if a later source has a valid copy. Each source index is local to the order supplied. The per-source digest covers the ordered file names and raw digests actually imported on this attempt. A reused work folder can require no new imports. Never interpret that as availability at an external endpoint.

### Exercise the 39-record stop

```sh
python3 -B "$a/proof_packet.py" unpack "$MEDIA/partial.zip" "$PARTIAL_SHA" "$out/partial"
node "$a/rehearse.mjs" "$ROOT" "$out/core" "$out/trial" "$out/partial" "$out/a" "$out/b" > "$out/resumption.json"
```

This separate test needs the first 39 responses in request order. It checks for the next request at `12332195/proof-37-0.json`, rejects a changed first balance before it can consult another copy, resumes in place and rechecks the original 39 file digests. Its terminal state is `PROOF_RESUMPTION_ONLY`. In this mode only the full `--path-replay` command can produce `HISTORICAL_REPLAY_ONLY`. For other interruption points, keep the same work directory and repeat the ordinary reader after adding a source. Never discard a failed run or overwrite a disputed proof.

## Alternative when only stateless witness archives survived

The second producer rebuilds ordinary proof responses from the hash-indexed nodes of two pinned historical SSZ inputs and separately verifies each response. One deletion path in the second block needs an extra sibling. Its Keccak commitment is `0x8b80e90907592819ccf3995df0de957edea894cd42b77cce30e48c720e5272df`. The earlier parent root has to verify the full proof. A candidate from another block has no authority of its own.

If you have the two target witnesses and an independently acquired sibling, you can skip the neighbor search and the entire earlier operator packet. This separate 46-record format carries an ordinary proof in place of a third archive member. Set the expected digest independently on receipt. Reuse the same `BLOCKS` and `PERIODS` layout described above.

```sh
python3 -B "$a/packet.py" pack-archive "$BLOCKS" "$WITNESSES" "$SUPPLEMENT" "$PERIODS" "$out/alternative.zip"
python3 -B "$a/packet.py" unpack-archive "$ARCHIVE_ZIP" "$ARCHIVE_SHA" "$out/vectors"
node "$a/recover.mjs" --archive-replay "$ROOT" "$out/vectors" "$out/vector-run" "$OBSERVER" > "$out/alternative.json"
```

### Include the older operator control if available

If using a [prior operator observation set](../operator/README.md#bring-or-collect-the-data), the producer can include it with this transport. `SUPPLEMENT` is the validated sibling JSON, `CONTROL` the original single-block control, and `WITNESSES` the directory holding both `HEIGHT/external.json` files. No result JSON is accepted as authority.

```sh
python3 -B "$a/packet.py" pack "$BLOCKS" "$WITNESSES" "$SUPPLEMENT" "$PERIODS" "$OBSERVATIONS" "$CONTROL" "$out/full.zip"
```

Use a new receiver location and a separately checked hash.

```sh
python3 -B "$a/packet_test.py" "$FULL_ZIP" "$FULL_SHA"
python3 -B "$a/packet.py" unpack "$FULL_ZIP" "$FULL_SHA" "$out/source"
node "$a/recover.mjs" --inputs "$ROOT" "$out/source" "$out/preparation" > "$out/verified-inputs.json"
node "$a/exercise.mjs" "$out/source" "$out/faults" > "$out/controls.json"
node "$a/recover.mjs" --historical "$ROOT" "$out/source" "$out/replay" "$OBSERVER" > "$out/result.json"
```

The final command performs the optional operator comparison after full execution. Keep `VERIFIED_WITH_GAPS` distinct from source completeness. The selector, account reads, execution and receipt checks happen in the running process. A digest or a saved report can only be compared with your own output.

## Optional public historical collection

These are explicit read-only requests from a connected collection machine. Use unique, previously unused destination folders for a fresh observation. Respect refusals and provider limits. Preserve the first error and all skipped steps. Never send an intent, payment, transaction, wallet secret or provider credential. Old example endpoints can return incomplete data even when their HTTP status is 200.

```sh
node "$a/collect.mjs" --online blocks "$out/blocks" > "$out/body-acquisition.json"
node "$a/references.mjs" "$out/blocks" > "$out/found.json"
node "$a/collect.mjs" --online bootstrap "$out/base" > "$out/bootstrap.json"
node "$a/periods.mjs" --online "$ROOT" "$out/periods" "$out/base" > "$out/history.json"
```

The optional `collect.mjs --online first-proof "$out/blocks"` makes the initial proof request for each fixed block in order and stops at the first unavailable one. Use the separate proof path above for your own source folders. To test a distinct alternative using the pinned archives, run the following commands as a new observation. Do not loop on a refusal.

```sh
node "$a/collect.mjs" --online witness "$out/witness" > "$out/archives.json"
node "$a/rebuild.mjs" "$out/blocks" "$out/witness" "$out/build" > "$out/stage.json"
```

Inspect the reported commitment on exit 2. Only if the named missing sibling matches the commitment above, a separate source may supply that single path. Use `--file` with your own proof, or choose one documented public service explicitly (`--online panda` or `--online thirdweb`). The online mode sends the one derived historical proof request. It never switches services automatically.

```sh
node "$a/sibling.mjs" --file "$SUPPLEMENT" 12333044 "$out/build" > "$out/sibling.json"
node "$a/rebuild.mjs" "$out/blocks" "$out/witness" "$out/build" > "$out/complete.json"
```

## Reproduce the deletion tests separately

Use a complete verified folder. For ordinary proofs set `READY` to `$out/work/from-proofs` instead. Run the extended comparison on the same inputs. The deletion experiment generates variants in temporary directories. It cannot rewrite the normal plan. `storage.mjs` uses Go in the pinned module and the existing Geth/EELS account tools. `deletions.mjs` is slower because it runs three implementations for every subset.

```sh
READY="$out/batch-run/assembled"
node "$a/storage.mjs" "$READY" > "$out/storage.json"
node "$a/deletions.mjs" "$OBSERVER" "$READY" > "$out/subsets.json"
node "$a/compare.mjs" "$out/local.json"
node "$a/compare.mjs" "$out/extended.json" "$out/storage.json" "$out/subsets.json"
```

`compare.mjs` is optional **after** execution. It compares your observations with [the measured data](observed.json). Its only success label is `OBSERVATION_COMPARISON_ONLY`, with execution credit disabled. It can detect a difference but cannot authenticate the reports, operator or machine. It reports a different local executable digest independently as `sameBinary: false`. For rejected masks inspect `alternativeFirstMissing` as explained below. Preserve the original files and compare exact fields when a check differs. Use a separately reviewed toolchain for every run.

## Report results without overstating them

See [the measured results](RESULTS.md) and the [independent evidence requirements](../operator/EVIDENCE.md). Report the code revision, operator, system, source ownership, overlap, acquisition dates, failures, skipped stages and both ordered digests. Distinguish a proof received from an endpoint from one synthesized using its committed trie nodes. Identify the authenticated source and age of any starting point separately. No run here can make a public CAW release, current checkpoint, private account recovery or funding decision.

## Recheck the single omission from the independent review

[The fifth review on #96](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96#issuecomment-7791788707) distinguished reported checks from independently running the second payload without `a3`. The shorter [four-case command](a3.mjs) starts by rebuilding the **complete** canonical input. It then tests both settings of the `a3` bit with and without the necessary `ad0` neighbor. It runs the entire block on each case. The policy for the ordinary planner is unchanged.

Follow the environment above including all three locked JavaScript installations, the independently checked observer and the reviewed native engine. You can use [the shared dictionary](../fragments/shared/README.md) to create `READY` from both sets of four base records. From the repository root, supply the parent directory of `12333044` as `READY`.

~~~sh
a=release/sepolia/replay/archive-recovery
node --test "$a"/a3.test.mjs "$a"/deletions.test.mjs "$a"/review.test.mjs
node "$a/a3.mjs" "$OBSERVER" "$READY" > "$out/a3.json"
cmp "$out/a3.json" "$a/a3-result.json"
~~~

The observer review flag described above also applies to `a3.mjs`. A different approved engine binary will change the binary digest in the result. Compare the digest separately and keep the mismatch. The execution path never imports the results. The reporting predicate and its tests cannot establish execution on their own.

| Mask | ad0 | a3 | Geth, EELS, Ethrex | Receipt result |
| ---: | --- | --- | --- | --- |
| 15 | included | included | accepted | 117, including 3 reverted |
| 7 | included | omitted | accepted | same ordered and gas reports |
| 14 | omitted | included | rejected | Geth identified ad0 |
| 6 | omitted | omitted | rejected | Geth identified ad0 in this run |

[Four observed runs](a3-result.json) on 17 December 2026 UTC matched the corresponding entries from the [24-case experiment](observed.json). These used freshly restored files from [681a3d0](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/681a3d00d8bd86e3972d2b1193db37a1055e2bc2/release/sepolia/replay/fragments/shared). All four included `a59d` and `6c`. Receipt comparisons are between Geth and EELS. Ethrex checks the payload only. These are repeated observations by one operator on the same historical block. They add zero unique receipts and give no general permission to omit a sibling. Timeouts, absent dependencies or unclassified errors leave the run incomplete.

## Comparing an independently built engine

[WD-27’s replay](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/96#issuecomment-7792593230) on 17 December 2026 reproduced both sets of ordered receipts and all 24 execution outcomes. Seven masks gave different first diagnostics between two runs with identical inputs. For example, removing both `966b8` and `ffa` at mask 4 on the first block can expose either path first. We previously required the identical first diagnostic. That rejected a valid comparison.

[The comparison](omissions.mjs) still requires the identical plan, mask, included paths, input digest, individual engine verdicts, receipt report, gas and all other fields. A rejection must include one of the paths actually absent according to that plan and mask. An accepted case cannot claim a missing path. The four-case check follows the same rule. The live engine still has to name the exact hash of a missing node. An unclassified failure remains incomplete.

On a full comparison, `alternativeFirstMissing` lists the block, mask and both diagnostic paths for every difference. Input reports and [original observations](observed.json) are preserved. Only the comparison copy normalizes these validated diagnostics. The [tests](compare.test.mjs) try each path on each row, including 43 admissible and 45 invalid assignments. They also construct alternatives for all seven masks from the review. Only the first example comes from the reviewer’s raw description. The other alternatives are generated tests.

WD-27 used an independently built binary and the same historical batch source. This independent execution does not demonstrate separate archival custody, authenticate the initial root or reproduce the local funded-name histories.
