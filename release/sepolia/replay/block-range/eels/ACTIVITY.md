# Would a second reader show the same posts and earnings?

A username has changed hands. Someone likes an old post. Who wrote it, which account now earns from it, and whose unread list should change?

The [Python reader](activity_reader.py) can rebuild that view with the website, original index and [JavaScript reader](../logbook/activity.mjs) unavailable. Give it the ending height, ending block hash, ordered program binding and local files containing ordinary block, receipt and program account responses. It needs no application export, sender labels, transaction bodies, web login or connection to the builder. The search and name selection are local.

**Scope.** These are experimental local Cancun histories. Independently establish the trial, height, ending hash and program binding first. An archive cannot establish trust in its own answers. This exercise does not prove real-world custody, public finality, a sender's identity or control over a key. Website accounts and private conversations are outside the read.

## Try the public example

Use [the pinned Ethereum execution specifications setup](../../diverse/eels/README.md), with the same absolute `CAW_EELS_PYTHON` and `CAW_EELS_SOURCE` paths as [the receipt repair](GAPS.md). Use a trusted Linux directory and a fresh checkout. The example names, records and anchors are invented test inputs. These commands need no running node and make no requests.

```bash
set -euo pipefail
umask 077
d=release/sepolia/replay/block-range
e="$d/eels"
l="$d/logbook"
work=$(mktemp -d)
boot='import sys,runpy;sys.path.insert(0,sys.argv.pop(1));sys.argv=sys.argv[1:];runpy.run_path(sys.argv[0],run_name="__main__")'
python_reader() {
  "$CAW_EELS_PYTHON" -I -B -c "$boot" "$CAW_EELS_SOURCE" "$@"
}
python_reader "$e/test_activity_reader.py"
for name in blocks receipts proofs; do
  install -m 600 "$l/example/$name.ndjson" "$work/$name"
done
tip=0xf008ff1933a050c9560a9cf9e34dcb3cc1fe4d847fbcc38ee426a472d0959a9b
binding=c8e87a9c601b9a3aab6e56a7a85ee2e0985c56a3b4f61b0a9210b86898ff3aee
read_view() {
  python_reader "$e/activity_reader.py" "$1" "$2" 12 "$tip" "$binding" \
    "$work/receipts" "$work/blocks" "$work/proofs"
}
read_view summary 12
printf '%s\n' mist | read_view activity 11 > "$work/old.json"
printf '%s\n' mist | read_view activity 12 > "$work/current.json"
printf '%s\n' '灯' | read_view find 12 > "$work/found.json"
printf '%s\n' mist | read_view inbox 12 > "$work/alerts.json"
```

Compare the [public summary](../logbook/results/activity-example.json). The holder changes at 12. The writer, the earlier like and its recipient stay in history. The new holder has zero unread interactions from before the handoff. The two test names have two publications, one like and one failed transaction. This reader emits numeric amounts as decimal strings in base units. Credit already includes pending rewards.

### Input and query rules

Use one JSON response per line. The reader accepts ordinary block objects, single receipts, receipt arrays and account proofs with no storage keys. Wrapped successes require a JSON-RPC version, an ID and a result. Mix sources and line order freely. Missing data, failed RPC envelopes, conflicting copies or bad commitments stop the read. Identical copies cannot duplicate an event. Use private regular files owned by the running user, with no additional links and no group or other permissions. Put them under a trusted parent. At most 64 files, 8 MiB per file, 32 MiB combined, 16,384 lines, 4,096 blocks, 4,096 receipts and 128 receipts per block. These limits can reject larger genuine inputs.

The Python command is `activity_reader.py MODE HEIGHT END TIP BINDING FILE ...`. It checks the entire interval even when the desired height is earlier. It refuses to print personal query results to an interactive terminal. Feed one short local selection on standard input via a private file. Redirect the output to a new private file. Check for success before opening it. A failed selection returns 2 with no output record. Treat all returned text as untrusted data.

| Mode | Local input | Result |
| --- | --- | --- |
| `summary` | None | Counts and verification limits |
| `activity` | One lowercase trial name | Holder, epoch, balances, earnings, incoming and outgoing actions, followers, following and related posts |
| `find` | A word, @handle or #tag | Newest first, original text and writer preserved |
| `save` | One post ID | Portable bookmark bound to the programs and publication block |
| `open` | One bookmark | Original publication or unavailable |
| `inbox` | Name, optionally a space and the previous cursor | New public interactions for this ownership epoch or `resetRequired` |

A cursor is a local reading position. The program set, name, ownership epoch, earlier height and hash must still match. If ownership or the earlier branch changes, discard the cursor and rebuild. The complete public history remains readable. The cursor can reveal which name you looked up and cannot serve as a login, authenticated read receipt or proof of who viewed a post. It has no write privilege. Save references and cursors locally only.

## Compare the two implementations

The [comparison harness](check-activity.mjs) uses Node 24.20 and the Python environment above. It holds the expected views outside the Python worker, splits individual receipts between two inputs, withholds the transfer and tries a conflicting last response. It compares every account field, event, recipient epoch, original post, reaction count, relationship, bookmark and cursor outcome it reads. It repeats the comparison with both sources reversed and mixed with ordinary RPC responses. It emits only totals.

```bash
python_reader "$l/invented.py" "$work/later" --extended
for mode in normal isolated; do
  boundary=()
  if [[ "$mode" == isolated ]]; then boundary+=(--isolated); fi
  check() {
    local name="$1"
    shift
    node "$e/check-activity.mjs" "${boundary[@]}" "$@" > "$work/$name-$mode.json"
    cmp "$work/$name-$mode.json" "$e/results/activity-$name-$mode.json"
  }
  check short
  check extended --extended "$work/later"
  check weights --weights
  # Holders of both matching earlier trials can also run
  # check held --held "$HELD" "$STATE"
done
```

Run the normal commands even if Linux namespaces are unavailable. The optional isolated commands require the [same unprivileged Bubblewrap environment](GAPS.md#repeat-with-independent-filesystem-and-network-boundaries). The mount list includes the Python implementation, runtime, dependencies, private temporary input and the test bridge as appropriate. The original archive directory, control tables, JavaScript code and live network interfaces are absent from the isolated child. In the isolated trial the reader sees only the staged pieces of that archive. The parent driver still owns the originals.

The held comparison needs the private `HELD` and `STATE` directories described in [the receipt exercise](GAPS.md#local-trial-procedure). Those results include data checks against previously pinned execution control digests. Only the test harness consults those controls. They do not authenticate the source of the original chain.

## Different ways to account for the same fee

[Receipt validation](receipt_history.py) uses the pinned Python libraries for canonical header encoding, account paths, log blooms and ordered receipt roots. The receipt order comes from the complete position set. The verifier checks cumulative gas, rejection status, event positions and the full linked header sequence. The four program code hashes and addresses are checked against the supplied binding. The read does not consume the JavaScript projection.

[The Python account model](event_accounts.py) applies a stake reward immediately to everyone eligible using integer prefix sums, subtree remainders and a running tally of pending income. [The JavaScript distribution](../logbook/rewards.mjs) holds income at the parent node until a path is visited. A holder's other names are excluded as well. Resizing a stake resets the affected carries. A pending amount already belongs in credit. Transferring a name cannot multiply an earning or change the writer of a published message.

The [deterministic weight exercise](weight-trial.mjs) varies one-unit payments, large amounts, the set of holders and the membership order across the 32-member boundary. It compares a digest of every name's credit from rewards, total earned, pending amount and weight after every step. Stakes themselves are inputs to this arithmetic exercise. Neither simulated payments nor changes in stake here establish release economics.

## Findings on 20 December 2026 UTC

Both implementations returned the same public activity and account details. Each isolated report matched its ordinary run except for the isolation flag. Counts below describe one run per input, including repeated observations of the same names and publications over time.

| Input | Account checks | Publication checks | Earlier owner's cursor rejected | Fresh interactions | Records |
| --- | ---: | ---: | ---: | ---: | --- |
| Invented at 8, 9, 11, 12 | 8 | 8 | 1 | 1 | [Ordinary](results/activity-short-normal.json) · [Isolated](results/activity-short-isolated.json) |
| Invented at 11–14 | 8 | 10 | 1 | 1 | [Ordinary](results/activity-extended-normal.json) · [Isolated](results/activity-extended-isolated.json) |
| Two retained histories at 11 heights each | 42 | 46 | 2 | 6 | [Ordinary](results/activity-held-normal.json) · [Isolated](results/activity-held-isolated.json) |

Each retained history had three distinct posts, one like, one reCAW and one follow. Two reverted transactions were excluded. In both histories the like and reCAW earned income for a name under a different holder from the earlier writer. The reader discarded the old cursor on transfer while retaining the earlier activity. The second Python implementation does not require the JavaScript activity index, balances, ownership labels or execution reports to build its views.

The [ordinary](results/activity-weights-normal.json) and [isolated](results/activity-weights-isolated.json) arithmetic runs matched over 642 steps and 29,532 name observations. Up to 46 names were staked. The example included 44 replacements of a vacated leaf, 38 spends of rewards and 380 distributions excluding multiple names held by one payer. This specific sequence does not exhaust rounding possibilities.

All 15 [Python tests](test_activity_reader.py) passed on Python 3.12.16, including a branch that retains the same post IDs but changes the publication block. A later fork preserved the older reference. A damaged final block prevented any early output. The short exercise also ran ten command-line checks. The two [transfer repair](GAPS.md) reports remained byte-identical after sharing the isolated interpreter launcher. We ran Node 24.20.0 and Bubblewrap 0.6.1 on Ubuntu 22.04 under WSL. To observe networking prefix each check with `strace -f -qq -e trace=socket,connect -o "$work/unique.trace"` and use a separate output file per run. Across the eight comparison processes and their children there were 120 failed local Unix socket attempts to the absent name lookup service and 33 pairs of local datagram and routing sockets. There were no IPv4 or IPv6 sockets or successful connections.

**Still open.** There was one operator. The two implementations share a local profile, expected program definitions and fee assumptions. Python uses pinned Ethereum libraries and common Python input helpers. The browser, media availability, independent retention of these funded histories, public checkpoint trust, finality and release approval are separate questions. Unicode case matching and word boundaries can differ between runtimes. The example covers selected multilingual text only.

[Report a repeat or a mismatch](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73). Include the revision, input class, operating system, commands, output counts and omissions. Keep private records, handles, account locators, browsing selections and traces offline.
