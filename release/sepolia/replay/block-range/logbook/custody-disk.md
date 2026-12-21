# Recover from response files with no running service

An [archive operator](custody-source.md) can supply ordinary saved JSON-RPC results. A holder can bring those files to a computer with **no network**, rebuild the entire funded book, remove the source media and recover a single name later. No service port, reviewer account, builder database, wallet, new signature or selected name goes into collection. Both holder formats use the same checks as [live intake](custody-intake.md). A hosted download of our data cannot establish independent custody.

This is a bounded reader for the invented 12-block exercise and compatible 170-block local trials. It does not accept a random production network. The two historical trials have explicit zero leaves, and remain separate from ordinary Ethereum proofs. Never retry an ordinary failure as a different evidence policy. There is no CAW deployment on public Sepolia in this exercise.

## Roles and inputs

1. Agree the exact reader revision, policy and local exercise privately before collection. Obtain the four program address and runtime hash pairs, in order, from a reviewed deployment record outside the supplied data. Keep that file, the fresh round and the [witness fingerprint](custody-reference.md) apart from the archive. The witness needs their own authenticated header source and terminal program proofs. A holder must **stop** on disagreement. The machine checks a value, not who supplied it.
2. Before any outage, each holder separately copies the following data into an otherwise empty, trusted private directory on their own Linux machine. Use mode 0700 for directories and 0600 for files. Use only regular files with the listed fixed names. No archive installers, scripts, links, accounts, credentials or exported node configuration. Work in a private parent inaccessible to other writers. The recorder can supply bare results or JSON-RPC 2.0 success envelopes. Each line is one result. Do not put several responses inside a JSON array.
3. Use a fresh private destination outside the inbox. Retain the verified reference and backup pin on separate media, then practice losing the original source before agreeing to a witnessed cutoff. New evidence cannot retroactively prove a past outage.

| Input | What to copy |
| --- | --- |
| `chain-id.json` | One `eth_chainId` result. The local trial uses 11155111. This field alone does not identify a chain. |
| `blocks.ndjson` | One `eth_getBlockByNumber` result with full transactions set to false for every height from 1 through the agreed end. |
| `proofs.ndjson` | Terminal `eth_getProof` with empty storage list for each of the four programs. |
| `receipts.ndjson` | One `eth_getBlockReceipts` result per block. May omit all empty lists. A bare empty list cannot prove emptiness. The reader checks the header, including roots, gas and bloom. |
| `slots-97.ndjson`, `slots-170.ndjson` | Ordinary trial storage proof results for the two heights. For practice use 11 and 12 instead. These files can be obtained incrementally. Never substitute a summary or a whole database. |

## Disconnected holder procedure

Node 24.20 on Linux, from this directory. Use clean, reviewed code. Set these variables locally with shell history and tracing disabled. The reference inputs and notes are private. Use `MODE=records` for A or `MODE=held` for B. Use `KIND=trial-paths` for an ordinary funded exercise or `example-paths` for practice. The same holder must stay with the same format. Use absolute paths. `unshare -rn` is optional isolation where Linux supports unprivileged namespaces. If unavailable, physically disconnect a trusted guest and record that difference.

~~~bash
set -euo pipefail
umask 077
set -C
args=("$KIND" "$MODE" "$ROUND" "$FP" "$ROLES_JSON" "$INBOX")
unshare -rn -- node custody-disk.mjs questions "${args[@]}" > "$NOTES/questions-1.json"
~~~

If `readyToImport` is false, the private output contains just the outstanding requests by height. A separate archive reader can answer each read-only `eth_getProof` using its pinned block hash and exact slot list. Inspect each request first. Use only a locally chosen, read-only archive. Never grant a caller access to a service or forward arbitrary instructions. A provider learns the block hashes, program addresses and grouped keys for **all** accounts. The holder's chosen spelling is never an input. This is no guarantee against correlation or observation of public chain activity.

Place the additional **answers** in the corresponding slots file, preserving earlier replies. Run `questions` to a fresh note after each batch. The second round depends on verified first-round data. Order across answers is immaterial. Missing data cannot complete an import. Duplicates, altered results and surplus proofs cannot pass a completed import. Receipt facts and storage at both heights are recomputed. No name, endpoint or command is read from the data.

~~~bash
unshare -rn -- node custody-disk.mjs start "${args[@]}" "$ROOT" > "$NOTES/import.json"
# Only after an interrupted installation use resume with the same arguments.
# Remove the source media from the recovery environment.
base=("$KIND" "$MODE" "$ROUND" "$FP" "$ROOT")
unshare -rn -- node custody-holder.mjs backup-pin solo "${base[@]}" > "$NOTES/backup.json"
~~~

Take the `backupPin` from that last private record. Preserve it outside the store **before** the outage. Do not generate a new pin at restore time. Complete [the holder agreement](custody-intake.md#make-the-pre-outage-agreement), [restart check](custody-window.md) and [witness procedure](custody-witness.md). Record whether the public source, same machine, a shared provider or the builder contributed. After isolation each holder can recover alone from the retained store and the earlier pin.

~~~bash
unshare -rn -- node custody-holder.mjs restore-alone solo "${base[@]}" "$BACKUP_PIN" > "$NOTES/offline-book.json"
unshare -rn -- node custody-holder.mjs select-alone solo "${base[@]}" "$BACKUP_PIN" < "$PRIVATE_SPELLING_FILE" > "$NOTES/one-name.json"
~~~

Keep full reports and any identifiers private. Return only agreed counts, independence limits, earliest mismatch and restart scope to [the volunteer thread](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). A witness must still verify timing, independence, unavailability of the builder and fallbacks, and the outside reference. A comparison alone cannot establish these facts.

## Reproduce

~~~bash
unshare -rn -- node --test custody-disk.test.mjs
~~~

The test answers the reader's own questions using the public invented data, withholds a reply, repairs it, reorders answers and interrupts both installations. It removes the inputs from their original location before comparing two full solo restorations. Wrong network or reference, receipt gaps, substituted empty lists, modified slots, duplicate fields, swapped heights, links, extra configuration and different backup pins must fail. [Local results](custody-disk.local.json) distinguish this check from two earlier private, retained-zero trials. Those are single-operator controls. Their originals remain **NOT RUN** for independent custody.
