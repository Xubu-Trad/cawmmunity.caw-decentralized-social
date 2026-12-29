# Two damaged archives · joint reconstruction only

[Reader](joint-recovery.mjs) · [Offline command](joint-station.mjs) · [Controls](joint-recovery.test.mjs) · [File test](joint-disk.test.mjs) · [Independent recovery first](MIXED-RETURN.md) · [Volunteer](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103)

Try each original holder **separately first**. If either holder has a complete copy, use the original procedure. If two different copies both fail, a separate private reader can sometimes reconstruct a funded account and its history from the ordinary responses they still have. The reader never produces a replacement holder receipt. A joint result counts as **two failed solo attempts**, even when every field agrees.

This is an additional local exercise for [the full and interval layouts](MIXED.md). Do not introduce this step into the already agreed readiness checks. Human witnesses still need independent custody, source, origin, time and outage evidence. There is no wallet access, transaction association, live finality or release decision here.

## What the two people keep

* A keeps the whole five-file archive with final storage. B keeps the five files at each agreed interval. Both retain their original private receipts, the independently preserved digests and their own copy of the separately supplied reference list. Neither asks the history source to choose the reference.
* On **each intact station**, retain an index on separate local media while the source can still be checked. It lists lengths and digests in the original file order. The original archive receipt already commits to every entry. The index cannot supply a new trusted root. The reader recomputes that commitment even for a file now absent.
* An optional rescue needs access to **the surviving ordinary public trial responses**, on read-only copies in an isolated third room. Only proceed with both holders' consent for this local exercise. Never send any material to a website or post it in an issue. Retain originals and dissent separately. Keep names, readings, sign-in data, private messages, wallet files, personal data, credentials and keys out of these transfers. Never request a file by selected account.
* Explicitly record any missing or altered file. A present file with different bytes stops the exercise. Preserve that failure and both versions. Do not discard conflicts to manufacture an apparent gap. The service cannot learn a search term. The local reader sees the raw public trial history and the private selection.

## Run the commands

Use Node 24 on Linux in an isolated guest with no network. Use separate absolute real paths, owner-only directories (0700), private regular files (0600), a single writer and new output names. Start in this directory. Set `HEIGHTS`, `POINTS`, `LAST` and `ITINERARY` to the agreed comma-separated list, observer directory, final reference file and separately retained stop-list digest from [the mixed exercise](MIXED.md). In an actual exercise these are **not** supplied by the reader or computed from the salvage. Use each party's own names for their paths.

~~~bash
set -euo pipefail
umask 077
local_reader() { unshare -rn node joint-station.mjs "$1" "$HEIGHTS" "$POINTS" "$LAST" "$ITINERARY" "${@:2}"; }

# A, before loss
local_reader index-a "$A_ORIGINAL" "$A_RECEIPT" "$A_PIN" "$A_INDEX"
# B, separately, before loss
local_reader index-b "$B_ORIGINAL" "$B_RECEIPT" "$B_PIN" "$B_INDEX"
~~~

Stop both independent attempts and preserve their results before trying this optional cross-copy procedure. A surviving directory may lack individual files. B must retain all the original numbered directories, even an empty one. Never include the station secrets, challenge, logs or original private pages. Take the same plan and original pins into the separate room through independent channels.

~~~bash
pair=("$A_REMAINING" "$A_RECEIPT" "$A_PIN" "$A_INDEX"
      "$B_REMAINING" "$B_RECEIPT" "$B_PIN" "$B_INDEX")
local_reader survey "${pair[@]}"
# Only when the inventory permits an attempt. Stdin stays local.
local_reader page "${pair[@]}" "$NEW_PRIVATE_HTML" < "$LOCAL_SELECTION"
~~~

Survey status 3 indicates a gap. Status 2 indicates refusal. No selector is read by the survey. A survey with zero gaps only authorizes a local attempt. The command checks surviving bytes and both original commitments, reconstructs both layouts and compares the full results and every original stop **before** reading a spelling. It rechecks the files and private pins before saving the new page. The command writes no replacement archive, private balances to stdout or witness evidence. Never overwrite an earlier attempt.

* A missing interval of headers or receipts can come from the larger file. A missing whole column can come from the disjoint intervals. The reader handles reversed rows and JSON-RPC envelopes. It cannot assume a block was empty because no receipt survives.
* Earlier storage proofs must still be available at each original stop. Final storage cannot prove earlier ownership. If the same transfer is missing in both layouts, there is no Journal or balance. Use the explicitly [historical procedure](past-page.mjs) only when its own earlier evidence exists.
* The standalone page marks the result as joint in English and Japanese. Text and its original writer survive unavailable pictures. The recipient when the charge settled can be a different person from the current holder. Unverified parent links stay unlinked. A missing saved reference does not open a different post.

## Reproduce on invented history

~~~bash
unshare -rn node --test --test-concurrency=1 joint-recovery.test.mjs joint-disk.test.mjs \
  segment-view.test.mjs mixed-reader.test.mjs segments.test.mjs
~~~

26 December 2026. An in-memory JavaScript runner checked 18 reader, interval and modeled interaction groups. The additional CLI simulation ran 11 operations, including an unavailable survey and five refusals. Only two attempts read a local spelling. One was a different name without the required handoff. A shared gap was refused before selection. A fresh page was never overwritten.

The 17-block control restored 24 receipts, five account observations, two transfers, three posts in the whole history and two posts in the selected view. The final account held 75,900 trial CAW credit and 100 staked. The 27,600 lifetime direct, 13,400 lifetime reward and 8,000 pending fields are **not** extra spendable balances. The reCAW cost 4,000 with 2,000 credited to the name and 2,000 to the staking pool. The writer, holder when credited and final holder were three distinct addresses.

A separate in-memory run of the exhaustive test replayed all 125 ways of losing one file from each store. All 68 reconstructable pairs returned the same full private account view. All 57 other pairs stopped before asking for a name. These are combinations of losses on one example. They are neither 125 independent archives nor an estimate of recovery probability. Five further scenarios covered complementary losses, including multiple simultaneous losses. Native process, network isolation, filesystem durability, browser and external operator checks remain open. A matching private page is no evidence of who held an archive, when they obtained it, or whether the original builder was unavailable.
