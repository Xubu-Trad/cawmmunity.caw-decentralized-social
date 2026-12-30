# Do the eleven files still match the retained records?

**30 December 2026 · Optional local software check with fictional bytes.** The [hold in #103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) is unchanged. No one is being asked to identify themselves, collect files, repeat an exercise, adopt a new reader or send a report.

An answer can still match the witness log after a block file goes missing. The [receipt checker](README.md) deliberately checks the answer and log without opening an archive. The [additional check](archive_check.py) asks a separate question. Can the files still be read, and do their bytes match the references held outside the candidate folder?

The [fixed recovery station](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/8a90899caae23809bcbf53d13bddfd853a092549/release/sepolia/replay/block-range/logbook/transfer-station.mjs) already rebuilds the ledger and verifies proofs. Keep that step. This comparison reads every file but does **not** interpret account data, replay blocks or choose a username.

## How it works

1. The example keeps a separate private directory of fixed reference files. A read-only directory handle is inherited as descriptor 3. The checker refuses a missing handle, the candidate folder itself, shared permissions, missing pins and mismatches. It never creates replacement pins or looks them up online.
2. Six values identify the earlier records — the session, observation card digest, two archive receipt digests, local before receipt digest and paired acknowledgement digest. Two **later** values bind the issued challenge and final review. The final two cannot be known before an outage. File contents cannot establish when anyone actually obtained them.
3. The checker recomputes the two observation commitments for heights 20 and 30, binds the five-file receipt to the terminal reference and checks the supplement against the ordered historical heights 20, 21, 23, 24, 27 and 28. It ties the local before and after comparisons to the same retained inventory and exact witness challenge.
4. It streams each response in bounded chunks twice, compares the ordered file sizes and digests and rereads the small records. Missing files, unexpected files in either response directory, substitutions, links and changed inputs stop the comparison. It does not request or print a name, reply text, proof, path, digest, schedule or account. Failure returns one generic message.

The trusted directory is a separate **input**, not proof of a separate operator. In the demonstration one process prepares both directories. A complete replacement with its own matching pins passes. The same replacement fails against the earlier pins, including when the session and observation card are unchanged. A consistent false statement about an account could still pass this byte check. Only independently retained evidence, actual reconstruction and an independent observation can answer the custody question.

## Reproduce using only the supplied example

Use an isolated Linux test system with only loopback visible, private temporary space in `/dev/shm`, Node 24.13.0, and Python 3.10 or later. Follow the [existing checkout instructions](README.md#reproduce-without-joining-a-trial) to review and pin the reader at `8a90899caae23809bcbf53d13bddfd853a092549`. The only argument below is the clean checkout root. Do not supply a real holder directory, links, outside pins or a username.

```sh
set -eu
test "$(git -C "$FROZEN" rev-parse HEAD)" = 8a90899caae23809bcbf53d13bddfd853a092549
test -z "$(git -C "$FROZEN" status --porcelain --untracked-files=all)"
python3 -I -B test_private_check.py
node interop.mjs "$FROZEN" ./private_check.py
node archive_interop.mjs "$FROZEN"
```

The [fixture](archive_interop.mjs) uses the pinned JavaScript commitment, visit and witness functions. It supplies inert placeholders for the response bytes and the account comparison. It creates and removes only its own temporary directory. Test harness errors can include local paths, so keep terminal output private.

## Local result

On Linux with Node 24.13.0 and Python 3.10.12, all six earlier Python groups passed. The original cross-check accepted two fictional perspectives and rejected both swapped answers. The new fixture used the same 24 imported files, matched to their Git objects. Nine positive checks passed, including repeats after restoration. The original checker separately accepted nine internally consistent receipts whose underlying files or bindings the new check correctly rejected. That difference is intentional.

| Expected stop | Cases |
| --- | ---: |
| Missing or aliased reference directory, other holder, different history, reissued challenge or resealed bytes | 6 |
| Remove or change one of eleven response files | 22 |
| Remove or change one of eight separately supplied pins | 16 |
| Changed card, original seal, supplement or local copies of the receipt pins | 5 |
| Internally consistent witness logs with wrong point, terminal reference, scope, order, counts, file binding, opening or answer | 8 |
| Links, unsafe permissions, oversized file or unexpected directory contents | 7 |
| **Total rejected** | **64** |

The first test harness changed its own restoration buffer. It failed its final positive control. The corrected harness mutates only a copy, checks the restored bytes and repeats the controls between groups. The results above use the corrected harness.

No independent custody, authenticated Sepolia checkpoint, valid state replay, real outage or agreement to release follows from these tests. No changes to the witness sequence or the source and reader revisions are proposed.
