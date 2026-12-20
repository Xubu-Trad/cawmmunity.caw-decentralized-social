# Follow the Sepolia history after recovering a gap

[Checkpoint reader](continue.mjs) · [Receipt reader](continued-receipts.mjs) · [Account reader](continued-accounts.mjs) · [Recovery from pieces](shuffled-pilot.mjs)

On 20 December 2026 we reopened [seven retained observations](GAP.md) and followed a new sync committee to execution block **12,378,167**. The observation was recent at 19:46:10 UTC. Treat it as historical after 20:26:24 UTC. Its starting point still depends on an operator’s prior choice. It grants no release permission.

## What was checked

| Measure | Observed |
| --- | --- |
| Earlier signed slot | 11,833,600 |
| New checkpoint and signed slot | 11,838,432 at 19:26:24 UTC |
| Slot of the signature | 11,838,498 |
| Participation | 485 of 512 |
| Committee transitions | 1 from point seven, 343 from Geth’s embedded checkpoint |
| Earlier child and newer execution parent | 12,373,676 and 12,378,167 |
| State checks | Two proof sets each from PublicNode and Tenderly, verified in JavaScript and Go |
| Lifetime of the recent label | At most one hour **from the slot**, including time spent reading transactions and accounts |

[Collected report](reference-continued/report.json) · [External statements](reference-continued/step/checkpoint/pki/external.json) · [Signed evidence](reference-continued/step/checkpoint/witness.json) · [Two history proofs per service](reference-continued/step/window.json)

The first collection ended before it produced a usable checkpoint. Keep it incomplete. At a separate diagnostic check near 19:41 UTC the two services announced epochs 369950 and 369951. Both passed the saved TLS identity checks. At 19:42:41 both reported 369951. That difference could explain the initial failure, but we lack a precise cause for that attempt. The successful retry used a fresh directory. All earlier checks were repeated. No attempt combined two different epochs, replaced an endpoint automatically or relaxed an age or TLS check.

The two services are ethPandaOps and ChainSafe. The reader requires a canonical, finalized, non-optimistic header from a third service, PublicNode. The signed consensus head can be later than their checkpoint. In that case both identities and their ancestry must match. The new state has to prove the child of the previous signed head, its time and the earlier beacon root. See [EIP-2935](https://eips.ethereum.org/EIPS/eip-2935) and [EIP-4788](https://eips.ethereum.org/EIPS/eip-4788) for the history contracts.

**Who is trusted?** The operator chooses the starting root, the Ethereum network, endpoint and certificate pins, runtime, code revision, clock, count and retained fingerprints. A history file cannot choose a provider, binary or verification mode. The signed evidence and proof checks do not establish that the services have unrelated operators, that the observer witnessed TLS on an earlier computer or that the user’s original root was trustworthy. Obtain a recent checkpoint under independent custody and check its provenance outside this repository. [Ethereum’s weak subjectivity explanation](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/) covers why a starting point matters. No special signing service, proxy, new authority or release key was introduced.

## Repeat the signed history

Use Bash, a private Linux directory, Node 24.20.0, Go 1.27.5 and the [operator environment](../operator/README.md). Follow [the seven-observation procedure](GAP.md#reproduce-the-historical-result) through the definitions of `old`, `tail` and `scratch`. Use LF text. Retain the 35 checked history files or the [alternate committee history](ROTATIONS.md) separately. The example strings below reproduce a historical comparison. For a real read retain the chosen inputs and all fingerprints independently of the downloaded records.

```bash
# From release/sepolia/replay/corroborate, after the seven-observation definitions
set -euo pipefail
umask 077
export GOTOOLCHAIN=local CGO_ENABLED=0 GOFLAGS='' GOWORK=off GOPROXY=off GOSUMDB=off
p8=4374b3114a27f007e3fc89636a02b89991935192f4a6c621fd437478b39f4356
w8=83011f47c4059021246c9e51882b26c265c0e2dfc7b1100b8ba1ac6a0d23d8df
steps=("${old[@]}" "${tail[@]}" reference-continued/step "$p8" "$w8")
(cd reference-continued && sha256sum --quiet -c SHA256SUMS)
node --test --test-concurrency=1 *.test.mjs
node continue.mjs verify 8 tenderly "${steps[@]}" > "$scratch/verified.json"
cmp "$scratch/verified.json" reference-continued/verified.json
```

On our Linux machine we also used `unshare --user --map-current-user --net --` before the node command to disable networking. If namespaces or the dependencies are unavailable, report that part as untested. A timer, failed command or missing file is never a successful comparison.

For a new collection, only the last observation is online. The prior observations must be complete. Open a fresh destination. A new observation has to fit within one history window of the previous signed slot. If too much time has elapsed, choose a new independently validated history or restore intervening evidence. Do not alter the clock.

```bash
# Only when the previous signed head remains within the supported range
node continue.mjs --online 9 tenderly "$scratch/nine" "${steps[@]}" > "$scratch/nine.json"
# Review and retain the two new digests away from the supplier before reopening
: "${p9:?chosen ninth witness fingerprint}" "${w9:?chosen ninth proof fingerprint}"
node continue.mjs current 9 tenderly "${steps[@]}" "$scratch/nine" "$p9" "$w9"
```

The outside count and one distinct directory, witness fingerprint and proof fingerprint per retained step protect against an accidentally shortened history. Keep the count separately as well. If the reader is given an older count and its matching historical fingerprints, it cannot know that a newer history was once held elsewhere. The reader accepts a total of 8–16 observations. A single history step covers at most 8,191 slots. The two-height account reader also limits the total span from point seven to four history windows. Underlying committee coverage, block type, occupancy of adjacent slots, payload size, provider limits and the one-hour check can stop collection sooner.


## Connect receipts to two account readings

[Recorded public results](reference-continued/pilot.json) · [Four earlier account paths](PROJECTED.md)

Start with the separately reviewed Go verifier build from [the receipt exercise](GAP.md#verify-full-transaction-and-receipt-sets). On this Linux amd64 build its SHA-256 was `4b02a7f0ea3d5ea733e3142dce7c5060207618858472cdf945f364bde7821aa6`. Do not take an executable or digest from a response provider. Use the same Bash session as above. The `archive` directory contains the two existing proof packets for **12,373,674**, one from ethPandaOps and one from Thirdweb, obtained in the previous trial. Those services are not asked to supply the old account proofs again.

```bash
: "${digest:?review the local verifier first}" "${archive:?earlier pilot proof folder}"
blocks="$scratch/blocks-eight"
accounts="$scratch/accounts-eight"
node continued-accounts.mjs --acquire "$accounts" "$archive" \
  --fetch "$digest" "$blocks" verify 8 tenderly "${steps[@]}" > "$scratch/collected.json"
node continued-accounts.mjs --reopen "$accounts" "$archive" \
  --both "$digest" "$blocks" verify 8 tenderly "${steps[@]}" > "$scratch/checked.json"
```

We used `current` at collection time. The new verification should use `verify` for the historical result. The same execution block can be read without pilot data via `node continued-receipts.mjs --both "$digest" "$blocks" verify 8 tenderly "${steps[@]}"`. Use a fresh directory and `--fetch` for online collection. Only the two named providers and fixed public test projections are in scope. No private endpoint, seed or wallet is required. Running the online command reveals the **public test queries** and network metadata to each provider.

If account capture is interrupted after the complete block and receipts have been retained, use `--resume` with `--both`. The reader will check the same history and receipts before using any account response. It looks up individual data by checkpoint, provider, method and arguments. A cached response remains untrusted. A damaged or wrongly labeled record can stop the read. Preserve that attempt and retry in a separate directory. If receipt collection itself broke, a fresh packet is necessary. A missing archive is not evidence of an empty account.

### Measurements

| Test | Result |
| --- | --- |
| Complete bodies and complete receipt arrays | PublicNode and Tenderly, including both crossed pairings |
| Block 12,378,167 | 228 transactions, 217 successful, 11 reverted and 554 logs |
| Header gas used and last receipt cumulative gas | 73,276,564 and 120,804,958 recorded separately |
| Earlier account path | 12,378,167 → 12,373,674 with a new history proof from each current source |
| Account readers | Four combinations at each height, one public test payer and three projected contract addresses |
| Public pilot account at these two heights | 2.5 test ETH and nonce zero at each height |
| Projected TestCaw, CawUsernameRegistration and FundedNames addresses | No account at any of the three projections at either height |
| Account retrieval during the original comparison | 16 responses fetched, four repeated requests reused, zero requests for the prior account proofs |

The JavaScript and Go readers check each path and account, including absent projections. Geth also derives the transaction associations. The header gas field and the last cumulative gas field are different in this block. [EIP-8037, receipt semantics](https://eips.ethereum.org/EIPS/eip-8037#receipt-semantics) explains how the two totals can differ. We preserve both and verify each against its own committed data. These are proof and receipt checks. We have not re-executed the public block, inferred that a key is available or read a deployed CAW balance. The test payer’s state at these heights says nothing about permission to spend. A member’s practice wallet on the site is unrelated.

The earlier and newer account paths travel privately. Only the consensus records, system proofs and aggregate results are published. An independent collector must keep or acquire the actual bodies, receipts and pilot proof packets to repeat that part. JSON key order and some non-consensus fields can differ. Compare the authenticated roots and results, and retain exact hashes for each copy. We do not claim perpetual access to either RPC source.

## Restore from four pieces

[Offline result](reference-continued/pieces.json) · [Coverage tests](reference-continued/controls.json) · [One missing proof](reference-continued/needs.json)

An operator holding only part of each response can still read both heights. This example uses a PublicNode body and history path, Tenderly receipts and newer account responses, and the earlier Thirdweb responses. The response array contains **no supplier, block number or role labels**. The reader tries each response against both authorized state roots. It needs an unambiguous proof at exactly one root, with no duplicate address per root. Only a verified pilot nonce determines the other three addresses. The JavaScript and Go readers then recheck the path and all four proofs at each height.

```bash
parts="$scratch/pieces"
mkdir -m 700 "$parts" "$parts/block" "$parts/receipts"
cp "$blocks/publicnode/block.json" "$parts/block/"
cp "$blocks/tenderly/receipts.json" "$parts/receipts/"
node shuffled-pilot.mjs --divide "$accounts" "$archive" 12378167 "$parts/path" "$parts/proofs"
join8=(--join "$digest" "$parts/block" "$parts/receipts" verify 8 tenderly "${steps[@]}")
node shuffled-pilot.mjs --needs "$parts/path" "$parts/proofs" "${join8[@]}"
node shuffled-pilot.mjs --read "$parts/path" "$parts/proofs" "${join8[@]}" > "$scratch/pieces.json"
node piece-controls.mjs "$parts/path" "$parts/proofs"
```

The division command just copies two data types. Someone who already holds the four pieces can start at `join8`. The history file is a JSON object with arrays `headers` and `history`. The proof file is a JSON array of up to eight [account proof responses](https://eips.ethereum.org/EIPS/eip-1186) without JSON-RPC envelopes. Use private directories and regular files. Each account array and history file is limited to 2 MiB. The sample sizes were 14,886 bytes for history, 58,740 for proofs, 547,896 for the body and 632,793 for receipts. Exact file fingerprints can differ across suppliers. Compare authenticated headers, roots and the two **views**. Do not use a byte count or the JSON report as a trust anchor.

### Missing evidence

`--needs` repeats the signed history and receipt checks. It tells you what the two authorized state roots are still missing. It does **not** verify the separate history path, return a balance, or count a missing row as a proof of absence. Without the pilot it cannot determine which three other addresses are needed. Always finish with `--read`. Here is the incomplete control for the exact ordering produced by `--divide`.

```bash
short="$scratch/short"
mkdir -m 700 "$short" "$short/proofs"
cp -a "$parts/path" "$parts/block" "$parts/receipts" "$short/"
node --input-type=module - "$parts/proofs/unordered.json" "$short/proofs/unordered.json" <<'NODE'
import {readFileSync,writeFileSync} from 'node:fs';
const input=JSON.parse(readFileSync(process.argv[2]));
if(input.length!==8)throw Error('need eight rows');
writeFileSync(process.argv[3],JSON.stringify(input.slice(0,7))+'\n',{flag:'wx',mode:0o600});
NODE
node shuffled-pilot.mjs --needs "$short/path" "$short/proofs" "${join8[@]}"
```

The isolated seven-row run asked only for the FundedNames proof at **12,378,167** and returned neither account view. At 12,373,674 the request list was empty.

The coverage tests use fixed state roots in isolation. They check 16 orderings, each of eight individual omissions and eight repeated paths. They reject 24 altered responses. Both path readers refuse six further changes to the history or proof order. These controls alone do not verify a signed checkpoint.

### Reopen without the original storage service

The [isolated runner](isolated-pieces.sh) uses a trusted clean checkout, a preinstalled Node binary and Go toolchain, the reviewed Go module cache, and Linux user, PID and network namespaces. The sample was tested with bubblewrap on Ubuntu x86-64. Use a plain directory with 35 retained history files here. The alternate committee history is supported separately by the normal reader. Do not keep original capture files under the program or toolchain paths. Use a separate account or disposable machine if you do not control the host or the checkout.

```bash
bash isolated-pieces.sh --controls "$parts" "$HISTORY" "$digest"
bash isolated-pieces.sh --needs "$short" "$HISTORY" "$digest"
bash isolated-pieces.sh --read "$parts" "$HISTORY" "$digest"
```

The runner checks that only loopback is visible, that its mounted input roots reject writes and that the original Git directory is absent. It mounts the four named inputs and 35 period files individually. Each run gets fresh private working space and a Go compilation cache. The directory is printed to standard error for the operator to manage. The first version of the wrapper omitted a required registration proof module. After including it, the isolated coverage checks matched. With all four files present, the output was byte-for-byte identical to the earlier separated read. In a separate network-disabled run of the signed history we also traced socket creation and connection attempts. Neither was observed. The program can still see its reviewed source and public reference records. Local isolation tests the required inputs. Independent custody and a separate operator remain open.

## If nobody has the old account packets

The ordinary proof reader is offline. If no prior account folder or proof path remains, follow the signed-history steps first and skip directly here. The separate [refill tool](refill.mjs) makes explicit read-only network calls. This also provides a reproduction route for a reviewer with **no earlier pilot packets**. You still need the retained committee history, the approved checkpoint chain, a reviewed receipt verifier, and the ordinary body and receipt data. For a fresh collection of those two files use the receipt-only command first, with `--fetch` in place of `--both`.

```bash
# If necessary, retrieve receipts using an unused location. Do not repeat if you have the files.
blocks="$scratch/new-block-copies"
node continued-receipts.mjs --fetch "$digest" "$blocks" verify 8 tenderly "${steps[@]}"
join8=(--join "$digest" "$blocks/publicnode" "$blocks/tenderly" verify 8 tenderly "${steps[@]}")

# Start with neither the historical account file nor the path between the two heights.
empty="$scratch/new-pilot"
node refill.mjs --start-online panda thirdweb "$empty" "${join8[@]}" > "$scratch/refetched.json"
node shuffled-pilot.mjs --read "$empty/path" "$empty/proofs" "${join8[@]}" > "$scratch/refetched-offline.json"
node refill-controls.mjs "$empty/proofs"

# For the seven-row example only, retain the old path and request the single missing response.
if [[ -n "${short:-}" && -f "$short/proofs/unordered.json" ]]; then
  fixed="$scratch/repaired"
  node refill.mjs --repair-online panda "$short" "$fixed" "${join8[@]}" > "$scratch/repaired.json"
  node shuffled-pilot.mjs --read "$fixed/path" "$fixed/proofs" "${join8[@]}" > "$scratch/repaired-offline.json"
fi
```

For `--start-online`, the first service supplies account proofs and the second supplies the connecting history. The two names must differ. The four fixed choices are `panda` (ethPandaOps), `thirdweb`, `publicnode` and `tenderly`. They are transport options only. No input can substitute an endpoint, program or account. If the historical data are unavailable the operation may fail. There is no automatic provider substitution. The repair variant takes a path and proof array from a previous capture. It never changes those files. It can only fill omissions. It rejects a complete input, an invalid response or a duplicate. It does not discard or silently replace a disputed proof.

All three modes verify all retained checkpoints and the crossed receipt set first. A proof request uses an empty list of storage keys and the [block hash with `requireCanonical`](https://eips.ethereum.org/EIPS/eip-1898). If the test payer is missing, the reader asks for that address before deriving the three projections. After each answer it recalculates which proofs are needed. It never uses an address or endpoint supplied by an archive to select an arbitrary query. Each attempt makes at most eight account proof requests. The CLI separately checks chain identity. The final path and proof array are written only after both readers agree. The private `candidates` directory holds individual untrusted responses. Each file gets a numbered name after validation and a complete write. A partial attempt, a saved directory or a file count is never a valid account view. If a write fails or is interrupted, keep the attempt and use a separate destination.

Public services learn the requested test addresses, headers and the requester’s network metadata. There are no bearer credentials, private endpoints, user account inputs or transaction submission methods. A service may withhold data. Different domains do not establish different control.

[Thirteen controlled repairs](reference-continued/refill-controls.json) used 34 missing responses, including one full set, eight single omissions and partial groups. They repeated no request for a retained proof. The controls refused a response at the wrong height, an altered balance and an unexpected address. They use fixed test roots and a local response function. We also stopped after three responses. In the controlled run the retry used five more, a complete retry used none and a damaged prior response stopped the read.

### Resume after an interruption

The following test uses local account proofs, ends the first process deliberately and later asks two public services for data. Use the prior `parts` directory in place of `empty` if that is the full response set you hold. The first command receives no service or network configuration. The restart repeats the signed history, receipt checks and each saved proof. It uses only the eight possible numbered candidates. It ignores scratch names and rejects invalid numbered evidence. If all eight are present, only the connecting history must be retrieved.

```bash
pending="$scratch/stopped"
finished="$scratch/resumed"
status=0
node refill-controls.mjs --stop-after-three "$empty/proofs" "$pending" > "$scratch/partial.out" || status=$?
test "$status" -eq 75
test ! -s "$scratch/partial.out"
test ! -e "$pending/path" && test ! -e "$pending/proofs"
# A new explicit choice of providers and an unused destination
node refill.mjs --resume-online thirdweb panda "$pending" "$finished" "${join8[@]}" > "$scratch/resumed.json"
node shuffled-pilot.mjs --read "$finished/path" "$finished/proofs" "${join8[@]}" > "$scratch/resumed-offline.json"
```

This tests an application exit. It cannot establish power-loss durability for someone else’s disk. A retry can still fail if the providers no longer have the requested history, if the retained chain cannot be authenticated or if the selected files disagree. Do not change the expected hashes to match the reply.

### Observations with public sources

| Inputs available | Explicit selection on 20 December, UTC | Outcome |
| --- | --- | --- |
| Seven responses plus the earlier path | PublicNode, then a separate Tenderly attempt | Neither returned a usable answer. No account result. |
| No pilot responses and no path | Tenderly for account proofs | Incomplete before the history step. |
| Seven responses plus the earlier path | ethPandaOps, 20:23:44 | [One account proof](reference-continued/repaired.json). The proof and path files now matched the original four-piece example byte for byte. |
| No pilot responses and no path | ethPandaOps for account proofs, Thirdweb for history, 20:25:34 | [Eight account proofs and a new history path](reference-continued/refetched.json). Different file hashes, matching views at both historical heights. |
| Three saved candidates from the stopped process | Thirdweb for missing proofs, ethPandaOps for history, 20:29:02 | [Five account queries](reference-continued/resumed.json), the same two complete views and 228 verified receipts. |

[Unsuccessful attempts](reference-continued/incomplete.json) stay visible. PublicNode returned RPC error 4444. The Tenderly reader did not receive an accepted proof result. The earlier calls to both services succeeded during the original comparison. We cannot infer why a later query failed from these responses. Each alternate run used a new destination. We added numbered recovery files after the first missing-response trials. At the controlled stop the process returned 75, its standard output was empty, and there were exactly three public proof candidates on disk. The live restart reused those three responses and no previous path.

These later runs still used the same earlier period data, eight chosen checkpoints and ordinary retained block and receipt files. The eight-proof run needed neither an original pilot packet nor a preselected balance. The one-proof run retained the other seven responses. All the live tests came from one operator’s environment. An [independent reproduction](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73) should identify which inputs the reviewer obtained independently, give the head age and exact code revision, state whether the result agrees at both heights and record any first failure. Keep original account files, real identities and credentials out of a public report.

### Reopen a replacement in isolation

Set `new` to a recovered directory. Choose a fresh destination for each repeat. Use the original split files from `parts` or a retained complete packet's PublicNode block and Tenderly receipts. No complete account packet is mounted.

```bash
new="$empty"
testdir=$(mktemp -d "$scratch/independent.XXXXXXXX")
cp -a "$new/path" "$new/proofs" "$testdir/"
mkdir -m 700 "$testdir/block" "$testdir/receipts"
cp "$blocks/publicnode/block.json" "$testdir/block/"
cp "$blocks/tenderly/receipts.json" "$testdir/receipts/"
bash isolated-pieces.sh --read "$testdir" "$HISTORY" "$digest" > "$scratch/from-replacement.json"
```

The regression suite included 60 passing checks. It covers the outside count, pinned proof and witness identities, rotation continuity, time, historical and recent modes, receipt source selection, naming, gaps, duplicate evidence, wrong-chain responses and interruption files. A local pass is evidence about these tests only.

### Compare an independent result

Run the comparison on your new offline output. It only compares the saved readings. It cannot establish that you executed the verification commands or chose a good starting point. The checks deliberately exclude the serialization of proof files and retained transport metadata.

```bash
node --input-type=module - "$scratch/refetched-offline.json" <<'NODE'
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const get=path=>JSON.parse(readFileSync(path,'utf8'));
const expected=get('reference-continued/pieces.json'), observed=get(process.argv[2]);
for (const field of ['schema','network','scope','checkpoints','checkpoint','prior',
  'responses','receipts','receiptRoot','transactionsRoot','views','historyPathChecked',
  'completeViewReturned','accountReadersAgree','initialTrustEstablished',
  'independentCustody','currentBalanceProven','fundedUsernameRecovered',
  'executionReplayed','spendingApprovedWei','signingEnabled','publicTransactions']) {
  assert(Object.hasOwn(expected,field));
  assert.deepEqual(observed[field],expected[field],field);
}
console.log('Historic comparison matched at',observed.views.map(r=>r.height));
NODE
```
