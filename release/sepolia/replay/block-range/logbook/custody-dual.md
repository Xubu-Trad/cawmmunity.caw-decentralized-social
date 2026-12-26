# One archive of receipts, one archive of full blocks

[Volunteer coordination](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) · [Previous method with storage at two heights](custody-intake.md) · [Obtain the reference separately](custody-reference.md)

**Choose the method before collection.** The original two-height rehearsal remains available. This second route is useful when neither operator can get historical storage slots. Each operator can restore alone, then check the other operator's answer. A has no input transaction bodies. B has no supplied receipts or account ledger. Both verify four program accounts under the same last block. Only B executes the transactions and checks the resulting program storage commitments.

Neither route proves anyone controlled a computer, held an archive before an outage or witnessed a shutdown. No baseline in this repository can establish those facts. Both original histories remain **NOT RUN** for independent custody.

## What each person needs

| Role | Inputs held before the outage | Local work |
| --- | --- | --- |
| A, receipt records | Headers with transaction hashes, receipt lists by block, four terminal program account paths | [JavaScript](custody-receipts.mjs) checks the header chain, receipt trie, logs, debits and earnings. It identifies accounts by token ID. The local spelling supplied to the name selector has to reproduce the ID. |
| B, transaction records | Full mined block responses including the original transaction fields and four terminal program paths | [Python with EELS](../eels/custody_execute.py) obtains the names and four roles from the transaction bodies, executes the mined calls and checks their roots, events, program code and terminal state. It derives its own receipts. |
| Outside reference | Agreed local test network, independently checked program identities in deployment order, headers and four terminal paths, fresh round | [Compute a reference](custody-reference.md) from your own source and confirm the same round and fingerprint independently with each holder before either collects. |
| Outage witness | Separately verified revision, round, reference, both pre-outage seals, private arrival cards and conservative timing errors | Verify both machines and backups before the stop. Observe the builder and all fallbacks go offline, then issue a fresh challenge. Compare the redacted reports. No name, post, balances or raw history are required. |

The reference and outage duties can be combined if independent of the other parties. The source operator must be independent of the builder. Two processes run by one person are practice only. Each holder must have their own persistent storage, provenance and acquisition path, plus an independently authenticated way to receive the reference and challenge. List shared infrastructure. Stop if the only source, pins, record supplier or witness would be the builder. Do not start a new chain, use a wallet, broadcast an envelope, expose an RPC port or paste secrets.

This is a bounded **local** profile. The fixtures reuse a network number also used by Sepolia. They have a fixed different genesis and Cancun clock, 170 blocks with four setup deployments followed by the two-name workload, 29 transactions, two reverts and three posts. They exercise a transfer at 19 to 20. Any unrecognized schedule or program is outside the test. No actual Sepolia username exists here. There is no recovery of signing authority, private messages or a complete native world state.

## Prepare privately on Linux

Use a trusted checkout at one agreed commit and Node 24.20.0. For holder B separately prepare the [locked Ethereum Python execution specification](../../diverse/eels/README.md), Python 3.12, and the absolute environment settings described in the [reader setup](../eels/README.md#repeat-using-the-retained-histories). The private launcher uses Linux x86-64, user namespaces and Bubblewrap at `/usr/bin/bwrap`. The operator must trust the interpreter, installed libraries and the checkout. Never install or run code supplied with the data.

Keep each archive and its notes on private storage under your own control. Use absolute, canonical directory paths, permissions 0700 and files 0600. Have no other writers or shared process account. Keep the digests independently of the held files. Arguments, process logs and output files can expose private data on a shared computer. Disable tracing and shell history. Use separate offline notes or a previously authenticated channel. Do not publish pins, addresses, usernames, challenges, receipts or operator logs.

Run from the repository root. Use your own trusted values for uppercase inputs. A chooses `SIDE=receipts`. B chooses `SIDE=body`. For a new ordinary trial both use `POLICY=canonical`. No automatic fallback accepts local zero-valued trie entries. Only private tests of the original retained histories may explicitly choose `retained-zero` and **practice**. A successful receipts-only read cannot determine which storage representation B saw.

~~~bash
set -euo pipefail
set -C
umask 077
d=release/sepolia/replay/block-range
l=$d/logbook
e=$d/eels
test "$(git rev-parse HEAD)" = "$REV"
case "$SIDE" in receipts|body) ;; *) exit 2 ;; esac
: "${NOTES:?}" "${STORE:?}" "${ROUND:?}" "${FP:?}" "${POLICY:?}"
ROOT="$STORE/history"
read_local() {
  local op=$1
  shift
  node "$e/custody-readers.mjs" "$SIDE" "$op" "$ROOT" "$POLICY" "$ROUND" "$FP" "$@"
}
~~~

A and B each point at their own frozen read-only loopback interface. Required calls are `eth_chainId`, `eth_getBlockByNumber` with hashes, and `eth_getProof` with an **empty** slot list at 170. A additionally needs `eth_getBlockReceipts`. B additionally needs `eth_getBlockByNumber` with full transactions. Never enter a selected username here. The [collector](custody-collect.mjs) checks the independent reference before collecting, can resume after interruption and checks the terminal reference again. Success means acquisition only.

~~~bash
node "$l/custody-collect.mjs" start "$SIDE" "$ROUND" "$FP" "$ROLES_JSON" "$ROOT" "$PORT" > "$NOTES/intake"
# Only following an interruption, with the same private inputs and destination
# node "$l/custody-collect.mjs" resume "$SIDE" "$ROUND" "$FP" "$ROLES_JSON" "$ROOT" "$PORT" > "$NOTES/resume"
read_local seal > "$NOTES/first"
~~~

Save your own `seal` from that last private result in independent notes. Exchange seals only after each is fixed, separately with the witness. Everyone keeps A's value as `SA` and B's as `SB`. They must be different. For an additional [independent clock and commitment check](custody-window.md), record the first reading before restarting. **Restart the actual computer** while the sources are still available. Retain the original digests, revision, commands and paths outside the archive. After restart, set the variables and function again and run this to check the prior bytes and supply the witness with your private arrival card. Both cards must agree on `context`, called `CTX` below.

~~~bash
read_local reopen "$REV" "$SA" "$SB" > "$NOTES/arrival"
~~~

## Witness in a separate environment

Use the same checkout. Set `RUN=practice` unless actually observing a fresh independently sourced canonical trial with consent. `RUN=observed` records a claim for outside review only. Use a separate new persistent `WITNESS` directory and separate private notes. Set `ERR` in milliseconds from your own time uncertainty. Keep each returned `nextPin` before proceeding. Set `PIN` to that value **after each command**. Never source someone else's notes as shell code.

~~~bash
observe() {
  local stage=$1
  shift
  node "$l/custody-witness.mjs" "$stage" "$WITNESS" "$PIN" "$ERR" "$@"
}
PIN=-
observe lock "$RUN" "$REV" "split-$POLICY" "$ROUND" "$FP" "$SA" "$SB" "$CTX" "$CARD_A" "$CARD_B" > "$NOTES/locked"
~~~

Confirm both successful restarts and both sources still reachable. Use `PRIOR=prior-reopens-observed` and `STOP=builder-and-fallbacks-offline` only for observed mode. Set both to `practice` in practice. Each line below is a **separate step**. On a clock overlap the command emits nothing on stdout. With 1,000 ms uncertainty for each observation, the elapsed time must be at least 2,001 ms. Preserve the true error bound. A later command cannot retrospectively prove the order of earlier events. If the outage happened before arming, start a new round.

~~~bash
# After locking and independently confirming both reopens
observe arm "$PRIOR" > "$NOTES/armed"
# Only after observing the sources, builder and fallback access stop
observe stopped "$STOP" > "$NOTES/offline"
# Only after keeping the offline record pin
observe issue > "$NOTES/challenge"
~~~

Privately convey the fresh `challenge` as `Q` to both holders. Never rely on a digest from inside a replacement record.

## Restore alone, then compare

Each holder stays disconnected. The launcher starts another isolated, read-only process with only the selected data files and trusted runtime. Reopen the book **before** receiving a peer answer. Pick a name only on the offline reader through a private input file. The two modes intentionally have different name visibility. A cannot recover a missing spelling from receipts alone.

~~~bash
case "$SIDE" in
  receipts) MINE=$SA; OTHER=$SB ;;
  body) MINE=$SB; OTHER=$SA ;;
esac
read_local book "$MINE" > "$NOTES/recovered"
read_local name "$MINE" < "$PRIVATE_SELECTION" > "$NOTES/selected"
read_local answer "$MINE" "$OTHER" "$Q" > "$NOTES/reply"
# After independently receiving the opposite reader's answer as PEER
read_local report "$REV" "$SA" "$SB" "$Q" "$PEER" > "$NOTES/outcome"
~~~

The two implementations independently compare 166 height digests. These bind the original post bodies and writers, owner, epoch, credit, stake, direct balances, accrued and pending amounts, transfers, receipt count, reverts, gas and pool totals. Each verifies that positive funded components persist across the change of owner. The challenge includes both prior archive commitments. A digest is a comparison tool. It is neither a signature nor proof that a person possessed an archive.

The witness retains the issue pin, receives the reports privately as `OUT_A` and `OUT_B`, then runs two separate commands. The last one takes the separately saved `finalPin` from review. The audit never promotes a human or financial claim.

~~~bash
observe review "$OUT_A" "$OUT_B" > "$NOTES/review"
node "$l/custody-witness.mjs" audit "$WITNESS" "$FINAL" > "$NOTES/audit"
~~~

Record any failure first. Return only the agreed revision and profile, public roles and independence limitations, counts, relative timing and error bounds, real restart and outage observations, comparison result and missing capabilities. [Post the redacted result here](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). Do not send raw output.

## Reproduce the limits

Run these public controls independently. The Python command uses the same isolated launcher setup as [the other EELS tests](../eels/README.md#repeat-using-the-retained-histories).

~~~bash
unshare -rn -- node --test "$l/custody-dual.test.mjs" "$l/custody-witness.test.mjs"
boot='import sys,runpy;sys.path.insert(0,sys.argv.pop(1));sys.argv.pop(0);runpy.run_path(sys.argv[0],run_name="__main__")'
unshare -rn -- "$CAW_EELS_PYTHON" -I -B -c "$boot" "$CAW_EELS_SOURCE" "$e/test_custody.py"
~~~

[The process test](../eels/custody-acquire-check.mjs) needs the two original test histories. The repository contains neither archive. [The input adapter](../eels/custody-source.mjs) uses ethers 6.16.0 solely to shape previously mined data into ordinary RPC replies. Only run it against known local test fixtures in a private temporary directory. It expects the retained receipt folder with first and second subdirectories and the matching two raw test packets. This adapted source and its computed pin always belong to the same operator. Never use it for the independent run.

~~~bash
scratch=$(mktemp -d)
unshare -rn -- node "$e/custody-source.mjs" "$CAPTURE" "$FIRST" "$SECOND" "$scratch"
for k in first second; do
  unshare -rn -- bash -ec 'ip link set lo up; exec node "$@"' '' "$e/custody-acquire-check.mjs" "$scratch" "$k" "$REV"
done
~~~

The [local results](custody-dual.local.json) report two separate histories. The execution and receipt readers each reconstructed both names, 12 changes per name, the three posts and the transfer. Both restarted acquisition after a block 20 refusal. Each witness exercise used ten separate processes and verified that the sources remained reachable after arming and refused connections before issuing a new challenge. A process restart does not show persistence across an actual device restart. All roles ran under one operator. Both historical sets required the explicit retained-zero profile. The canonical setting rejected them. The ordinary two-operator rehearsal remains open.
