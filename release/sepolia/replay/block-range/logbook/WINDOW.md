# Recover several account views when the block labels are gone

[Reader](window.mjs) · [Reproduction](window-check.mjs) · [Tests](window.test.mjs) · [Split receipt history](FRAGMENTS.md) · [Single-height storage proof recovery](ADOPTION.md)

A holder has ordinary storage proofs from several dates, in two files. Neither file is complete. Its filenames and request numbers tell us nothing about the block. After a username changes hands, can the receiver tell which evidence still applies and which part it must obtain again?

In the invented sample, 18 of 24 storage positions are absent at the transfer. The receiver can fill **17** from unchanged contract storage. It needs exactly **one fresh path**, the transferred name’s owner. It refuses to substitute the previous owner. One response is enough even when that same path is absent at two later points. The other contracts have changed in the meantime.

## How to check this independently

Use Node 24.20.0 or a compatible 24.x release, Linux and a local filesystem with hard links, directory sync and a private temporary directory. Check out this revision with LF endings. Use a fresh account or machine if possible. The short run needs no dependency install, chain, wallet, application, RPC service or published test funds.

```bash
set -euo pipefail
umask 077
d=release/sepolia/replay/block-range
l="$d/logbook"
work=$(mktemp -d)
node --test --test-concurrency=1 "$l/window.test.mjs"
node "$l/window-check.mjs" > "$work/two.json"
cmp "$work/two.json" "$l/results/window-two.json"
```

For the longer exercise use [the pinned EELS environment](../eels/README.md) to produce the fictional deposit, post and withdrawal. The receiving worker does not use Python. To include the full state and history regression suite, run the last command.

```bash
boot='import sys,runpy;sys.path.insert(0,sys.argv.pop(1));sys.argv=sys.argv[1:];runpy.run_path(sys.argv[0],run_name="__main__")'
"$CAW_EELS_PYTHON" -I -B -c "$boot" "$CAW_EELS_SOURCE" "$l/invented.py" "$work/later" --extended
node "$l/window-check.mjs" --extended "$work/later" > "$work/four.json"
cmp "$work/four.json" "$l/results/window-four.json"
node --test --test-concurrency=1 "$d"/state/*.test.mjs "$l"/*.test.mjs
```

### What to change or withhold

- Mix heights and reverse the order of the proof nodes. Alter the JSON-RPC IDs. The recovered account views must stay identical.
- Supply the old ownership proof to the new account, or change the value on the last row. The batch must fail. A missing target account witness also prevents reuse, even if another block has the same program address.
- Inspect the changed storage slot in [the sample generator](window-fixture.mjs). The test derives the actual owner key from the name’s token and the registry’s mapping at position 2. It compares both values to the independently reconstructed receipt history. A preliminary test removed the first slot in a reply, which could belong to the other name. Its results were discarded.
- Confirm that neither name can be read while the path is missing. The harness stops its own receiving process as soon as it observes a new transfer fragment linked to the receiver directory. It deletes the delivered copy and the receiver restarts with no new inputs. On restart four more staking positions become reachable after proving the owner. The longer record also reuses that proof at 13 and 14. An early assertion omitted the four staking positions. The test now counts them separately.
- Compare the entire account, pool, current holder, continuity and publication authorship to the receipt history at every selected point. An earlier post retains its writer through the transfer. In the extended exercise a new post identifies the acquiring holder. Delete one installed proof file. Both names must be withheld until a byte-identical file can be rebuilt from checked fragments.

## Using an already collected local trial

Before importing data, authenticate the exact end hash, [program ordering and binding](ACQUIRE.md) and storage layout separately. Supply the ordered heights to read, ending at the pinned tip. Use only the matching locked local trial. The first join needs a [retained history](RETENTION.md) or [reconstructed receipt directory](FRAGMENTS.md). Work in a private directory on trusted storage. The destination has to be separate from all input paths. Keep every plan and account output private.

```bash
umask 077
args=("$DEST" 11,12 12 "$TIP" "$BINDING" "$ROLES")
node "$l/window.mjs" --join "${args[@]}" "$RECEIPTS/history" -- "$IN/one.ndjson" "$IN/two.ndjson"
```

The heights and end above are the short example. Replace them together for another matching record. An incomplete join exits 2 and prints no account. Valid partial records can remain for the next attempt. Check the inputs before continuing. With an incomplete collection, inspect the next request list locally. If the only missing evidence is the owner slot, supply that one response. When the receiver already has the evidence but the installation was interrupted, omit the file name after `--`. An empty plan alone says nothing about whether installation has finished.

```bash
node "$l/window.mjs" --plan "${args[@]}" > "$HOLD/wanted.ndjson"
node "$l/window.mjs" --join "${args[@]}" -- "$IN/repair.ndjson"
node "$l/window.mjs" --read "${args[@]}" < "$HOLD/choice" > "$HOLD/account.json"
```

Check the exit status of each command. A successful join reopens all requested inventories. Only the separate read accepts a name, on standard input. Output is buffered until the complete sequence for that name verifies. A missing late block cannot release an earlier view as the current one. A name has to exist at all selected points. Plans cover all names in the relevant receipts. Storage keys and request times can still reveal activity.

## Evidence rules

1. Match a candidate proof against the checked headers by the digest of a supplied account node. Resolve no match or ambiguous roots by refusing the input. An identical global state can serve more than one height.
2. Verify all the incoming account paths and storage paths under the chosen headers before admitting the batch. Duplicates must verify too. The block's own proved account, exact address, code hash and storage root must match before any storage path can be reused. Each combined proof goes through the standard verifier again. Never move an account proof to a different root.
3. Determine all required keys using the existing receipt inventory and subsequent reward queries. A proof of an unchanged value at a different storage root is insufficient. Install only verified groups. Reconcile against all registered names, credit, stake, earnings, pending rewards, pool backing and the trial wallet. Use the existing private read to recover history and continuity.
4. Use up to 16 ordered points, three retained history folders and 32 proof files. Each line is an ordinary `eth_getProof` result or a successful JSON-RPC response with 1–16 storage paths. Up to 512 records, 192 KiB per record and 16 MiB in aggregate, with additional bounds on expanded records and saved fragments. Empty storage arrays and experimental retained-zero tags are refused. The two original local histories used a special zero representation. Their [separate receipt reconstruction results](FRAGMENTS.md) do not establish this multi-height storage trial.

## Repeat with the producer out of reach

The [test launcher](window-limit.mjs) gives the read and plan processes a list of 30 runtime modules plus the new receiver directory. It checks that Node denies access to the generator and grants neither file writes nor child processes. Node's permission mode also refuses the file sync required by the installer on the tested release. We left the installer’s sync calls intact. The ordinary test therefore uses a normal trusted writer.

For a stronger check that includes the writer, the optional mode uses an unprivileged Linux process, Bubblewrap 0.6.1 and the Debian/Ubuntu x86-64 library layout. It creates a fresh filesystem view for each receipt, install, plan and selection worker. It mounts only the runtime, its libraries, the 30 modules, a private process and device view, and the receiving folder. The worker gets no checkout tree, generator, original records, reference results or host network. Only installers can change files in the receiving folder. Probes check that the source module is absent, code is read-only, the receiver can actually sync, the read mount refuses creation and the only interface is loopback. The flag fails if these checks cannot run. Keep your host security settings.

```bash
node "$l/window-check.mjs" --isolated > "$work/isolated-two.json"
cmp "$work/isolated-two.json" "$l/results/isolated-two.json"
node "$l/window-check.mjs" --isolated --extended "$work/later" > "$work/isolated-four.json"
cmp "$work/isolated-four.json" "$l/results/isolated-four.json"
```

## Measured 20 December 2026 UTC

| History | Receipt and storage views compared | Selections refused with empty output | Forced stops | Files rebuilt exactly |
| --- | ---: | ---: | ---: | ---: |
| [11–12](results/window-two.json) · [isolated](results/isolated-two.json) | 16 | 12 | 2 | 2 |
| [11–14](results/window-four.json) · [isolated](results/isolated-four.json) | 32 | 12 | 2 | 2 |

Each row counts two orders, two names and a second read after deleting and rebuilding one installed proof. The same counts held in isolation. There are only eight distinct name/height combinations in the longer record. The state and receipt suites passed **179 tests**, ten of them covering this reader, with no skips. With `strace -f -qq -e trace=socket,connect -o "$work/trace"` before each Node command, the standard runs recorded zero such calls. Each isolated run recorded 42 local Unix sockets and 42 routing sockets for setup. There were zero IPv4 or IPv6 socket creations and zero connect calls. Keep traces private.

These are controlled process interruptions on one machine. The parent generated the evidence and retained the reference for comparison. Only the receiver ran with the restricted view. This adds no privileged role, key, service or deployment. It cannot restore signing power, private messages, unavailable data or trust in the starting block. Hardware power loss, independent archive custody before the outage, authenticated public finality and release approval are still open. The receipt and state checks by themselves establish neither transaction authorship nor full execution.

Please [report the smallest result you independently observed](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73). Include revision, runtime and OS versions, counts, mismatches and skipped steps. Keep identities, raw records, programs’ private locations, request lists and account statements out of the thread.
