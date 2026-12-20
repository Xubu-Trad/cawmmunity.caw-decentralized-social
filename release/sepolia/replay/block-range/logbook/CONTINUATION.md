# After the handoff

[Issue 73](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73) raised two questions. Can a fresh reader recover activity by the new holder after a transfer? Can the reader avoid another round trip when only part of the pool reply survives?

The first exercise still reproduces [the original two-height result](results/gather.json). A second, opt-in fixture extends the events and independently constructed storage tables out to 14 blocks. These are two different invented histories. Their pins must never be mixed.

## What to check without trusting the reader

Each amount below is in whole trial units. Earnings include pending amounts. Credit already includes pending rewards. Adding either earnings column to credit again would overstate the balance.

| Height | Event | Wallet balance | Wallet counter in storage | First name credit | Second name credit | Total in vault | Posts |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 11 | Before handoff | 12,000 | 1 | 51,900 | 47,800 | 100,000 | 2 |
| 12 | Wallet takes the name | 12,000 | 1 | 51,900 | 47,800 | 100,000 | 2 |
| 13 | Deposit 2,500 and publish for 5,000 | 9,500 | 3 | 49,400 | 52,800 | 102,500 | 3 |
| 14 | Withdraw 7,500 | 17,000 | 4 | 41,900 | 52,800 | 95,000 | 3 |

The two stakes stay at 100 and 200. At 13 the first name realizes 5,400 previously pending. Its direct earnings of 1,600 stay with the name. The other name now has 5,000 pending. Every row conserves 112,000 across the designated wallet and vault. The wallet belongs to the new holder before the handoff. Its tokens do not move with the name.

At each height the original collector dies after two durable proofs. A different local source supplies the missing proofs. Both listeners and both receipt providers must be gone before choosing a name. The check restarts the reader for each of four independent directory orderings per name, verifies both writers, epochs, bodies, block positions, amounts and progress cursors, and compares the receipt ledger against proofs and complete synthetic tables.

There are 11 negative private reads per height. Withhold each of two storage directories, each of two receipt directories and one combination for each of two names, then try an unregistered name with complete data. Each attempt must exit 2 with empty stdout and an INCOMPLETE diagnostic. The existing four aggregate refusals per height still run.

## Reproduce from the repository root

Use [the pinned Python EELS environment](../eels/README.md), Node 24.20 and Go 1.27.5. Set CAW_EELS_SOURCE and CAW_EELS_PYTHON as there. Use a fresh private directory and loopback only. The replay itself requires no internet connection. Keep generated records private when applying the ordinary reader to a real archive.

```bash
set -euo pipefail
umask 077
d=release/sepolia/replay/block-range
l="$d/logbook"
work=$(mktemp -d)
boot='import sys,runpy;sys.path.insert(0,sys.argv.pop(1));sys.argv=sys.argv[1:];runpy.run_path(sys.argv[0],run_name="__main__")'
"$CAW_EELS_PYTHON" -I -B -c "$boot" "$CAW_EELS_SOURCE" "$l/invented.py" "$work/basic"
diff -qr "$l/example" "$work/basic"
"$CAW_EELS_PYTHON" -I -B -c "$boot" "$CAW_EELS_SOURCE" "$l/invented.py" "$work/later" --extended
(cd release/sepolia/replay/geth && go build -mod=readonly -o "$work/ordinary" ../block-range/state/testdata/ordinary.go)
node --test --test-concurrency=1 "$d"/state/*.test.mjs "$l"/*.test.mjs
node "$l/gather-check.mjs" "$work/ordinary" > "$work/basic.json"
cmp "$l/results/gather.json" "$work/basic.json"
node "$l/gather-check.mjs" "$work/ordinary" --extended "$work/later" > "$work/result.json"
cmp "$l/results/continuation.json" "$work/result.json"
sha256sum "$work/result.json"
```

[Two runs](results/continuation.json) with freshly generated inputs agreed on SHA-256 `3c39cac0eb61722dd0ed968bfa1fd575f601f290f31324c69b05037f368cb13b`.

## Fewer exchanges after a partial answer

The eight-key opening has the member index fifth, total stake seventh and depth eighth. The first six therefore omit total stake and depth. After a positive stake has been proved, both can be requested together. If the only missing keys are the index and depth, those also travel together. A partial second answer requires only the remaining key. The order of outgoing keys is unchanged. With no stake proof at all the default still requests the six essential keys first. With proved zero stake it avoids obtaining unneeded metadata.

[The opening tests](../state/opening.test.mjs) cover both kinds of partial answer, both names at two heights, packed and raw inputs and both request modes. Full proof verification remains mandatory. A repair plan by itself is never a balance.

## Limits and invitation

The wallet storage counter comes from a proved slot. There is no independent event for that counter. No transaction signature, sender identity, authenticated public checkpoint, economic decision, funded deployment or external custody is established. A local second source still shares an operator. Independent operation on the original funded history remains **NOT RUN**. Please report only aggregate counts, unexpected behavior and tool versions when repeating the run. Do not attach private paths, raw archives, queries, keys or account exports.
