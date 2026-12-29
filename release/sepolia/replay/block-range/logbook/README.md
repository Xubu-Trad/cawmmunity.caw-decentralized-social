# Can an ordinary archive recover a funded username?

[Current rehearsal notice](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) · [Protect your identity](role-report/README.md) · [Ordered checklist](WITNESS-DAY.md)

[Try the one-command check](return-lab/README.md) on your own time. Compare 37 software checks or stop a local collection partway through. The test uses invented records and needs no volunteer files.

[Recognize a recovered history](RECOGNITION.md) · Compare dates, recurring holders and a remembered name offline. Find the first incomplete step without selecting a username.

[Two damaged copies](JOINT.md) can sometimes recover the same funded history together. In the local example one lost its terminal proofs and the other lost the block and receipts for the second transfer. **Keep the solo failures.** A combined result cannot qualify as independent custody.

[Try restoring after losing both stations](MIXED-RETURN.md) using either store on its own, without the prior answers or log.

[Compare a full archive with several disjoint intervals](MIXED.md). Each holder can reopen their original responses and check both sides of a funded name transfer. Keep the reference list outside the archives.

[Do different people have the blocks, receipts and final proofs?](COLUMNS.md) Each source can leave before the next is available. Keep just the completed five files and separate inputs for the offline restore. This route checks terminal state only.

[Collect one interval at a time](SOURCES.md) from local services with different histories. Replace a failed service without sending it a name or asking it to reproduce older heights. The isolated installer keeps scratch files out of the reader. [WD-27 independently passed 218/218](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8086128530) at `f25f6f3d` before this collector was added.

[Check five storage points across disjoint archives](INTERVALS.md). Follow one post through two transfers, the reCAW that paid the second holder and the recovery by a third. No Go or wallet is needed for this invented offline example.

[Repair from two incomplete local disks](ROW-REPAIR.md) · Retain the private row order before a loss. Reassemble the original bytes offline and require the same receipt, then repeat the original reader checks.

[Recover a 14-block Journal without Go](PHOTOS.md). Compare two different encodings, a missing photo and a damaged first copy. A reserve restores one picture. The other stays unavailable. This is an invented offline practice run.

[Lost the reader machine?](REPLACEMENT.md) An optional private check can rebuild both recorded results from the original responses and small separately held values. The ordinary solo reader remains available without a witness.

[Recover privately without a live peer](custody-witness.md#one-surviving-reader) or [compare two holders across an observed outage](custody-witness.md#two-holders-and-a-separate-witness). Both require a separately obtained starting reference. The two original local trials remain under one operator.

[Recover from plain response files with networking off](custody-disk.md). A holder can ask for missing proof groups, finish either local format and reopen without a provider. The [six local comparisons](custody-disk.local.json) do not establish independent custody.

[Collect your own copy before the cutoff](custody-intake.md) and re-open it from a separate machine. In the newest path each holder obtains ordinary RPC storage proofs alongside headers and receipts. A complete storage export or a previous builder balance sheet is no longer required. An independently controlled history and external witness are still needed.

[Compare a held account across an outage](CUSTODY.md). Each retained trial now reconstructs 166 post-setup heights from ordinary responses. The offline reader refused a missing transfer and one from the other history. One operator held both histories. Independent custody remains open.

**If both copies are missing the same transfer receipt**, [reconstruct just that receipt from transaction bodies](../eels/GAPS.md). The local example executes through block 20 and verifies the later header links through block 170. It needs the correct earlier transaction bodies, surviving headers and an independently authenticated ending hash.

**If the height labels are gone**, [match the proofs to their blocks and ask only for missing changes](WINDOW.md). Withhold the transferred name’s owner across three blocks and test two forced stops with the producer files inaccessible. The local receiver needed one replacement path.

**Start with a damaged archive.** [Reassemble receipts held by two incomplete sources](FRAGMENTS.md) even when a single block is split between them. [Recover the storage paths](ADOPTION.md) and choose the username offline. Missing or contradictory input produces no new account statement. The example covers two controlled interruptions, a transfer and a later withdrawal. Separate custody and public finality remain open.

**Recover across an outage.** [Resume missing ordinary storage proofs after the first responder stops](GATHER.md). Recheck both the account and its posts from complementary files in a new offline process. This is a local trial under one operator.

**Collect first, choose offline.** [Request one set of storage paths for every name found in the verified receipts](INVENTORY.md). Check each account, disconnect, then choose either name without contacting the archive again. This small-trial option does not need a builder-supplied role file. It still requires the independently authenticated end and program commitment.

**Check a specific block.** [Compare the receipt history with the name’s funded account](RECONCILIATION.md) using only its selected storage proofs. On a restart, count new activity from the last checked block. Rebuild the count when the branch changes.

A reader can now choose the name **after** acquiring hash-only blocks, block receipts and four terminal account proofs. No social index, builder service, wallet, transaction body or preselected username is needed. The reader restores who held the name **when a post was written**, even if the current holder has changed.

**Result on 17 December 2026 UTC.** Both local histories matched, with all five original services stopped. We retained the source data ourselves and projected the block and receipt responses from those histories. Another operator has not yet demonstrated possession of matching archives and separately authenticated tips. An available download or successful example cannot establish that.

[Use an archive with individual receipts](INDIVIDUAL.md) · [Rebuild social activity and search](ACTIVITY.md) · [Compare a second reader without the application](../eels/ACTIVITY.md) · [Resume after a sudden stop](RETENTION.md) · [Collect from partial archives](ACQUIRE.md) · [Repeat a public Sepolia receipt check](public/README.md) · [Independent storage example](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/88#issuecomment-7793046501)

## Try it from a clean checkout

Use Node 24. There is no package installation, Go, Python, connection, credential or trial data requirement for the public exercise.

~~~sh
d=release/sepolia/replay/block-range/logbook
node "$d/verify.mjs" example
node --test "$d"/*.test.mjs "$d"/../state/*.test.mjs
~~~

Compare the [aggregate answer](results/example.json). Expect 12 headers, 17 receipts, one revert, two names and two posts, plus six refusals and two successful repairs. These [inputs](example) are **invented**. Their receipt roots and two storage snapshots were constructed in a separate Python implementation. The state roots for blocks 1–10 are placeholders. At 11 and 12 we build actual example state tries. All 11 non-empty transaction roots, **including block 12**, and all 17 transaction hashes are invented labels. Block 11 has an empty transaction trie. [Two regression checks](example-scope.test.mjs) reproduce these boundaries and the unit conversion. No transaction was signed, executed or broadcast to create the example.

Try a private query with the **example pins only**. The returned text is data and must never be evaluated or inserted as HTML.

~~~sh
tip=0xf008ff1933a050c9560a9cf9e34dcb3cc1fe4d847fbcc38ee426a472d0959a9b
binding=c8e87a9c601b9a3aab6e56a7a85ee2e0985c56a3b4f61b0a9210b86898ff3aee
for point in 11 12; do
  printf '%s\n' mist | node "$d/recover.mjs" "$point" 12 "$tip" "$binding" \
    "$d/example/proofs.ndjson" "$d/example/blocks.ndjson" "$d/example/receipts.ndjson"
done
~~~

Try `fern` with the same three files. In this exercise `mist` changes hands between 11 and 12. One whole test unit equals 10¹⁸ integer base units. The 51,900 in credit is `51900000000000000000000` base units, including 5,400 whole units pending plus 46,500 already credited. Its 100 whole units staked are separate and the original writer is unchanged. Direct income and rewards describe the account and must never be added again to the credit. All quantities in the output use integer base units.

## Independent run on a retained local trial

1. Record who operated storage and what was in it before this request. Obtain the actual local end hash and ordered program binding from an independent, authenticated source. Neither a pin found beside the files nor the label “Sepolia” establishes the right history. The local clock and genesis differ from public Sepolia even though the numeric chain ID was reused.
2. From a **general** archive obtain the following results before choosing a name. Keep one result or JSON-RPC success envelope per line. Keep responses local. These commands make no requests.

| File | Contents |
| --- | --- |
| `BLOCKS` | Every `eth_getBlockByNumber(n,false)` from 1 to 170. Hash lists only. No body or key material. |
| `RECEIPTS` | [Block receipt arrays](https://ethereum.github.io/execution-apis/api/methods/eth_getBlockReceipts/) in transaction order. An empty array can be omitted only if the header commits to no receipts, gas or events and an empty transaction root. |
| `PROOFS` | Four [eth_getProof](https://eips.ethereum.org/EIPS/eip-1186) responses with an empty storage list at 170. See [the ordered binding definition](../state/README.md#what-the-reader-checks). Runtime bytes need separate source verification. |

3. Stop the builder and disconnect the reader from the network. Using **your own** pins and private paths, run the aggregate check. Optionally supply both [storage frames](../state) at 97 and 170. Keep them out of the recovery inputs during the first run.

~~~sh
umask 077
d=release/sepolia/replay/block-range/logbook
node "$d/verify.mjs" trial "$TIP" "$BINDING" "$BLOCKS" "$RECEIPTS" "$PROOFS"
node "$d/verify.mjs" trial "$TIP" "$BINDING" "$BLOCKS" "$RECEIPTS" "$PROOFS" "$FRAME97" "$FRAME170"
~~~

4. For a local view, enter the selected name on standard input after starting the next command. Read a second name and compare the original writer at 19 and 20. Use a new private output location. To test real availability, withhold a segment from the input set, then obtain the missing response from a **different** holder. The receiver also accepts mixed files and repeated, conflicting candidates. It checks the selected commitment before use.

~~~sh
private=$(mktemp -d)
node "$d/recover.mjs" 19 170 "$TIP" "$BINDING" "$BLOCKS" "$RECEIPTS" "$PROOFS" > "$private/before.json"
node "$d/recover.mjs" 20 170 "$TIP" "$BINDING" "$BLOCKS" "$RECEIPTS" "$PROOFS" > "$private/after.json"
~~~

5. On [the recovery thread](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/88), report the revision, runtime version, general sources of the history and pins, whether any builder service was available, and aggregate results or the first missing record. Separate an invented example, replay of provided data and independent retention. **Keep the original files, account identities, named outputs and access details private.** No signing, transfers, key collection or deployment is needed.

## What is checked

* [Receiver](recover.mjs) recomputes Cancun header hashes backward from the supplied tip to the local genesis. It tries candidate program paths under the terminal state root and matches the address and code hash order against the supplied binding.
* [Receipt check](receipts.mjs) rebuilds the ordered trie, type byte, status, cumulative gas, log positions and bloom. The committed receipt determines the log, never a provider label. A provider-supplied sender, transaction hash, hash list or price does not identify the transaction. No transaction association or body verification is claimed here.
* [Event accounting](ledger.mjs) checks trial token movements, NFT epochs, publication IDs and exact UTF-8 bodies, direct income and settlement. [Distribution](rewards.mjs) uses integer remainders and excludes the payer’s own names during a payment. Reverts add no actions. The amounts are the experimental contract's behavior. They carry no endorsement of an economic rule.
* [Optional state comparison](storage.mjs) separately opens the four program paths and storage commitments for each supplied point. It checks the token supply, observed balances, liabilities, ownership, earnings, stake and publications. Wallet nonce is checked only against storage and the reference when available. This local storage profile includes touched zeros. The generic proof rules are unchanged.
* [Loss exercise](repair.mjs) removes one header, one receipt set and one proof, checks each absence and each altered replacement, then offers conflicting candidates in both orders. Every retained view must be identical to the initial view. The automatic test uses copies inside one process. Real replacement by a different custodian is still necessary.

A correctly pinned chain and a known trial program are prerequisites. Terminal code commitments alone cannot prove the origin, behavior or historical continuity of those contracts. The output never restores signing power. It cannot demonstrate independent initial trust, finality, total execution correctness, a public deployment or future availability.

This profile is bounded to local Cancun, no withdrawals or blobs, up to 128 receipts per block, 4,096 blocks and receipts in total, 32 MiB across up to 64 files, four candidate groups per height and 16 selected points. Malformed envelopes, excess inputs and unsupported histories can stop recovery. Never infer an empty account from an incomplete result.

## Measured local results

| Trial | Receipt roots | Receipts | Reverts | Names | Posts | Compared points |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [A](results/first.json) | 170 | 29 | 2 | 2 | 3 | 11 |
| [B](results/second.json) | 170 | 29 | 2 | 2 | 3 | 11 |

The [first](results/report-first.json) and [second](results/report-second.json) runs used only receipts, hash-only blocks, four end proofs and the supplied pins. The owner changed between 19 and 20 while credit, stake, direct income, rewards and pending amounts stayed positive and equal across the transfer. Original publication heights, writers and bodies agreed with the previously committed Geth and Python execution comparisons. At 97 and 170 the additional state checks matched in both [A](results/checked-first.json) and [B](results/checked-second.json). Dropping header 78, receipts 20 or one terminal path stopped each run. Correct replacements restored all 11 views in either order. One operator held both archives.

## Regenerating or comparing local inputs

Use the [existing Python setup](../eels/ORDINARY.md#run) to define `reader` and create a new private output directory. To rebuild the invented data, run the first pair only.

~~~sh
reader "$d/invented.py" "$out/invented"
diff -r "$d/example" "$out/invented"

# Optional held-history projection. Skip with native general archive results.
reader "$d/../eels/receipt_projection.py" 170 "$TIP" "$lock" "$BODIES" "$NODES" "$out/projection"
# Optional comparison after recovery with original control views kept aside.
# TRIAL is first or second. REFERENCE is the private EELS replay with all 11 views.
node "$d/compare.mjs" "$TIP" "$BINDING" "$FRAME97" "$FRAME170" "$REFERENCE" \
  "$d/../eels/results/$TRIAL.json" "$BLOCKS" "$RECEIPTS" "$PROOFS"
~~~

The two [execution readers](../eels) remain the stronger control for signatures, bodies and actual execution. The [storage-only route](../state) can work when an archive kept snapshots but lost receipts. Choose the available evidence and report the limit.
