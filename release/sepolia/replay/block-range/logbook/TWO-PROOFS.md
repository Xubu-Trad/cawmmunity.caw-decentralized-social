# Recover the same writer at two storage heights

[Repair from two incomplete local disks](ROW-REPAIR.md) · Retain the private row order before a loss. Reassemble the original bytes offline and require the same receipt, then repeat the original reader checks.

If you already retained six ordinary files, you can now open them directly on a replacement machine. You do not need the old intake directory, the builder's database, a prepared balance table or a live archive. Both proofs are mandatory. The optional signed blocks let you distinguish the gas payer from the name holder.

[Run the public example](#repeat-the-public-control) · [Check a separate source](#a-new-separately-held-trial) · [Read the result](READING.md) · [Offer an outside source or witness](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103)

Keep the two volunteers' existing practice copies unchanged. A newly computed seal on old data cannot prove what someone held before a cutoff. **A new trial needs a fresh round and independently held inputs before disconnection.** No public service should be stopped.

## Repeat the public control

Use the [local tool requirements](range.md) from this directory. The checkout includes the small invented history. The commands assume Linux with working unprivileged namespaces, Node 24.20, Python 3, bubblewrap, iproute2 and the locked Go toolchain and module cache. No network, keys, signing or mainnet data. Only the test listeners have loopback.

~~~bash
set -euo pipefail
umask 077
export GOWORK=off GOTOOLCHAIN=local GOPROXY=off CGO_ENABLED=0
unshare -rn node --test two-proof.test.mjs
tools=$(mktemp -d)
(
  cd ../../geth
  unshare -rn go build -mod=readonly -trimpath -o "$tools/outside" ./outside
)
isolated() {
  unshare -rn bash -ec 'ip link set lo up; exec node two-drill.mjs "$@"' two "$@"
}
isolated example "$tools/outside" | cmp - two-example.json
~~~

The control uses one computer. It interrupts both readers, restarts at other loopback ports, verifies both storage points at 11 and 12, stops the listeners, compares sealed full and selective answers, and compares both offline pages. If an input is missing, the failing reader must produce no new page. The public sample has no signed transaction bodies. It cannot establish a network payer.

## A new separately held trial

Agree on the exact revision, roles, independently chosen program identities, local chain origin, covered heights, evidence policy, clock uncertainty and what counts as an interruption before starting. Nobody should be asked to accept an archive's helper, conclusion or reference. Report a common machine, provider, backup, builder or source even if the answers match.

1. An observer uses [the trial reference procedure](custody-reference.md) on their own headers and terminal program proofs. Choose **trial** for 170, not range. Retain the parent separately. Check the fingerprint using a [second implementation](../../geth/outside/README.md) and authenticate the round, parent and fingerprint to A and B independently of archive delivery. A reference copied from this repository is practice.
2. Each holder independently [retains ordinary responses](custody-source.md) with **trial-paths**. One can collect block receipts and the other individual receipts. Preserve the exact six files under **ARCHIVE**, including both slots-97.ndjson and slots-170.ndjson. Do not convert stored zero entries, reconstruct headers or fall back to the terminal-only reader. All requests cover the whole trial. No name is supplied to a provider, although the provider sees the trial and the request pattern.
3. For a payer check, also [retain the signed blocks and build your own inspector](ASSOCIATED.md) **before** cutoff. Agree on this in advance. Never suggest a gas payer from a receipt label. Use **two-linked-reopened** throughout if both have the extra records. Otherwise all parties choose **two-reopened**, which leaves network attribution unavailable.
4. Use the following holder setup. Set **REV** to the reviewed 40-character commit, **SIDE** to a or b, and **STATION**, **SEALS** and **PAGE** to separate empty private directories. Use canonical absolute paths on durable storage, 0700 directories, 0600 files. Keep **PARENT**, **ROUND** and **REF** as separate files of 64 lowercase hex digits each, without a prefix. **ROLES** holds the agreed ordered JSON pairs. Restore these variables from your own retained notes after reboot. Do not compute fresh reference values at recovery time.

~~~bash
set -euo pipefail
umask 077
N=170
MODE=two-reopened
prefix=two-
side=()
# If all parties selected signed blocks, use these three settings instead.
# MODE=two-linked-reopened
# prefix=two-linked-
# side=("$BODIES" "$tools/inspect" "$PIN_DIR/inspector.pin")
base=("$N" "$PARENT" "$ROLES" "$ROUND" "$REF" "$ARCHIVE")
RECEIPT="$SEALS/receipt"
holder() {
  local step=$1
  shift
  unshare -rn node range-session.mjs holder "$step" "$MODE" "$REV" "$SIDE" "$STATION" \
    "${base[@]}" "$RECEIPT" "${side[@]}" "$@"
}
# Once only, before the trial outage
python3 -I -B range-room.py "${prefix}seal" "${base[@]}" - "$SEALS" "${side[@]}"
sha256sum "$RECEIPT"
holder arrive
~~~

Keep the receipt digest **apart** from the files. Compare it against that separate record on reopening. Changing even the order of valid storage responses invalidates the earlier seal. The holder commitment binds the local seal, a private mask and a boot record.

5. Follow [the ordered exchange](range-pair.md#private-procedure-for-a-separate-source) from the restart step using the holder function above. Keep the chosen **MODE** for all six witness steps. Record arrivals and the restart results before the witness records the agreed cutoff. The human witness must independently verify that no builder, archive, fallback or peer answers are available to either holder. A file digest cannot prove this.
6. After disconnection the witness issues a fresh challenge. Both holders restore the **whole book** locally, then supply the same chosen spelling only by private standard input in a separate process. Freeze both sealed responses before either opening. Compare both books, selected histories, transfers and funds. A stopped or disputed round stays incomplete. Retain the first failure. Never mix rounds or use a preselected provider lookup.

After recovery each holder may read the [offline Journal](READING.md) on their own machine. The spelling, role addresses, full balances, pins, raw records, signed bytes, logs and page remain private.

~~~bash
python3 -I -B range-room.py "${prefix}page" "${base[@]}" "$RECEIPT" "$PAGE" "${side[@]}" < "$LOCAL_REQUEST"
~~~

Report only the revision, covered heights, acquisition method, dates, parties and dependencies, whether the old services were unavailable, which checks ran, and the first disagreement or missing data. Say **NOT RUN** for a missing precondition. A local match alone provides no evidence of independent custody, public finality, correct contract execution, restored keys or community acceptance.

## Original history controls

For the two retained private trials, **STREAMS** contains original first and second directories with blocks, receipts and proofs in NDJSON. **FRAMES** contains the four original state frames, such as first-97.json. Use **FIRST** and **SECOND** for the corresponding unmodified RLP streams. Use the complete [local tools build](ASSOCIATED.md), including ordinary, outside, serve, decode and inspect, and the isolated function above. If you lack these data, mark this step **NOT RUN**.

~~~bash
isolated original "$tools/outside" "$STREAMS" "$FRAMES" "$tools/ordinary" "$tools" \
  "$FIRST" "$SECOND" | cmp - two-original.local.json
~~~

### What ran on 26 December 2026 UTC

One operator, two local stations, two original histories. Each history had 170 blocks, two names, three posts, 29 signed transactions and 29 receipts, including two failed transactions. The reconstructed account states agreed at 166 points. Storage proofs were checked **only at 97 and 170**. Both readers recovered the same selected name, its original writer, changed holder and five financial components. Each run had one action paid by a different wallet and two credits to a recipient other than the original writer.

The local source stopped mid-capture. Both stations reused verified groups and resumed against replacement listeners. After shutdown both private answers matched. The exercise required refusals for an early opening, swapped answers, four wrong inputs, a missing block or receipt, a missing storage response at each height, a mismatched signed stream and an incorrect local helper digest. Both restored pages matched after the original files returned. No new signature, wallet or public transaction.

**Refusals matter.** The original tries contain explicit zero entries and failed the strict trial profile. The separate legacy-linked-practice control preserves these bytes and cannot enter reopened mode. An early test of the isolated control stopped because the read-only module list lacked two reader dependencies. Adding only those sources restored the exercise. The final combined account and logbook run passed 264 of 264 tests. The offline pages and both aggregate reports are reproducible locally with the stated inputs. No private pages are published.

[Small run](two-example.json) · [Original controls](two-original.local.json) · [Proof comparison](two-proof.mjs) · [Loss and interruption tests](two-drill.mjs)
