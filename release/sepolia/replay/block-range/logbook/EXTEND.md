# Continue from a surviving prefix

A holder has a sealed copy through H. The first service is gone. A second service only has H+1 through N, and can prove the four programs and the whole book at N. Can the holder recover without uploading the old files or telling either service which account matters?

[Recorder](extend-range.mjs) · [Two receipt methods](extend-intake.test.mjs) · [Manual drill](extend-drill.mjs) · [Files only, no RPC](SPLICE.md)

## What must already exist

1. Use a separately administered local test chain within [these bounds](range.md). Keep the old five ordinary files and their exact range-reader seal. They must have been checked and retained **before** losing the first source. The test cannot date them.
2. Hold the original parent and four ordered program identities outside both archives. For **each** height obtain a distinct private round and authenticated reference through a different route. The observer can use the JS and Go reference procedures in [range.md](range.md) against their own header record. They need the chain back to the same parent. A digest in the replacement archive is insufficient. Document any shared upstream.
3. Use a fresh private work directory name, canonical absolute paths and a trusted local reader. The old five files stay read-only. All choices of name and all comparisons between holders come later. Keep the two independent copies private even after success.

## Recovery

Use Linux, Node 24.20 or a reviewed compatible version, private directories and a personally controlled read-only archive on loopback. Choose **block** for receipt groups or **single** for transaction receipt lookup. The second mode uses lookup hints only from that same archive's header for that height. Both modes validate the ordered receipt trie. The older records can have either origin. This receipt path cannot authenticate a transaction sender or prove which body caused an event.

~~~bash
set -euo pipefail
umask 077
cd release/sepolia/replay/block-range/logbook
inputs=("$H" "$PARENT" "$ROLES" "$ROUND_H" "$REF_H" "$FIVE_H" "$SEAL_H"
        "$N" "$ROUND_N" "$REF_N" "$WORK")
node extend-range.mjs start block "${inputs[@]}" "$PORT"
# Only for an incomplete run, with the same review and a checked local service
# node extend-range.mjs resume single "${inputs[@]}" "$OTHER_PORT"

# Stop the source. Reopen both archives without network or either service.
unshare -rn node extend-range.mjs compare offline "${inputs[@]}"
later=("$N" "$PARENT" "$ROLES" "$ROUND_N" "$REF_N" "$WORK/ordinary" "$SEAL_N")
unshare -rn node range-reader.mjs seal "${later[@]}"
python3 -I -B range-room.py all "${later[@]}" "$EMPTY_ALL"
python3 -I -B range-room.py one "${later[@]}" "$EMPTY_ONE" < "$PRIVATE_SELECTION"
~~~

Use the isolated room prerequisites in the [operator instructions](range.md). SEAL_N is a fresh private output kept apart from both archives. Store the spelling only on the local side, supply it over private standard input and never put it in a command line. A resumed run never changes the target to follow the newest height. For a matched final result, compare against an independently retained pre-outage seal at N where one exists. Creating a fresh seal during recovery does **not** prove possession at an earlier time.

Before the first RPC, the reader reconstructs H and checks its retained seal. Only the chain ID and N header are needed to check the new outside commitment. The recorder serves all earlier header and receipt requests locally. It checks the parent across the join, the tip, program paths, all receipts and every required terminal slot group. It then compares all pre-existing activities and transfers before installing the new directory. Compare mode checks the complete inputs again and refuses a non-isolated network. The service still sees the new range, public identifiers, and the storage keys for the whole book. It may infer information from them. No target selector, old response file or private round is a request parameter.

If a referenced record is absent, the chain diverges, the stored prefix changes, a program differs or a terminal proof cannot be verified, record **INCOMPLETE** and the first failing step. Preserve the bad input privately. Never substitute a new reference just to make the next pass work. If the endpoint disappears, retain the verified work directory and the outside evidence. An interruption before the last rename must leave no completed five-file directory.

## Reproduce

Run in this directory with a trusted local runtime and no credentials. The first two commands require only Node and Linux namespace support. The integration test starts separate loopback servers inside the disconnected namespace. The optional drill also uses the two locally built helpers and isolated Python room from [range.md](range.md).

~~~bash
unshare -rn node --test extend-range.test.mjs
unshare -rn bash -ec 'ip link set lo up; exec node --test extend-intake.test.mjs'
# Optional separate process, termination and offline room checks
unshare -rn bash -ec 'ip link set lo up; exec node extend-drill.mjs example "$@"' drill "$tools/ordinary" "$tools/outside"
# Optional derived practice only, never original-trial custody
# unshare -rn bash -ec 'ip link set lo up; exec node extend-drill.mjs derived "$@"' drill "$tools/ordinary" "$tools/outside" "$DERIVED"
~~~

## Evidence and limits

The in-memory exercise of the fixture, recorder, retained cache, verifier and two receipt adapters passed with substituted filesystem and transport calls. The underlying example has 11 held blocks and 16 receipts. The new service has one more block with a funded name transfer and one receipt. Five complete storage groups survived interruption at the sixth. The fresh service supplied the sixth with zero repeated receipt requests. Each final read matched the uninterrupted book and both one-name reads. Both styles stopped for a wrong early seal or reference, an overlapping output path, an incorrect later commitment, a dropped group, and 17 separately truncated inputs. Repair restored the comparison.

This result does not exercise real filesystem durability, OS isolation, HTTP or a process kill. The new Linux commands above remain **NOT RUN** until a separate result records them. The built-in example supplies both references from one test fixture. No second operator, authenticated source, observed outage, timestamp, execution replay or public finality follows. This is an optional new exercise. It changes nothing in the two holders’ existing [practice check-in](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73). [An outside source and witness are still needed](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103).
