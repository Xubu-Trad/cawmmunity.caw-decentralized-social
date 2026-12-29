# Who wrote it, who received the reCAW and who holds the name now?

[Compare a full archive with several disjoint intervals](MIXED.md). Each holder can reopen their original responses and check both sides of a funded name transfer. Keep the reference list outside the archives.

A post can have **three different people** in its history. Can you still tell them apart if several archives each kept only part of the chain, the builder is offline and neither photo is available?

[Collect disjoint intervals](SOURCES.md) · [Reader](segments.mjs) · [Offline files](segment-files.mjs) · [Losses](segment-loss.mjs) · [Review the UI](segment-view.test.mjs) · [Offer an independently held source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103)

## What changed for a holder

You can keep two to eight **disjoint intervals** with a storage proof and a separate observer reference at each boundary. No one service has to retain the entire book. Unlike a [suffix joined to an existing seal](SPLICE.md), this route accepts raw intervals from the first block onward without an earlier reader installation. It reconstructs each successive prefix under a separately chosen point. A later balance cannot substitute for an earlier proof.

This is an additional local exercise. The [six-file witness round](TWO-PROOFS.md) and [signed-body policy](ASSOCIATED.md) retain their own requirements. A partial, terminal-only or invented history cannot qualify a fixed trial. No name goes to a provider. The public test history below has no signed bodies and no EVM execution. Its three people are synthetic account roles.

## Follow one name through two transfers

The invented inputs extend the [14-block example](PHOTOS.md) with a reCAW, another transfer and a follow. A terminal view at 17 alone would miss who could withdraw at 15. The page now includes **Compare 5 storage checks** in English and draft Japanese. Open Activity and inspect the reCAW.

| End of interval | Holder of Mist | Credit | Staked | Lifetime direct | Lifetime staking rewards | Pending in credit |
| ---: | --- | ---: | ---: | ---: | ---: | ---: |
| 11 | First, who wrote the initial post | 51,900 | 100 | 1,600 | 5,400 | 5,400 |
| 12 | Second | 51,900 | 100 | 1,600 | 5,400 | 5,400 |
| 15 | Second, when Fern reCAWed the initial post | 45,900 | 100 | 3,600 | 7,400 | 2,000 |
| 16 | Third | 45,900 | 100 | 3,600 | 7,400 | 2,000 |
| 17 | Third, when Fern followed Mist | 75,900 | 100 | 27,600 | 13,400 | 8,000 |

All figures are trial units. Between 12 and 15 the new holder deposited 2,500, posted for 5,000 and withdrew 7,500. Fern's 4,000 reCAW credited 2,000 to the name and put 2,000 in the pool. In this two-name example the name also earned the entire eligible pool share. The follow cost 30,000 split 24,000 and 6,000. The transfers changed neither the credit nor the identity attached to the first post. **Never add pending or lifetime earnings to credit.** These are observations of one proposed schedule, with no claim that the schedule is agreed.

## Reproduce with Node alone

Use the repository root and Linux with Node 24.20 and working user and network namespaces. All these commands use invented input. No Go, shell downloads, public chain, service, credentials, wallet or user archive. Each reader starts a new process. A different process on the same machine does not establish independent custody.

~~~bash
set -euo pipefail
umask 077
cd release/sepolia/replay/block-range/logbook
offline() { unshare -rn node "$@"; }
offline --test --test-concurrency=1 segments.test.mjs segment-view.test.mjs
offline segment-loss.mjs
d=$(mktemp -d)
cuts=11,12,15,16,17
for side in a b; do
  dir="$d/$side"
  mkdir -m 700 "$dir"
  offline segment-control.mjs "$dir" "$side"
  args=("$cuts" "$dir/points" "$dir/latest" "$dir/raw" "$dir/record")
  offline segment-files.mjs retain "${args[@]}"
  sha256sum "$dir/record" | cut -d' ' -f1 > "$dir/held"
done
# Stop here before recovery. These test inputs all came from one generator.
for side in a b; do
  dir="$d/$side"
  args=("$cuts" "$dir/points" "$dir/latest" "$dir/raw" "$dir/record" "$dir/held")
  offline segment-files.mjs check "${args[@]}"
  offline segment-files.mjs book "${args[@]}" "$dir/book.json"
  for who in mist fern; do
    printf '%s\n' "$who" | offline segment-files.mjs page "${args[@]}" "$dir/$who.html"
  done
done
for file in book.json mist.html fern.html; do cmp "$d/a/$file" "$d/b/$file"; done
sha256sum "$d/a/record" "$d/b/record" "$d/a/book.json"
~~~

Use the sample only with the optional browser check, with its dependencies already installed. The test checks English, Japanese, a lost bookmark, unlinked replies, image rejection and recovery, all five storage points and the three distinct parties at phone, tablet and desktop widths. It does not establish hardware coverage.

~~~bash
CHECK_HELD_INTERVALS=1 unshare -rn python3 -B reading-browser.py "$d/a" "$d/screens"
~~~

Expected public controls, SHA-256, from one JavaScript run

| Item | Expected |
| --- | --- |
| A record, ordinary rows | `6aa8f3c2fd8aff452723e931aca4be6254ebd639a76e769c4b98af73c29809a2` |
| B record, reversed RPC wrappers | `d34e0a98e0a46114b87dc1185bf799f1c7d756fc243b3b92ad27e09264e82587` |
| Private comparison field `matched`, public example only | `39c9296059a19dcda9a1226ce9aeb577381f96afad4fdb42cc780cb9e5a5f831` |
| Reconstructed full example book | `7194c712eb5b1d5b12d560ac79e1c710570e820dd45a64f4a2d9447da5242f69` |

The two original records must differ. Their comparison fields must match because they cover the same five independent **positions** on the same invented history. The private field binds the agreed rounds and references and the canonical book at each position. Never publish these values for a private recovery.

## Use ordinary responses from other sources

1. Before an outage, agree on the reviewed revision, the local four-program chain, height boundaries, acceptable age, clocks and evidence requirements. Prefer boundaries immediately before and after **all** handoffs in the trial, selected without a name. Obtain the parent, program addresses and code identities independently of those delivering the data. Agree with the [observer](WATCH.md) which independently held source establishes each terminal hash. Keep the most recent reference separately. Neither the recorder nor an archive gets to vote a branch into existence.
2. For each height N, an observer uses their own full chain of headers to N, four account proofs and a fresh private round to [compute the range reference](range.md#agree-the-inputs-before-the-outage). Communicate it to each holder over an authenticated route distinct from archive delivery. Give each holder a private directory containing exactly **parent**, **roles.json**, **N.round** and **N.ref** for each agreed height. Store the latest independently confirmed reference as a separate file outside that directory. Pins are 64 lowercase hex digits with an optional newline. The code checks consistency and cannot establish origin, freshness, authentication or operator independence for you.
3. Each holder independently prepares a private raw directory with a child for each decimal end height. Each child has the same [five ordinary response files](range.md) as the normal reader. Use only hash-only headers and block receipt batches **after** the previous boundary through N. Use all heights from 1 for the first group. An empty block can omit its receipts when the header proves emptiness. Use a line containing [] if the entire interval is empty. Include the chain ID in every group, four program proofs and all required account and storage paths **at N**. Keep ordinary response order and bytes. No generated ledger, name export or single-name lookup is an input. Use 0700 directories, 0600 files, absolute physical paths and trusted storage. Preserve the raw acquisitions separately.
4. Run **retain** independently with the mode and five values shown above. It reads all names and writes a new record only after every prefix passes. Keep its digest away from the archive before disconnecting. Record which operator held what, where every reference came from, shared machinery or backups, time uncertainty, and any omitted input. Keep old evidence unmodified. A new record made after an outage cannot prove earlier custody.
5. With the builder, account service and providers unavailable and independently observed, restart in separate isolated guests. Use the original record and its separately retained digest for **check**, **book** and **page**. Only page reads a name locally on standard input after checking everything. Keep the page, book, choices and digests private. Do not put a real spelling in a shell command, argument or log. Use read-only input media and a new private output path. An interface check alone cannot establish isolation.
6. Freeze both answers before comparison. Only then compare the private `matched` values using a separate channel. Compare the roles and charges on the known test post. Retain the first disagreement, even if another attempt later works. The file command does not operate a witness protocol. Use the agreed witness process for a separately conducted round. No comparison alone proves an outage, identity or custody.

**Bounds.** Two to eight increasing heights, 5–4,096, one origin, fresh rounds, one fixed program order, at most 64 MiB in all, up to 8 MiB per non-chain file and assembled header or receipt stream. Each prefix must independently fit the ordinary reader, including its receipt, proof, storage and execution-gas bounds. At most 1 MiB of page data and 2 MiB per output file. This reader trades repeated work for a complete check at each point. A wrong parent, lost proof, repeated block, missing receipt, branch disagreement, changed record, indistinguishable roles asserted by a UI or a rollback is a reason to stop and investigate. An earlier consistent archive will pass if someone replaces *all* outside references and evidence of recency too. Human custody and a separate current reference are essential.

## Results and limits · 26 December

The JavaScript adapter used simulated files, network isolation and independent program instances on one host. Both orderings produced the same book and reading page for Mist. The logic tests also compared the pages for Fern. Four groups included 56 expected refusals. An in-memory display exercise checked 37 expectations. A file-loss exercise omitted each of the 25 required response files in turn, tried two wrong digests and an overlapping path and rejected all 28 before reading a choice. No partial page was written. A separate intact but older comparison failed against the latest retained point. A conflicting extension with valid internally consistent proofs could be read under **its own** pins and failed under the originals.

**Later local check on 26 December.** The 17-block example now runs in isolated Linux processes. Two different encodings produced identical pages for Mist and Fern. Chromium 145 and Linux WebKit 26 checked the 390, 820 and 1440 pixel layouts with English and Japanese controls. The separate 14-block picture exercise and the earlier-only interruption control were also exercised at these widths. The browser checks run off the network. Screen captures use Chromium because WebKit's screenshot helper tries to inject a style the page refuses. These are desktop engines with resized viewports. Physical devices, a restart watched by someone else, independently supplied archives, trust in the outside reference and a witnessed outage for this exercise remain unverified.

[WD-27's later report](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8086128530) at `f25f6f3d` includes these new interval tests within **218/218** Node passes in one fresh isolated run. This covers software behavior. The peer report did not include browser testing, Go execution or a new independently held history.
