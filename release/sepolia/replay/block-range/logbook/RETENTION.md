# Retain a funded history before its first source disappears

**An interrupted read now survives loss of its first source.** [The collector](retain.mjs) can persist each individually checked record, resume against another archive, and reopen without network access. This covers the two earlier funded local trials and the invented example. The original builder services were off. Both test archives were operated here. A separate person must still demonstrate independent retention and authenticate the end hash and program binding outside the archive.

## Run the public exercise

Node 24, Linux, a private POSIX directory with hard links and directory sync, and loopback only. Use an empty, operator-owned directory on disk for real retention. Check the source first. [The rehearsal](shutdown.mjs) starts and abruptly stops **only its own test reader** after verified writes. It closes its first local listener, exposes a second listener containing just the older records, and closes that listener before starting an offline reader. No application, wallet, account export, signing or external network is involved.

~~~bash
set -euC
umask 077
d=release/sepolia/replay/block-range/logbook
tmp=$(mktemp -d)
node "$d/shutdown.mjs" "$tmp/example" example > "$tmp/reopened.json"
cmp "$tmp/reopened.json" "$d/results/stop-example.json"
node --test --test-concurrency=1 "$d"/../state/*.test.mjs "$d"/*.test.mjs
~~~

Expect [five retained headers, four retained account paths and seven older headers](results/stop-example.json). The two example names can be looked up in the new directory `$tmp/example/disconnected` using the [example pins](README.md#try-it-from-a-clean-checkout). The exercise is invented. Counting two listeners as separate custodians would invalidate the independence test.

## What an outside archive operator can do

A party who already held the matching ordinary records and separately authenticated the two pins can run this now. Otherwise plan independent collection **before** a future authorized trial ends. A new export, a second port or reading a public report later cannot establish prior possession. A new trial is not launched by these commands.

1. Independently establish the local trial, end height, exact end hash and ordered identities of all four programs. Keep the trusted record outside the archive, including provenance, observation time and the code revision. [Role file and binding format](ACQUIRE.md#a-run-with-a-genuinely-separate-custodian). Use independently administered sources you have permission to read. The public Ethereum Sepolia chain cannot supply these local blocks.
2. Collect the whole range before choosing a name. The two sample loopback addresses below refer to your own read-only adapters. No URL with credentials, wallet or remote host is accepted. Set `HOLD` to a private, persistent, operator-owned directory. Re-run the first command after interruption with another source if needed.
3. Stop all builder services, disconnect the adapters, and reopen offline. Keep returned files private. Enter a name locally **after** disconnection. Compare the aggregate digest with the result for the same history. Distinguish a successful read from the ability to sign. Do not ask another party for keys.

~~~bash
# Hold the four program paths as soon as the selected terminal header verifies.
node "$d/retain.mjs" --retain "$HOLD/cache" 170 "$TIP" "$BINDING" "$ROLES" \
  http://127.0.0.1:8501 http://127.0.0.1:8502
# Disconnect before continuing. Choose a fresh output path for each attempt.
node "$d/retain.mjs" --offline "$HOLD/reopened" 170 "$TIP" "$BINDING" "$ROLES" "$HOLD/cache"
files=("$HOLD/reopened/blocks.ndjson" "$HOLD/reopened/receipts.ndjson" "$HOLD/reopened/proofs.ndjson")
node "$d/verify.mjs" trial "$TIP" "$BINDING" "${files[@]}"
node "$d/fingerprint.mjs" "$TIP" "$BINDING" "${files[@]}"
node "$d/recover.mjs" 97 170 "$TIP" "$BINDING" "${files[@]}" > "$HOLD/private-view.json"
~~~

4. Repeat after withholding one required record in a disposable copy. An incomplete result must produce no usable account. Replace the missing part from a different archive. Keep the old copy untouched. The read-only offline join accepts one to four directories. A salvage run keeps valid records from a damaged source and obtains missing records from up to two local adapters into a **fresh** cache.

~~~bash
# Alternative paths. Use only when corresponding sources exist.
node "$d/retain.mjs" --offline "$HOLD/joined" 170 "$TIP" "$BINDING" "$ROLES" \
  "$HOLD/partial-a" "$HOLD/partial-b"
node "$d/retain.mjs" --salvage "$HOLD/new" 170 "$TIP" "$BINDING" "$ROLES" \
  "$HOLD/damaged" http://127.0.0.1:8502
~~~

5. Report the exact revision, how and when you obtained inputs and pins, which services were off, the first unavailable record, the result before and after repair, and any disagreements [on the review thread](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/88). If you have only the public example, label it as such. Do not publish raw archives, names, addresses, keys, host details, screenshots of private output or access credentials. Even digests can be linkable. Share them only for these approved test cases.

## What is persisted

The retention reader checks the terminal header first, acquires the four account paths under its state root, then follows the parent links toward genesis, checking the receipt trie at every block. We prioritize terminal proofs because a provider can discard older state while continuing to serve headers. Records are flushed and linked into the cache without replacing existing entries. A crash can leave an ignored staging file. Leave it alone. Use one writer and a trusted parent directory. Separate chains and trials belong in separate caches. Paths or records with incompatible permissions are refused as inputs.

Every disk candidate goes through the same checks as an incoming reply. The local scope marker prevents accidentally mixing pins. It authenticates nothing. A completion report, a file name or an RPC quantity can never fill missing proof data. The reader repeats a complete offline check before declaring a retention run successful. Existing entries are never patched in place. The [existing limits](README.md) and [transport checks](ACQUIRE.md) still apply. A selected program or header can be wrong if the operator chose untrusted inputs. These tests cover abrupt collector termination, not sudden power loss, concurrent writers, hardware durability or indefinite availability.

## Comparing both interrupted trials

| Held local history | Cached before stop | Later source | Reopened with sources off |
| --- | --- | --- | --- |
| [First](results/stop-first.json) | 92 headers, 4 program paths | 78 headers and their required receipts | 11 views, 29 receipts, 2 names, 3 posts |
| [Second](results/stop-second.json) | 92 headers, 4 program paths | 78 headers and their required receipts | 11 views, 29 receipts, 2 names, 3 posts |

In both runs the interrupted cache alone failed, and starting over with only the remaining source also failed. The new reader needed neither the application database nor the original source. The holder and epoch changed at 19 → 20. Positive credit, stake, direct income, rewards and pending earnings stayed with the name. Prior posts retained the writer at publication. These are overlapping accounting fields. Do not add all five as independent balances.

The totals are identical across trials. To distinguish the histories, the [JavaScript reader](fingerprint.mjs) commits to the end hash, program binding and all 11 ordered views as one SHA-256 digest. Each view includes height, header hash, gas, receipts, failures, wallet token count, credit, stake, escrow, ownership changes and complete account records sorted by token ID, including posts and their writers. The serialization is compact ASCII JSON with sorted field names and lower-case Unicode escapes. [The Python cross-check](fingerprint.py) uses the held execution views after checking each against the earlier [Geth and Python comparison](../eels/results). It requires no transaction execution or user keys.

~~~bash
# Optional, with a privately held execution baseline. TRIAL is first or second.
python3 -I -B "$d/fingerprint.py" "$BINDING" "$REFERENCE" "$d/../eels/results/$TRIAL.json"
# Repeat the controlled interruption with retained ordinary inputs.
node "$d/shutdown.mjs" "$HOLD/attempt" trial "$TIP" "$BINDING" "$ROLES" \
  "$BLOCKS" "$RECEIPTS" "$PROOFS"
~~~

The JavaScript and Python digests matched per trial and differed between trials. A cross-trial comparison stopped without output. This compares state derived from two different representations held here. It cannot establish who held the data, when it was first observed, independent starting trust, full execution from receipts, or public finality.
