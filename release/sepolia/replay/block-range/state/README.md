# Recover a funded name from storage without receiving signed transactions

What does a reader need if the builder's site has disappeared and nobody will send the original transaction bodies? In these **two local experiments**, a reader with a separately pinned block and program identity could check the owner and balances, and identify the original writer of each post, using only headers, four account paths, complete contract storage and public post records.

The **reader** can run offline with Node 24 alone. Preparing new files with the supplied Python exporter still needs an archive holder with the full local history. All our trial inputs were retained by one operator. A different person must still demonstrate independent acquisition, authentication and retention. This is a read-only account view. It cannot recover a key or permission to spend.

If hash-only blocks, receipts and four end proofs survived, [the receipt reader](../logbook) can restore publication heights and the earlier transfer, even without the storage files. It also checks these snapshots when present.

If only holdings and the end anchors survived, use the [explicit holdings-only reader](HOLDINGS.md). It can plan a proof request for one name and replace a missing response from a second holder at exactly the same block. Its result is always marked `INCOMPLETE_HISTORY`. It can never turn an incomplete Journal read into a complete one.

## Try it in a clean checkout

From the repository root. No install, RPC, Go, website, wallet, environment secrets or original trial files are needed for this example.

~~~bash
set -eu
umask 077
d=release/sepolia/replay/block-range/state
node --test "$d"/*.test.mjs
tip=0x750f4e2d997c474690a2b2350d4bd07a8cf300307d0b565540d32d84d7324cea
binding=c8e87a9c601b9a3aab6e56a7a85ee2e0985c56a3b4f61b0a9210b86898ff3aee
out=$(mktemp -d)
node "$d/pieces.mjs" split "$d/example/before.json" "$out/before"
node "$d/pieces.mjs" split "$d/example/after.json" "$out/after"

# Retain the earlier storage, but recover the public post from the later copy.
printf '%s\n' mist | node "$d/pieces.mjs" read 7 8 "$tip" "$binding" \
  "$out/before/state.ndjson" "$out/after/posts.ndjson" "$out/before/headers.ndjson"

# Select the same name, then a different one, after collection.
printf '%s\n' mist | node "$d/state.mjs" "$d/example/after.json" 8 8 "$tip" "$binding"
printf '%s\n' fern | node "$d/state.mjs" "$d/example/after.json" 8 8 "$tip" "$binding"
~~~

**These two tiny fixtures are invented.** Their header hashes do not identify an executed chain. The pin values are only for the example. On the invented transfer, mist keeps 25 credit units and 3 staked units, the owner changes and the writer remains the prior holder. Fern's credit is 15. Both accounts share 7 pending units, split 4 and 3. Removing the posts file from the first read must produce `INCOMPLETE. missing publication 1` with no account on standard output.

The [generator](example.py) uses the pinned Python Ethereum trie to construct the examples from scratch. To regenerate, use the [ordinary reader setup](../eels/ORDINARY.md#run) and call `reader "$d/example.py" "$out/fresh"`, then `diff -r "$d/example" "$out/fresh"`. No trial material is used by the generator.

## What the reader checks

1. The caller chooses a height, the **end height and end hash**, and a **program binding**. Authenticate the end and the program binding through a channel outside the archive. The binding is SHA-256 of compact UTF-8 JSON `["caw/local-storage/1",[[address,codeHash],…]]` in TestCaw, CawUsernameRegistration, FundedNames and FundedWallet order. All values are lower-case hex with 0x prefixes. The binding does not establish a trusted deployment if the only source is the same archive.
2. [The header reader](trie.mjs) reconstructs the RLP hashes backward from that end, including every intermediate header. This profile uses the local trial clock, Cancun header layout and local block range even though the trial uses Sepolia's chain ID. These headers cannot be retrieved from public Sepolia.
3. [The account reader](read.mjs) verifies the four Ethereum account paths against the selected state root with the existing [proof reader](../../fragments/store.mjs). Address and runtime hash must match the locked order. All four storage roots must be reproducible from the sorted, hashed storage positions and unsigned quantities. A touched zero is a real entry under this **trial-only** representation. Omitting one fails. The ordinary Ethereum proof rules are unchanged.
4. The reader hashes the locally selected name, opens the registry holder and epoch, follows the staking tree using integer arithmetic and checks aggregate coverage. Credit already includes pending rewards. Rewards includes that same pending component. Direct income and rewards describe the account and cannot be added to its credit as extra funds. Wallet holdings are separate from pool balances.
5. The pool's publication counter determines the required sequence. The reader recomputes each ID from the chain ID, pool, sequence, token, epoch and exact UTF-8 body. It opens the token, original writer and epoch from storage. The author need not be the current holder. The checked sequence does not prove the mining height, timestamp, independent availability of media, complete ownership history or private messages.
6. [The repair reader](pieces.mjs) can use mixed header sources, at most four alternative complete state groups, and up to eight candidate bodies per sequence. It accepts compact header records or ordinary successful `eth_getBlockByNumber(number, false)` results, bare or JSON-RPC wrapped, one UTF-8 record per line. The reported hash must match the header. Neither the transaction hash list nor a provider label serves as evidence of execution. Headers may arrive backward or out of order. A stale state or changed body alone stops the read. Syntax errors or resource violations can stop a whole source, so isolate malformed inputs before retrying.

The local receiver refuses missing and invalid material. It does not infer a zero balance for an unknown name or an empty feed for an absent post. It does not derive the trusted end from the packet. Maximum bounds include 4,096 headers, 4,096 slots per program, 2,048 publications, 8 KiB per body, 8 MiB per file, 32 MiB across 64 piece files, and 16,384 input lines. These are diagnostic limits, not proposed protocol rules. All screens must render text as data. Treat the files and output as private even though signed transaction bodies are excluded. They contain addresses, balances and post text.

## Export and reproduce the held-data comparison

The following commands require your **own matching private inputs**. Keep the archival programs and evidence in separate directories. Use the [pinned Python setup and program lock](../eels/ORDINARY.md#run). Use `TIP` and `BINDING` obtained separately. `BLOCKS` and `END_PATHS` are the raw block RLP and the four terminal account paths in the [offline range format](../README.md). `HELD_97` is the withheld account-node file for the same trial at 97. `EARLY`, `LATE` and `PATHS` are the retained ordinary block and proof streams. A new operator can collect hash-only responses from 97 through 170 in `HEADERS` without asking for a username. Use `TRIAL=first` or `TRIAL=second` for the corresponding pre-existing comparison only.

~~~bash
reader "$dir/pack_state.py" ordinary "$lock" 170 "$TIP" 97 "$HELD_97" "$out/97" \
  "$LATE" "$EARLY" "$PATHS" > "$out/export97.json"
reader "$dir/pack_state.py" range "$lock" 170 "$TIP" 170 - "$out/170" \
  "$BLOCKS" "$END_PATHS" > "$out/export170.json"

# Compare the exported program binding to your independent record.
# Move only the necessary pieces into the receiver's private workspace.
# Stop both sources. Choose the name on stdin after collection.
printf '%s\n' nightjar | node "$d/state.mjs" "$out/97" 97 170 "$TIP" "$BINDING" > "$out/private-name.json"
node "$d/check_pieces.mjs" "$out/97" "$out/170" 97 170 "$TIP" "$BINDING" "$HEADERS"

# Optional full comparison by a holder with both engines' commitments.
at=7,13,17,19,20,25,97,98,99,169
reader "$dir/independent.py" "$BLOCKS" "$END_PATHS" "$lock" 170 "$TIP" "$at" > "$out/private-views.json"
for point in 97 170; do
  node "$d/compare.mjs" "$out/$point" "$point" 170 "$TIP" "$BINDING" \
    "$out/private-views.json" "$dir/results/$TRIAL.json"
done
~~~

The exporter checks the original execution, locked runtime templates and the direct account proofs at both heights before writing. It never exports an earlier execution-only view as a proven height. The receiver independently reconstructs the storage and account commitments. The comparison checks the 11 historical view digests per trial before comparing the selected state fields. The reference is outside the recovery path.

## Observed 17 December 2026 UTC

| Retained trial | Height | File bytes | Header count | Storage words | Names | Posts |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [A](results/first-97.json) | 97 | 98,957 | 74 | 65 | 2 | 3 |
| [A](results/first-170.json) | 170 | 10,912 | 1 | 66 | 2 | 3 |
| [B](results/second-97.json) | 97 | 99,192 | 74 | 65 | 2 | 3 |
| [B](results/second-170.json) | 170 | 11,147 | 1 | 66 | 2 | 3 |

All four comparisons matched owner, epoch, credit, stake, direct earnings, reward components, wallet quantity and nonce, pool totals and public post content, order and writer. The 97 pool had 144,800 test units of credit and 200 staked, covered by 145,000 units. These are whole-unit **pool totals**, not one user's holdings. All three pool totals were zero at 170.

In [A](results/join-first.json) and [B](results/join-second.json) we removed the original headers and restored them using a hash-only projection of the held ordinary block replies. We withheld all three public post records from one point and recovered them from the other. The restored packets at both heights were byte-identical. Wrong-height storage, a changed publication without a valid copy and absent headers each stopped the read. This experiment uses the same three committed posts at both heights. A later post cannot be recovered from a snapshot that predates it.

These are local comparisons against retained data from one administration. No operator can produce a proof of its own independence by running another process. To report an independent result, identify who controlled storage, how the named deployment and end were authenticated, what was available with the builder offline, which records were replaced and the first missing input. Share only revision, tool versions and aggregate results. Never publish the raw files or credentials. [Review discussion](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/88).
