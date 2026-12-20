# Rebuild a funded name and public activity after the original site disappears

[Read-only command](rebuild.mjs) · [Execution](replay_slots.py) · [Second calculation](../logbook/recover.mjs) · [Storage checks](../logbook/inventory.mjs) · [Interruption test](check-restart.mjs)

Can a reader recover a username if the only surviving data are ordinary headers, mined transaction bodies and four program account proofs? In these two local trials, **yes**. The reader reconstructs the account, transfer history, posts and incoming activity. It checks who wrote each post and who received an interaction. After a transfer, the writer and the recipient of a payment can differ.

The reader gives a view of already mined **local Cancun test records**. It never grants control of an account or prepares a payment. The public Journal, an exported practice balance, private messages, outside attachments and public Sepolia fall outside this test.

## Choose the least data needed

| What survived | Where to start |
| --- | --- |
| Complete receipts without program storage | [Rebuild the social view](ACTIVITY.md). It describes event history. |
| Selected storage paths without the necessary post history | [Check the holding](../state/HOLDINGS.md). Keep the history incomplete. |
| Everything except one receipt | [Fill the receipt gap](GAPS.md) by executing only through the missing entry. |
| A missing storage path and the needed earlier bodies | [Regenerate that path](RESTORE.md). Keep it private. |
| No receipts, index, balance or storage table | Use the read below. It reconstructs receipts and storage in memory together. |

## Repeat with public inputs

Use a clean Linux checkout with LF endings, Node 24.20 and [the pinned Ethereum execution specification environment](../../diverse/eels/README.md). Use absolute paths for `CAW_EELS_PYTHON` and `CAW_EELS_SOURCE` as described in [the proof guide](RESTORE.md#repeat-the-public-checks). No wallet, browser, website, RPC address or key is needed.

```bash
set -euo pipefail
umask 077
ulimit -c 0
d=release/sepolia/replay/block-range
e="$d/eels"
l="$d/logbook"
work=$(mktemp -d)
boot='import sys,runpy;sys.path.insert(0,sys.argv.pop(1));sys.argv=sys.argv[1:];runpy.run_path(sys.argv[0],run_name="__main__")'
python_reader() {
  "$CAW_EELS_PYTHON" -I -B -c "$boot" "$CAW_EELS_SOURCE" "$@"
}
python_reader "$e/rebuild_example.py" > "$work/first.json"
CAW_INVENTED_COMPARISON="$work/first.json" node --test "$e/rebuild.test.mjs"
python_reader "$l/invented.py" "$work/later" --extended
python_reader "$e/rebuild_example.py" --extended "$work/later" > "$work/second.json"
CAW_INVENTED_LATER="$work/later" CAW_INVENTED_COMPARISON="$work/second.json" \
  node --test "$e/rebuild.test.mjs"
node --test --test-concurrency=1 "$d"/state/*.test.mjs "$l"/*.test.mjs \
  "$e/proof-repair.test.mjs" "$e/rebuild.test.mjs"
for file in "$e"/test_*.py; do python_reader "$file"; done
```

The [Python reader of the invented examples](rebuild_example.py) verifies the ordinary responses, allocates fees directly at each action and supplies one digest for each view. [The JavaScript checks](rebuild.test.mjs) independently reconstruct and compare the same fields. These examples exercise the receiving side. They contain no usable transaction bodies. No execution is claimed for them.

**The two examples intentionally differ.** A first comparison assumed they were the same through block 12. They diverge at 5 and transfer the same fictional name to different owners at 12. A matching name, number or amount cannot identify a branch. Swapping either digest or proof frame between the branches at 11 and 12 must fail. Keep each branch's chosen ending hash.

## Read a separately retained trial

1. Establish the local chain profile, complete height `N`, ending hash `TIP` and ordered program `BINDING` independently. A supplier cannot establish authenticity with a value it supplies itself. Choose the earlier or final height `P` you want to read. Keep these values across restarts.
2. Prepare a new 0700 directory `JOB` outside the checkout and runtime trees. Put only its 0700 `incoming` directory inside it. Use trusted local storage. Keep 0600 single-link regular files. Avoid credentials, symbolic links, operating system dumps, shared history or shell tracing.
3. Collect [the three ordinary input types](RESTORE.md#use-separately-held-inputs). Supply `headers.ndjson` through **N**, four account paths with empty storage proof lists at **P** in `accounts.ndjson`, and raw type-2 groups in `part-1.ndjson`, `part-2.ndjson`, etc. Supply only the nonempty blocks through **P**. Keep transaction order inside each group. No supplied receipts, storage paths, sender labels, expected totals, post list or user query belong in that folder.
4. On the supported Linux setup use the [restricted front end](offline-job.mjs). The job is mounted read-only during a combined read. Both processes have separate network namespaces with only loopback. The Python reader gets the incoming data and its own trusted runtime and files. The selected handle stays out of its inputs. The outer reader has additional JavaScript modules for receipt and funding checks but no original application, control or example. If this isolation fails, report it as unavailable.
5. Run the plan and require complete coverage. The plan can run before the four account proofs arrive. It makes no execution, history or ownership claim. Each line of missing work identifies a block and hash. Find any missing group, reject conflicting copies and repeat from a consistent directory. Keep the earlier good copy until the independent read succeeds.

```bash
pins=("$JOB" "$P" "$N" "$TIP" "$BINDING")
node "$e/offline-job.mjs" --plan "${pins[@]}" > "$work/pending.json"
node -e 'if (require(process.argv[1]).missing.length) process.exit(2)' "$work/pending.json"
node "$e/offline-job.mjs" --trial-summary "${pins[@]}" > "$work/summary.json"
```

For a single name use the command below **in place of** the summary. Put one lowercase ASCII test name of 1 to 64 letters or digits in the private file `CHOICE`, outside the job. Do not put the name on the command line. Treat the selected output as sensitive local data. Read it as JSON, never as executable code or HTML.

```bash
node "$e/offline-job.mjs" --trial-name "${pins[@]}" < "$CHOICE" > "$work/selected.json"
```

Only use an output after a zero exit and a completed check of the requested scope. Exit 2 is a refusal. An interruption, missing runtime or invalid worker envelope can produce exit 3 or a signal. Discard incomplete output. A retry starts execution from the beginning on the retained inputs. No intermediate state is trusted. An unknown name has no statement, even a zero balance. For a separately reported test without filesystem or network isolation, run the two reading modes with `rebuild.mjs` and planning with `proof-repair.mjs`. The command never falls back automatically.

## How the two calculations meet

* The Python execution engine links all headers through the chosen end to the local genesis and places each group by transaction root. It executes through P once. It checks receipt commitments, program creation, the locked templates and all four local storage roots. While executing it collects ordinary receipt rows and an account comparison. The worker emits nothing until its final checks succeed.
* The receiving side independently checks the header at P against the suffix ending at N. It verifies the prefix, including every receipt commitment, and derives the ordered program identity from four account paths. It compares height, block, transaction and failure counts, gas, totals, custody, holder transitions, epoch, earned amounts, post ID, text, original writer, sequence and publication block. The comparison digest is internal. It is not a trust anchor.
* The inventory asks for the same accounting coverage regardless of which name the reader chooses. The selector generates the necessary storage paths in memory and reopens them against both the selected height and the later end. It follows proved stake into any additional reward paths. These local trials retain certain zero leaves. Only the explicit trial format supports them. The ordinary proof verifier is unchanged.
* The reader recomputes the public activity and direct income before returning a summary or the one local view. All readings take the same input types. Network traffic, account selection and the raw testimony are separate questions. A holder can see which height and history someone requested. Running offline does not conceal information already provided to that holder.

The private pipe is limited to 8 MiB. The reader allows at most 32 storage batches and 16 MiB total proof data, with smaller per-request limits in [the selector](proof-repair.mjs). It may stop on an oversized but otherwise valid history. This is a small-trial recovery path.

## Repeat with the two earlier private captures

The [comparison program](check-rebuild.mjs) needs **previous custody** of both local trials. Prepare `HELD`, `FIRST`, `SECOND` and `STATE` as described in [the local trial procedure](GAPS.md#local-trial-procedure). Use full paths outside the checkout. Run under the private settings above. The comparison program sees the original material to arrange omissions and evaluate the returned view. The isolated recovery worker has no access to that directory. At height 97 the comparison program takes four account paths from the earlier control. It drops their storage responses. At 170 it uses the four retained ordinary account paths.

```bash
node "$e/check-rebuild.mjs" "$HELD" "$FIRST" "$SECOND" "$STATE" > "$work/ordinary.json"
node "$e/check-rebuild.mjs" --isolated "$HELD" "$FIRST" "$SECOND" "$STATE" > "$work/restricted.json"
node "$e/check-restart.mjs" "$HELD" "$FIRST" "$SECOND" "$work/restricted.json" > "$work/restart.json"
cmp "$work/ordinary.json" "$e/results/rebuilt.json"
cmp "$work/restricted.json" "$e/results/rebuilt-isolated.json"
cmp "$work/restart.json" "$e/results/restarted.json"
```

To observe network system calls on this Linux setup, prefix one comparison command at a time with `strace --seccomp-bpf -f -qq -e trace=socket,connect -o "$work/one.trace"`. Use a distinct private filename for each observation. Extra tracing can exhaust a time limit. An incomplete run establishes neither successful recovery nor rejection of the data.

## What happened on 20 December 2026 UTC

We compared the [ordinary results](results/rebuilt.json) with the [restricted results](results/rebuilt-isolated.json). Only the isolation labels differed. In each history the reader found a missing transfer group at 20, refused the other history’s group and produced no selected answer until the correct copy was present. Both histories gave the following counts **per history**.

| Chosen block | Headers checked | Transactions | Reverts | Storage paths | Selection rounds | Original posts | Holder changes |
| ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 97 | 170 | 25 | 2 | 24 | 2 | 3 | 1 |
| 170 | 170 | 29 | 2 | 17 | 1 | 3 | 1 |

The holder changed between 19 and 20. The three posts, like, reCAW and follow were present at each reading. Two interactions credited someone other than the original writer. The reader preserved authorship, found the transfer recipient and matched the earlier balances, stake, earnings and staking pool. The full local records remain private. The reports contain no addresses, names or post text.

**[Forced stops](results/restarted.json).** For each history a fresh private process ran in a temporary namespace. The test interrupted only that process after 4.5 seconds. Both jobs ended without output, every input file stayed identical, the next plan matched and the next complete read matched the earlier restricted run. Each fresh read found 27 successes and two reversions at 170. The harness cannot tell which block was executing when it stopped. It makes no claim of power loss, recovery from damaged hardware or resumption from trusted partial state. If the worker finishes before the timeout the interruption test has no result.

| Observed processes and descendants | Unix sockets | Routing sockets | Attempts to connect | Successful connections |
| --- | ---: | ---: | ---: | ---: |
| Ordinary | 48 | 0 | 48 | 0 |
| Restricted | 192 | 96 | 96 | 0 |
| Forced stops and rereads | 64 | 32 | 32 | 0 |

No IPv4 or IPv6 socket was observed. The traces cover only the system calls above.

On the Linux checkout, Node 24.20.0 passed 196 tests and Python 3.12.16 passed 50 with the pinned execution sources. The narrower public reader comparison passed seven checks for the first branch and ten for the other. The storage reader passed ten and twelve respectively. The ordinary and restricted command checks both found the missing third group and returned no storage proof for the unrelated account batch.

**Limits.** One operator held all the controls and both input sets. Running a second process on that machine cannot establish independent custody. A different operator must choose and retain the programs and history independently, disconnect the builder, repeat the read and identify missing inputs. This trial does not prove the entire world state, a current public checkpoint, a public deployment, independent finality or community agreement.

[Please report an independent result or mismatch on #73](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73). State the exact revision, tools, selected and last heights, input types, operator relationship, checks run, interruptions and first mismatch. Keep personal queries, account data, raw transactions, post contents and traces private. Separate the public example check from an execution using retained transactions.
