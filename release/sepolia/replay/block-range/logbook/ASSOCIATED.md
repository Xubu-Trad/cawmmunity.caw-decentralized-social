# Who paid for the transaction that carried this action?

[Recover from the original six files](TWO-PROOFS.md) if both heights were retained. A terminal-only seal cannot replace either storage proof.

The event answers who controlled the name, who wrote the post and who received the direct credit. The network payer can be someone else. A receipt's provider-supplied sender or transaction hash cannot establish that fourth identity.

The new **linked** path takes the [five ordinary response files](range.md) plus a separately retained stream of complete, signed blocks. Both archives must cover the same height range. The header and program reference must come through the separate observation process. This path has its own receipt and comparison mode. An old five-file receipt, a hash list, a wallet label or a helper supplied by an archive will not do.

[Read a recovered Journal offline](READING.md) after checking the whole account set. A missing image leaves the text visible. Missing history stops the read.

## What I observed on 26 December

Two marked local reconstructions, each with a different 170-block history. One operator performed every role. For each history I stopped each holder's full-block source after the first eight heights, restarted the read on another process and recovered both complete copies. The source processes and proof helpers were gone before the local name lookup. Both private commitments matched in each run.

| Evidence per history | Result |
| --- | ---: |
| Signed transactions linked to receipts | 29 of 29 |
| Distinct native payers | 5 |
| Social actions where the network payer differed from the actor's holder | 1 |
| Failed transactions with a positive network charge | 2 of 2 |
| Reused blocks per interrupted source | 8 |
| Independent operators beyond the builder | 0 |

[Aggregate output](associated.local.json) · [Reader](associated-reader.mjs) · [Go decoder](envelopes.go) · [Replacement exercise](associated-drill.mjs)

The previous signed packets and receipt roots were retained. The [practice program](custody-derived.md) changes the header identities and storage roots. We re-encoded the existing packets with **only those marked headers** for the exercise. The old unmarked stream failed against the new headers. No new signature, wallet connection or broadcast. These data cannot establish execution validity, authorship of a human, initial trust, separate custody, real outage, restored keys or a public release.

## Repeat without a wallet

Use Linux with the [range prerequisites and isolated shell](range.md#reproduce-the-public-exercise), Node 24 and the locked Go module cache already installed. From this directory, run under the same private account that will read the archive. Use locally reviewed tools only.

~~~bash
set -euo pipefail
umask 077
export GOWORK=off GOTOOLCHAIN=local GOPROXY=off CGO_ENABLED=0
unshare -rn node --test associated-reader.test.mjs range-reader.test.mjs range-pair.test.mjs
tools=$(mktemp -d)
(
  cd ../../geth
  src=../block-range/logbook
  unshare -rn go test -mod=readonly "$src/envelopes.go" "$src/envelopes_test.go"
  unshare -rn go vet -mod=readonly "$src/envelopes.go" "$src/envelopes_test.go"
  build() { unshare -rn go build -mod=readonly -trimpath -o "$tools/$1" "$2"; }
  build inspect "$src/envelopes.go"
  build decode ../block-range/ordinary/decode.go
  build format ../block-range/fixture/convert.go
  build serve ../block-range/ordinary/testdata/serve.go
  build ordinary ../block-range/state/testdata/ordinary.go
  build outside ./outside
)
~~~

These tests use public structural stand-ins and invalid or empty packets. They never create signatures. Only operators who already hold the two compatible, private controls can run the following comparison. **DERIVED** is the directory with first and second under it. **FIRST** and **SECOND** are absolute private file paths to the matching original RLP streams. Missing inputs mean **NOT RUN**. Never post signed bytes or acquire someone else's archive just to reproduce this control.

~~~bash
unshare -rn bash -ec 'ip link set lo up; exec node "$@"' demo associated-drill.mjs \
  "$tools" "$DERIVED" "$FIRST" "$SECOND" "$tools/ordinary" "$tools/outside" | cmp - associated.local.json
~~~

## A new operator's own archive

1. Choose an agreed, disposable local Cancun trial with chain ID 11155111. The chain ID is shared with Sepolia. Keep it offline from that network. Require an independent source of the trial, four programs, parent, terminal height, round and reference. Follow [the range directions](range.md#agree-the-inputs-before-the-outage) for **N**, **PARENT**, **ROLES**, **ROUND**, **REF** and **ARCHIVE**. A match under a reference supplied by the archive proves no external trust. A missing or withheld reference stops this step.
2. While the full source still exists, keep complete transaction bodies separately. Either use a compatible, independently retained RLP stream or ask your own chosen read-only loopback service for ordinary full blocks. It receives only the chain query and numbered full-block reads. No selector. If resuming on another local source, the data must join without gaps and the last block must agree. The recorder checks continuity while saving. All claims wait for the isolated read. Work in a new private, durable directory under a trusted 0700 parent. A stale or corrupt saved group requires a new directory. Keep the refused data aside.
3. Disconnect each reader from its source. Verify the new reader, helper digest and backup receipt **before** the outage trial. Retain the receipt separately from both archives. A different person independently records the reference. No file, digest or process can establish that relationship on its own.

~~~bash
node body-capture.mjs start "$N" "$BODY_WORK" "$tools/decode" "$BODY_PORT"
# On interruption, with the original private work directory
# node body-capture.mjs resume "$N" "$BODY_WORK" "$tools/decode" "$REPLACEMENT_PORT"
BODIES="$BODY_WORK/blocks.rlp"
# PIN_DIR must be a fresh private directory on your own retained volume.
# Obtain the build digest locally, outside all archive services.
set -C
sha256sum "$tools/inspect" | cut -d' ' -f1 > "$PIN_DIR/inspector.pin"
side=("$BODIES" "$tools/inspect" "$PIN_DIR/inspector.pin")
base=("$N" "$PARENT" "$ROLES" "$ROUND" "$REF" "$ARCHIVE")
mkdir -m 700 "$PIN_DIR/before"
unshare -rn python3 -I -B range-room.py linked-seal "${base[@]}" - "$PIN_DIR/before" "${side[@]}"
RECEIPT="$PIN_DIR/before/receipt"
mkdir -m 700 "$PIN_DIR/check"
unshare -rn python3 -I -B range-room.py linked-check "${base[@]}" "$RECEIPT" "$PIN_DIR/check" "${side[@]}"
~~~

Keep the tool directory on a private persistent volume for a reboot. Protect the receipt and helper fingerprint through a separate authenticated channel. Compare to your own original record every time. Never import an executable from the source. A locally computed fingerprint only detects later substitution of that binary. It says nothing about who built it or whether their checkout was correct.

For a witnessed comparison use the [same six-stage ordering](range-pair.md#private-procedure-for-a-separate-source) with **MODE=linked-reopened** for every role, including the witness. For a same-boot drill only use **linked-practice**. After restoring the shell variables, use this holder function in place of the unlinked one. The challenge, comparison, private input and witness commands stay the same.

~~~bash
holder() {
  local step="$1"
  shift
  unshare -rn node range-session.mjs holder "$step" "$MODE" "$REV" "$SIDE" "$STATION" \
    "${base[@]}" "$RECEIPT" "${side[@]}" "$@"
}
~~~

The witness does not get a body, name, proof archive, helper, local balance sheet or private lookup. Record the revision, architecture, tool versions, whether the two operators had shared dependencies, agreed cutoff sequence, aggregate counts and first mismatch. Keep the private records separate. A disagreement stays open. No best-of-two choice or promotion to a custody pass. The original six-file and five-file practices retain their existing meanings.

## Limits and failure conditions

* Up to 4096 consecutive heights from 1, 128 transactions per block, 8 MiB of RLP, 128 KiB per packet. The [existing range limits](range.md) still apply, including the receipt and gas limits. Linked private output is bounded to one MiB. A valid larger history may be refused. Split or truncated reads never return a partial account.
* The decoder accepts protected transaction types 0, 1 and 2 for this local profile. No blobs, uncles, nonempty withdrawals, public-fork decoding, charging a real account or new signing. It checks exact canonical block bytes, chain, sender and ordered transaction root. The separate JavaScript calculation checks the raw transaction hash, ordered root, corresponding receipt type, position, header and full receipt root. A gap between observed nonces of a payer stops the comparison. Initial nonces are outside the claim.
* Gas for a receipt is the difference of consecutive cumulative gas values in its block. Unit price is the smaller of fee cap and base fee plus priority cap. A failed transaction can still consume gas. Network quantities are local wei. Offered native value is not a settled transfer. Name credit and pool allocation use different units and come from applied events. There is no lifetime-income addition to available credit.
* Transaction association does not execute the EVM or prove that the outer sender alone controlled the name. Check execution with the [separate readers](../eels). The helper and the host are trusted locally. Keep untrusted data in the read-only room. The observer, independent operators and a witnessed cutoff remain required in [#103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103).
