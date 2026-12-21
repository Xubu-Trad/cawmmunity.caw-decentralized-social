# What needs to survive a restart?

Each holder keeps their own private inventory on the intended recovery computer. The [recorder](custody-inventory.mjs) lists the exact bytes that one holder used when both offers and the seal matched. After a restart, [the reader](custody-round.mjs) must still reconstruct that agreement from those inputs. Each side gets a different card. Never use another person's digest to open your card.

A comparison cannot prove a physical restart, independent custody, an outage or the time. A card is **not a backup**. It has paths, lengths, SHA-256 digests and a binding to the round. It has no receipt contents and cannot replace a lost record. Keep it and every setup value private. Do not put those in the repository, an issue, a shared terminal or a screenshot.

## People and timing for a new trial

1. A and B run separate machines under separate control. Each acquires a full local trial history through their own independently selected source before the planned outage. Each also needs the same agreed verification policy. Disclose who ran the origin, the storage and any common upstream or backup. Copies and pins from the original builder cannot establish this. If the independent paths are missing, report **NOT RUN**.
2. A third person independently obtains the headers and program proofs from their own node or retained archive. A and B each confirm that person's identity and [reference](custody-reference.md) using an existing trusted contact channel independent of the archive. Compare it locally. Holders still check all the receipts. The reference alone cannot reconstruct a name.
3. For the first rehearsal, the reference observer may also witness the outage if independent of both holders and the builder. Record **one shared witness**. Prefer two independent witnesses for stronger timing evidence. Record each clock's source and error bound, including uncertainty about observing or relaying an event. Unknown uncertainty leaves the order unverified.
4. Have both holders record their inventories, restart the intended restore computers and reopen their copies before the cutoff. Keep each host disconnected during its check. Confirm readiness through an independent channel. Record the latest plausible time of either successful reopen. It must precede the earliest plausible time of the outage.
5. The witness checks the cutoff itself. Record which services stopped, how access to builder paths, remote storage and fallback interfaces was denied, and what both holders could still reach. The witness then chooses a **new** challenge. The latest plausible outage must precede the earliest plausible challenge. If the intervals overlap or touch, report ordering unverified. Never issue an early challenge to save time.

## Inventory on each computer

Use a trusted, private Linux machine, Node 24.20 or later in the 24 series and Bash. No wallet, account download, key or sign-in is required. Work from `release/sepolia/replay/block-range/logbook`. Paths and pins appear in local process arguments. Use a single-user environment, a private terminal and no command logging. Do not source a file of commands supplied by anyone else.

Use two private, existing, owner-only folders with different names. Set `STORE` to an absolute path on persistent local storage. Set `NOTES` to a different private folder outside the holding tree. Use 0700 directories and 0600 files, canonical paths, regular files, no links and no concurrent writers. The card must have a new name. Keep an offline copy of your recovery source revision, runtime, required modules, commands, observations and agreed values separate from the data. Check that the machine can run the reader after disconnecting. The input card excludes the runtime and notes.

### Try it with public invented data

The following creates private copies for one rehearsal. Run only your own part. A new `records` directory or a generated retained path is created. Preserve the exact location in your notes. Do not prepare another store after restarting.

```bash
set -euo pipefail
umask 077
: "${STORE:?choose a private persistent parent}" "${NOTES:?choose a different private folder}"
tip=$(node -p "require('./example/pins.json').tip")
binding=$(node -p "require('./example/pins.json').binding")
pins=(example "$tip" "$binding" example)
# Side a only
SIDE=a
ROOT="$STORE/records"
mkdir -m 700 "$ROOT"
install -m 600 example/{blocks.ndjson,receipts.ndjson,proofs.ndjson,before.json,after.json} "$ROOT/"
archive=(records "$ROOT/blocks.ndjson" "$ROOT/receipts.ndjson" "$ROOT/proofs.ndjson")
```

For side b, run the common setup above through `pins`, skip the side a commands and use the following.

```bash
SIDE=b
ROOT=$(TMPDIR="$STORE" node custody-practice.mjs --prepare-held)
archive=(held "$ROOT/roles" "$ROOT/partial")
```

In the public control, receipt mode needs **3 files and 45,096 bytes** on A and **29 files and 45,623 bytes** on B. The held files include the program order, scope marker, twelve headers, eleven nonempty receipt batches and four account proofs. The two frames are outside these counts. For the storage control, both sides instead set `pins=(example-state "$tip" "$binding" "$ROOT/before.json" "$ROOT/after.json")` before making offers.

### With a separately acquired 170-block history

Skip the public setup. Follow the [local profile](CUSTODY.md#before-the-outage) with your independently chosen pins and existing private `ROOT`. Use absolute paths for every archive file and both storage frames. The receipt policy requires the previously authenticated eleven-view comparison. The storage policy needs complete frames for **97 and 170** and no eleven-view summary. All input files must be under the same private root for this inventory. The held subfolder must contain only retained records. Keep unrelated material and any incomplete acquisition separate. The existence of a card cannot replace evidence that the operator held these materials in advance.

### Record, restart and reopen

[Make the offers and confirm](CUSTODY.md#before-the-outage) with your partner. Enter your own variables without sending them to the witness. After both confirm the exact same seal and before any cutoff, run the following.

```bash
CARD="$NOTES/round-one.private.json"
check_local() {
  node custody-inventory.mjs "$1" "$CARD" "$2" "$ROOT" "$SIDE" "$ROUND" \
    "${pins[@]}" "$A" "$B" "$SEAL" -- "${archive[@]}"
}
check_local record -
```

Keep `privateCardSHA256` **apart from both the card and the archive**. Write down your private locations, exact revision, side, source order, policy, round, pins, A, B and seal. Never put the card in the holding tree. Both paths must survive the restart. `temporaryLocationDetected` flags common temporary locations or filesystems. A false value does not establish persistence. If flagged, stop and arrange suitable storage before relying on a restart. No check can tell if an administrator will wipe a volume.

After the restart, reload your own private variables, arrays and function from trusted notes only. Use `PIN` from your earlier separate record. Do not derive it again from the card. Run just the following.

```bash
check_local reopen "$PIN"
```

A successful reopen reports the file count, byte count, `matchesEarlierCard` and `checkedPriorAgreement`. It derives the file list from your command, never from paths claimed in the card. It checks exact bytes and locations before and after rebuilding the agreement. An error exits 2 with no standard output. Never overwrite an existing card or regenerate a missing one as evidence of earlier retention. Resolve failures before cutoff or report them. After the witnessed outage use [answer, check and private restore](CUSTODY.md#after-the-outage). Return only aggregate results and any shared dependencies.

## What was checked

[ahdmesh's R-02 and R-03](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/100#issuecomment-7898370488) used a single operator on the invented history. R-02 completed twelve round operations with different formats and compared 96 historical fields, 16 terminal fields and both authors. R-03 checked twelve headers, eleven parent links, four program pairs and two matching independent reference calculations without supplying receipts. This did not independently reimplement proof validation. His review excluded the optional state comparison, negative cases and OS-level network isolation. Both original trials remain **NOT RUN** for independent custody.

Run `node --test custody-inventory.test.mjs` to check both public sizes, new processes, altered inputs, an omitted receipt, missing frame, wrong pins, permissions and non-overwrite. The tests need only the public example and Node 24 on Linux.

### Local storage drill

The [local test driver](custody-inventory-check.mjs) uses Node 24 on Linux x86-64 with the standard library paths, Bubblewrap and unprivileged user namespaces. It accepts three separate private directories outside the checkout. The records and retained parents each contain `first` and `second` as in [the earlier drill](CUSTODY.md#checking-storage-without-the-builders-account-summary). The frame parent has four original proof inputs, two per trial. The public summaries alone cannot be used here.

```bash
set -euo pipefail
umask 077
node custody-inventory-check.mjs "$RECORDS_PARENT" "$RETAINED_PARENT" "$STORAGE_PARENT" \
  | cmp - custody-inventory.local.json
```

On 21 December 2026 UTC the [local output](custody-inventory.local.json) covered both original histories. The recorder used **five stream and frame files** on one side and **207 held and frame files** on the other. Four switched card digests and four cases of withheld receipts failed. After replacing only the withheld inputs, each side reopened its inventory in a fresh process before a new challenge. Each pair restored the same 166 views, two names, three publications and twelve changes to the transferred name.

We ran 32 child processes in separate network and filesystem namespaces. Each saw its own read-only records and the source, without the original stores or the other working copy. Only recording had a writable notes folder. The driver used temporary working copies from one operator. No actual host reboot, outside acquisition or witnessed outage occurred.

The initial run refused the recorder's own folder under Node's path permissions when test folders shared a name prefix. After separating those names the runtime refused the file flush under its permission mode. The driver now isolates the recorder with the operating system, keeps the file and directory flushes and uses additional Node file permissions on reads. The first isolation check stopped when checking a hidden location raised a permission error. It now recognizes that specific denial and still aborts on unexpected errors or accessible peer data.
