# Carry a Sepolia checkpoint across a restart

[Two different starting records](SEPARATE.md) · A stricter operator exercise with four local checks, a common reservation and two distinct finality updates. External run pending.

**Can two holders choose the next starting point before they open a replacement proof?** There is now a working local path for this. An earlier root, two new client records and their times constrain the choice. A replacement source must prove the same history and finalized execution from both the old and new starting points. A public provider comparison cannot start or refresh the private record.

[Previous comparison](HOLDER.md) · [Independent observers](OBSERVERS.md) · [Open operator question](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82)

## What happened on 21 December 2026 UTC

The [outside report](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7900929267) named the starting root at 11,840,320, finalized root at 11,840,384, execution hash at 12,380,003 and the fingerprint of a private file. This test uses the first three values. The original file was never supplied here. The timestamp used for the report is its GitHub posting time with an illustrative 15-second margin. Neither the sender's control of a client nor the time the sender first trusted that root was authenticated by this exercise.

| Check | Result |
| --- | --- |
| Starting material | A separately reported statement and our own earlier signed proof. Original holder file digest check **not performed** on this path. |
| Untrusted execution responses | Publicnode and Tenderly from 13:29:35 through 13:29:50. Independently checked the three occupied beacon timestamps and their roots plus the earlier block hash from each proof. |
| New bootstrap | 11,843,712 · `0x1119f513500df4704f7b2820f5ce3ad5175c000300d5bd1d390805bb81f67d34` |
| Signed finality | 11,843,776 · signature at 11,843,849 · 485 participants · no rotation here |
| Signed execution | 12,383,153 · `0x0d4c49c027182dfd1e12e7fa830e1e8ab82711c233b39f26de121a8137e3a8d0` |
| Bounded check | [At 13:32:55](renewal-check/at-observation.json), exclusive cutoff 14:02:09. [Offline reproduction](renewal-check/historical.json) makes no live claim. |
| Second acquisition | The optional fetch command reached 12,383,210 at 13:41:11 with 485 participants. Historical comparison returned the same roots and height. The five inputs checked in here are for the first run. |

The JavaScript and Go readers recompute the execution binding, signed finalized beacon roots and history values. See [EIP-4788](https://eips.ethereum.org/EIPS/eip-4788) and [EIP-2935](https://eips.ethereum.org/EIPS/eip-2935). They do not turn two HTTP responses into independently authenticated trust. [Ethereum's weak subjectivity model](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/) still requires a suitable outside reference. A controlled test with two simulated local clients exercises the private path. Independent clients holding their own trust and an independently witnessed restart are **NOT RUN**. No funded CAW account, network launch, signature request, operator privilege or approval is created here.

## Replay the public comparison offline

Work from this directory with the [same trusted local dependencies](HOLDER.md#three-files-two-readers), including Node 24 and cached Go modules. The 46 focused regression cases passed on Linux. Isolation needs permission to create an unprivileged namespace. Do not drop isolation to force a result. The five hashes below identify public test vectors only. Never borrow them for a holder run.

```bash
set -euo pipefail
umask 077
export GOWORK=off GOTOOLCHAIN=local GOPROXY=off CGO_ENABLED=0
args=(1797824934 15 \
  corroboration/other-holder.json 0141c8c42a328f76a24dc5bcbdb6f4acf4af56846467248fa06170b943795f81 \
  renewal-check/publicnode.json c91ce804c52e52efa71694154bbcec1872cbc6aa8330d9dea60920ac7e480a2b \
  renewal-check/tenderly.json 3ba90695c58751d0cb67baad467f1211d6389c51306d7bd17985d7fe73fab562 \
  renewal-check/original.json 767aac04fad5a021868fc6d0632b29b6a1fbc40e44307e30a20c999618efffa8 \
  renewal-check/advance.json b4c2ed0bda6f39ba1f1c7ff799ec68d6b5edec5fab796f4bf04dbed80d125c57)
python3 -I -B cold-room.py advance historical-control "${args[@]}" | cmp - renewal-check/historical.json
# A live claim after expiry must fail without reporting success.
# node advance-held.mjs control "${args[@]}"
unshare -rn bash -ec 'ip link set lo up; node --test --test-concurrency=1 advance-*.test.mjs cold-holder.test.mjs holder-window.test.mjs observers.test.mjs operator.test.mjs execution-paths.test.mjs'
```

The isolated command mounts only the five specified data files and the trusted dependency list. Neither the long checkpoint series, a builder home, the saved results nor any network is visible. The public path cannot issue the reservation or save a successor. Tests also cover a real earlier rotation, altered proofs, missing and excessive rotations, changed signed history, stale anchors, wrong local roots, inexact timing, noncanonical replies, sync status and unchanged restart fingerprints. Simulated observations are created in temporary test directories only.

## Before touching an archive

Use two operators who independently control their Sepolia consensus and execution nodes. Record how each bootstrapped, clock uncertainty, shared upstreams, and where each fingerprint was obtained. Authenticate the parties, selected software, outside reference, delivery order and fingerprints independently of the files. A person copying a file and inventing a new time could mimic a second observer. None of these commands can identify that person. Stop on shared custody, missing context or any disputed latest pin.

Use exact bytes. File digests are SHA-256 over the whole file, including its final newline. The internal identity of the previous statement is SHA-256 of the reader's compact JSON encoding with a newline. Use the emitted `previous` for restart, not a digest of an indented copy. Keep the last receipt separately from the archive. An old file alongside its own old receipt is not rollback protection.

**First entry.** Follow [independent observation](OBSERVERS.md). Each operator runs `node operator.mjs --local-beacon "$CL_PORT" "$OWN_FILE"` against their own synchronized loopback node. Exchange the bounded files privately and compare independently received fingerprints. Use staggered samples on the same boundary. Set `ERR` to a defensible maximum error in whole seconds (1 through 60). Leave strictly more than twice that margin between the last sample, reservation, following source collection and retention. If a window is too short, repeat with new samples. Do not shorten the error bound.

```bash
client=("$A" "$PIN_A" "$B" "$PIN_B")
node advance-first.mjs prepare "$ERR" "${client[@]}" "$HOLD"
# Retain HOLD and its PIN_HOLD before beginning the separately pinned source reads.
# Collect the exact inputs for observers.mjs, in the same order.
source=("$POLICY" "$PIN_POLICY" "$ORIGIN" "$PIN_ORIGIN" "$HEADER_POLICY" "$PIN_HEADER_POLICY"
  "$HEADER" "$PIN_HEADER" "$SHORT" "$PIN_SHORT")
unshare -rn node advance-first.mjs current "$ERR" "${client[@]}" "$HOLD" "$PIN_HOLD" "${source[@]}" "$SAVED"
```

`prepare` receives no proof or archive. The source collection must begin within 120 seconds of each local sample on the same finality boundary. Preserve the receipt fields `retained`, `previous`, `nextReference`, `received` and `error` independently. The private file holds a complete, checked signed bootstrap. A statement about a different private file (including the public control above) does not qualify.

**Restart.** Use a new directory under a trusted private parent. The reader requires the latest independently retained receipt and recomputes the signed execution with both implementations before writing. Do not use any output from a failed or interrupted check.

```bash
receipt=("$SAVED" "$RETAINED" "$PREVIOUS" "$NEXT_REFERENCE" "$RECEIVED" "$ERR")
python3 -I -B cold-room.py restart historical "${receipt[@]}"
unshare -rn node advance-restart.mjs current "${receipt[@]}" "$NEW"
```

The historical command never exports a reference. Current mode refuses to overwrite a directory. A successful restart produces `$NEW/reference.json` and `$NEW/proof.json`. Preserve their returned `reference` and `proof` hashes and the original receipt time. The clock bound is also inside the sealed file. Reopening never restarts the clock.

## Refresh without trusting a replacement

Wait for an occupied finalized boundary whose 64-slot lookback is strictly newer than the previous finalized slot. Each holder records using their own execution and consensus clients. Use an unprivileged execution JSON-RPC port, **never an authenticated Engine API port**. The recorder takes no account, storage path, username or custom provider URL. Only network, sync, finalized block and two system-contract proof requests are permitted on the execution side.

```bash
prior=("$NEW/reference.json" "$REFERENCE")
# A runs only the first command. B runs only the second on their own host.
node advance-source.mjs --local "${prior[@]}" holder-a "$LEFT" "$EL_A" "$CL_A"
node advance-source.mjs --local "${prior[@]}" holder-b "$RIGHT" "$EL_B" "$CL_B"
# Confirm both outside digests, allow the clock margin and make a new reservation.
pair=("$RECEIVED" "$ERR" "${prior[@]}" "$LEFT" "$PIN_LEFT" "$RIGHT" "$PIN_RIGHT")
unshare -rn node advance-held.mjs prepare "${pair[@]}" "$RESERVATION"
inputs=("${pair[@]}" "$RESERVATION" "$PIN_RESERVATION" "$NEW/proof.json" "$PROOF")
# After the clock margin, obtain the light-client packet from a replaceable local beacon.
node advance-fetch.mjs "$READ_PORT" current "${inputs[@]}" "$LATER"
# Comparisons consume these exact bytes. Allow for the margin again before retaining.
unshare -rn node advance-held.mjs current "${inputs[@]}" "$LATER" "$PIN_LATER" "$NEXT_SAVED"
```

The replacement can be a local read-only beacon port, the explicit `public` proof option or an independently provided file containing `start`, `frame` and `transitions`. No automatic fallback is used. The two operator observations must still be local. Compare `sha256` with the held packet digest. For an optional check without exporting anything use `python3 -I -B cold-room.py advance historical` with the same inputs through `PIN_LATER`. Preserve the new receipt, including the exact previous identity, outside the replacement source. Keep the previous good record until the new one reopens successfully.

The inputs must fit the occupied 8,191-entry history windows. The previous bootstrap is limited to 24 hours and a new reservation to one hour from the new starting slot, reduced by the clock allowance. These are project limits, not a universal weak-subjectivity period. Missing history, skipped required slots, a conflicting update or no fresh outside anchor stops renewal. Do not silently reset to a provider's latest tip. At most one committee boundary can be crossed per refresh. Supply the outgoing update and, when it predates a required bootstrap, its earlier committee bridge. A bootstrap already inside the new period cannot apply the same rotation twice.
