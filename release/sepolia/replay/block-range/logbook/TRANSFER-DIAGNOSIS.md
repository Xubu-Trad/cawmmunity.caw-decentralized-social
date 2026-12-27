# Can my copy show both sides of a funded transfer?

Run this optional check on your own machine **while the disposable source is still available**. The five ordinary files contain proof at the end. To show what travelled with a name, you may also need proof from earlier blocks. You can now work out which files to keep before making any request for those proofs. No username is needed.

The proposed [two-holder exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/8a90899caae23809bcbf53d13bddfd853a092549/release/sepolia/replay/block-range/logbook/TRANSFER-VISIT.md) is still pinned to `8a90899caae23809bcbf53d13bddfd853a092549`. Use a separate reviewed checkout for this helper. Return to the unchanged agreed checkout for collection, receipts, restarts, challenges and the private read. Never mix revisions in the witness record.

## Check locally

Use Linux and Node 24.20.0 in this directory. Use the [ordinary setup](range.md) and the [collection path variables](TRANSFER-BOUNDARIES.md#commands). Independently check the card through an existing authenticated channel. Do not get the reference from the archive you are checking. Keep the original prior receipt and its separately protected digest. Use absolute, disjoint paths, private directories (0700), single-owner regular files (0600), no links, and no concurrent writes. Work offline without credentials. The helper needs read access only.

~~~bash
set -euo pipefail
umask 077
local_check() {
  unshare -rn node --permission '--allow-fs-read=*' transfer-diagnose.mjs "$@"
}
base=("$CARD" "$CARD_PIN" "$ARCHIVE" "$ORIGINAL" "$ORIGINAL_PIN")
local_check plan "${base[@]}"
~~~

1. **Plan** reopens the ordinary history and checks both observed points, the original receipt and the funded transfers. Only this mode prints the expected local file names, such as `slots-11.ndjson`. These reveal block heights. Keep them private. They cover *all* eligible transfers, without choosing a name. This step can succeed with no earlier storage proofs present.
2. **Before retention**, use the agreed collection procedure to obtain the complete supplement from your own local state archive. Run the next check in the helper checkout. It checks exact file membership and validates every proof. It cannot issue a receipt or establish that a copy already existed.

~~~bash
input=("${base[@]}" "$SIDE")
local_check before "${input[@]}"
~~~

3. **Held** requires the exact supplemental receipt and the digest retained separately before any loss. Use the agreed reader to retain and check the inventory before the trial. In the helper checkout you can diagnose a failed comparison without selecting an account or replacing any evidence.

~~~bash
held=("${input[@]}" "$INVENTORY" "$INVENTORY_PIN")
local_check held "${held[@]}"
~~~

Exit 0 means the requested local comparison worked. Exit 2 reports the first incomplete step. Treat every other exit, missing output or incomplete run as inconclusive. Never use a successful earlier mode to override a failed later check.

| First incomplete step | What to check privately |
| --- | --- |
| `OFFLINE_INPUTS` | Offline Linux, exact mode and arguments, canonical paths and no overlap. |
| `WITNESS_CARD` or `ORIGINAL_RECEIPT` | Files and their independently kept digests. Keep the originals unchanged. |
| `ORDINARY_FILES` | Exact five files, permissions and size limits. |
| `HISTORY_AND_HANDOFF` | Observation format, original history, earlier and later points, replay, transfer eligibility and the eight-height limit. The [ordinary diagnostic](range-diagnose.mjs) can narrow an original range failure. |
| `HELD_RECEIPT` | Previously retained supplement receipt and its prior digest. Never derive the missing pin from the remaining copy. |
| `SUPPLEMENT_DIRECTORY`, `EXTRA_FILES` or `MISSING_PROOFS` | Private directory and exact membership. An unexpected entry stops the scan. Only a clean subset returns a missing count. |
| `PROOF_FILE` or `PROOF_VALIDATION` | Local file access and size limits, then proof format, completeness and state at the agreed blocks. |
| `HELD_COMPARISON` | Valid proofs differ from the previously pinned inventory. Even a change of line endings can do this. Preserve both observations. |

The first stop tells you where the check stopped. It cannot establish why. Record missing material and disagreements before attempting any retry. After a loss, a new fetch belongs to another exercise. Share only your role, public revision, phase, first failed step, broad gaps and dependencies in [#103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). Keep the raw output, files, heights, names and private references offline.

An intact older set with its own older references may check out. Freshness, origin, separate custody, true restart, service loss and the private account comparison still need outside evidence. This helper authorizes no outage, public deployment, signing or money movement.

## Repeat the local controls

~~~bash
unshare -rn node --test transfer-diagnose.test.mjs
unshare -rn bash -ec 'ip link set lo up; exec node --test --test-concurrency=1 transfer-*.test.mjs custody-witness.test.mjs'
~~~

The invented 17-block control requires earlier proofs at 11, 12, 15 and 16. It includes two funded writer transfers. The CLI checks run with filesystem writes disabled. Tests cover a missing supplement, a changed branch at the same height, incorrect and reformatted proofs, inaccessible earlier records, unsafe links, unrequested files, private input redaction and agreement with the existing reader. One operator can run all of these. They do not count as the outside result.
