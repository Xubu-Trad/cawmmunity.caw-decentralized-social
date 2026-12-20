# Recover social activity from the same archive as the account

A public name can change hands. An older post keeps its original writer. Income on a new interaction can go to the account under its new holder. A reader must show those separately.

[The offline reader](activity.mjs) reconstructs posts, likes, reCAWs, follows and incoming activity from the authenticated [receipt inventory](README.md). Rebuild from scratch after a history change. No API, login, database, index snapshot, transaction bodies or provider search is used. This is a private local view of public actions. It has no write path or private messages.

For a second implementation, [repeat the offline read in Python](../eels/ACTIVITY.md). It derives shares immediately and compares them to the JavaScript reader at each tested point. A saved reading position resets if ownership or the earlier branch changes. Account history stays intact.

## Try the invented exercise

Use Node 24 and Bash from a clean checkout. These example names and texts are invented. A private query uses standard input. Do not log real names or selections. Use separate trusted end and program pins for any real trial.

~~~bash
set -eu
d=release/sepolia/replay/block-range/logbook
pins="$d/example/pins.json"
tip=$(node -p 'require("./"+process.argv[1]).tip' "$pins")
binding=$(node -p 'require("./"+process.argv[1]).binding' "$pins")
files=("$d/example/blocks.ndjson" "$d/example/receipts.ndjson" "$d/example/proofs.ndjson")
view() { node "$d/activity.mjs" "$1" "$2" 12 "$tip" "$binding" "${files[@]}"; }
view summary 12
printf '%s\n' mist | view activity 11
printf '%s\n' mist | view activity 12
printf '%s\n' '@fern' | view find 12
printf '%s\n' '灯' | view find 12
printf '%s\n' 'باغ' | view find 12
node --test "$d/activity.test.mjs"
~~~

Compare the [summary](results/activity-example.json). The holder of mist changes at 12. The like is older. It still records the earlier recipient and the previous writer. The later holder can see the public history. `activity` shows incoming and outgoing actions, followers, following, amounts in base units and one copy of each related post. `find` searches original publications. Use a complete handle, a complete hashtag or part of the text. Unicode normalization applies only to matching. The committed body remains byte-for-byte recoverable. Names are looked up by their hash. The reader cannot enumerate unknown plaintext handles.

Use `save` with one post ID on standard input to obtain a small local reference in `localResult`. Keep that value privately and send it to `open` via standard input. Nothing is written by the reader. The reference binds the program identities, exact publication block hash and post ID. If the publication block is gone, `available` is false even when another branch reused its ID. A later transfer alone leaves the original reference usable. Treat all results as untrusted text, never markup. The tool returns no partial activity on a failed check.

## What the funded trials show

The [two stopped-source rehearsals](RETENTION.md) have different view digests and the same [social totals](results/activity-trials.json). In **each** trial the control checked 11 historical heights, 21 account observations and 23 post observations including repeats. There were two distinct accounts and three original posts. Both reverted receipts were excluded. Incoming records matched outgoing records. The follower and following views agreed.

A like and a reCAW on an old post charged 6,000 test CAW together. Of this, 3,600 was direct income to the name in its new epoch. The other 2,400 was allocated to the staking pool. In this particular trial the name also earned that full pool share. We compared both changes to the recipient’s lifetime totals. **Do not count either total twice.** A different set of eligible stakes could produce a different share. The [trial rules](ledger.mjs) are experimental and settle no disputed economic rules.

With held data, run after the [interrupted recovery](RETENTION.md) to verify the read against previous execution results. `REFERENCE` is the local Python run, `TRIAL` is first or second, and `files` now names the reopened trial files. Only aggregates should leave the local environment.

~~~bash
node "$d/activity.mjs" summary 170 170 "$TIP" "$BINDING" "${files[@]}"
node "$d/activity-check.mjs" "$TIP" "$BINDING" "$REFERENCE" \
  "$d/../eels/results/$TRIAL.json" "${files[@]}"
~~~

The tests include duplicate records, missing and altered receipts, multiple actions in a block, held names changing owners, multiple scripts, a changed publication branch and a later fork retaining the same publication. These checks do not choose a canonical chain. The caller must authenticate the selected history separately. A holder in this view is the holder recorded when an action applied. Receipts alone do not establish who submitted a transaction, public finality, separate archive custody or signing authority.
