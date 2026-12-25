# Save ordinary responses before the source disappears

**For a separate local archive operator.** A holder now has two choices. They can collect from their own [running archive](custody-intake.md) or import six [files](custody-disk.md) from someone who already holds the history. The recorder needs neither a holder's name nor the witness round or fingerprint. The archive is untrusted. Independent control, advance possession, a source of trust and the actual outage all need outside evidence.

[A different transfer height or only one storage point](range.md) can now be tested with a separate five-file reader. Its output is for comparison only. Do not mix the evidence formats.

## Before a new round

1. Agree the local exercise, immutable reader revision, expected history and ordered program addresses and runtime hashes. The [program file](custody-intake.md#option-2-fresh-local-funded-history) is private. The reader is limited to this exercise. Stop on other histories. Never point it at a public network.
2. A [separate observer](custody-reference.md) must get the header and program commitments through their own authenticated route. The observer keeps the reference and timing record separate. A second copy of this export cannot serve as that reference. The observer gives the fingerprint and fresh round directly to each holder.
3. Use a Linux account you control, Node 24 and a private empty work area on local disk. Set `ROLES_JSON` to an absolute regular file, `WORK` to a **new** absolute directory under a private parent and `PORT` to your own 127.0.0.1 listener (1024–65535). Use 0700 directories and 0600 files. Use one writer. No credentials, proxies or remote URLs. Run from this directory.

```bash
set -euo pipefail
umask 077
kind=trial-paths
style=block
node custody-source.mjs start "$kind" "$style" "$ROLES_JSON" "$WORK" "$PORT"
# Only after an interruption, with the same local history and program file
# node custody-source.mjs resume "$kind" "$style" "$ROLES_JSON" "$WORK" "$PORT"
```

Choose `block` for block receipts or `single` for one receipt per transaction. The source must also serve the local chain ID, numbered hash-only blocks 1 through 170, the four terminal program proofs and account and storage proofs by canonical block hash at 97 and 170. The last two reads of the source history must match the original anchor. The reader reconstructs the request plan from the complete book and verifies proof groups before saving them. A failed group may need to be read again. A different local port can resume against the same history. A changed tip, altered saved proof, bad receipt or missing proof cannot authorize an export.

Only a successfully verified directory called **ordinary** is for transfer. Even if files remain after a crash, never copy a partial directory, dotfile, work area, inventory, role file or diagnostic output. The six files are `chain-id.json`, `blocks.ndjson`, `receipts.ndjson`, `proofs.ndjson`, `slots-97.ndjson` and `slots-170.ndjson`. Seal and retain each copy before the outage. Record which operator had each copy and when. Use separate private media and accounts. The provider can see the complete trial and request pattern, but the reader makes no request for a chosen name.

## After collection

Use [offline import and backup pinning](custody-disk.md) on each machine **before** cutoff. A takes record streams, B a directory. Preserve independent inventories and pins. The witness must observe the cutoff and issue the fresh challenge. Each holder should first [read alone](custody-room.md) with the source media removed and the other archive inaccessible. Use `select` for private recovery and `solo` for the whole book. Follow [the witnessed procedure](custody-witness.md) before exchanging results. Neither the recorded data nor a local success flag proves custody or timing.

## Reproduce the interruptions

From this directory, on Linux with Node 24, Python 3, bubblewrap, util-linux, iproute2 and unprivileged user namespaces, run

```bash
set -euo pipefail
umask 077
isolated() {
  unshare -rn bash -ec 'ip link set lo up; exec node "$@"' inner "$@"
}
isolated --test custody-source.test.mjs
isolated custody-source-check.mjs example | cmp - custody-source.example.json
# For custodians of the two older local datasets only, using the Go test
# executable and the input parents described in custody-intake.md
# isolated custody-source-check.mjs local "$work/ordinary" "$RECORDS_PARENT" "$FRAMES_PARENT" | cmp - custody-source.local.json
```

The harness stops one recorder at a storage proof request and the other at the transfer receipt, resumes each against a new loopback listener, removes the source files, then mounts only one archive at a time. It checks a private selection against the complete transferred history, original writer, all names and posts. It also requires rejection of a wrong external reference, changed backup pin and absent name.

| Local input | Receipts (reverts) | Replayed heights | Names / posts | Changes to transferred name | Storage points |
| --- | ---: | ---: | ---: | ---: | --- |
| [Public invented example](custody-source.example.json) | 17 (1) | 8 | 2 / 2 | 6 | 11, 12 |
| [Each retained history](custody-source.local.json) | 29 (2) | 166 | 2 / 3 | 12 | 97, 170 |

The 12-block example uses `example-paths` and 12 receipt **groups**. Both 170-block histories were refused in `trial-paths` and checked under the explicitly separate `trial-legacy-zero` policy because their storage tries contain explicit zero entries. Never downgrade a rejected capture. The examples are one operator's local tests. Neither counts as a fresh witnessed ordinary run, transaction replay, Sepolia finality or public funding.

[Separate ordinary-storage control](custody-derived.md). We replayed each history with new state roots under ordinary storage rules. The resulting test inputs can never be used as the originals.
