# Keep a practice history if the website goes away

Choose **Export history** in the [practice wallet](https://cawmmunity.tech/#wallet) before reloading the page. Keep the file private. It contains fictional wallet actions and any text typed into the practice feed. The Journal and ChatGPT profile are separate. No browser export contains keys or establishes ownership. Someone can write another valid simulation or remove a suffix. The reader cannot authenticate the author or prove completeness.

Save [reader.py](reader.py) as well. It uses only Python 3.10 or later and does not need the domain, a hosting account, a database, a node, the browser source or an installation service. It reads one bounded, compact UTF-8 export on standard input. Do not use private keys, wallet backups or files with real credentials.

## Check a local export

In a private directory on your own machine, run the following with the saved reader and your export. The first command prints only counts and trial status. The second produces a full statement with names and text in a fresh file. Keep it local. Open the JSON as data in a text editor.

```bash
set -euo pipefail
umask 077
python3 -I -B reader.py --check < caw-practice.json
out=$(mktemp -d)
python3 -I -B reader.py --statement < caw-practice.json > "$out/statement.json"
printf '%s\n' "$out/statement.json"
```

Invalid input must exit 2 without a statement. Treat any failed command as incomplete. Preserve your original action file. The statement is for reading only. **Recover history** accepts the original file only.

Every balance and fee is an integer string in units of 10⁻¹⁸ tCAW. Credit already includes pending distributions. Add stake to credit when checking total holdings, never historical earnings. The registration quote is recorded separately. It has no burn destination. A transfer changes the name's holder and epoch. Its posts retain the historical writer, and its existing earnings stay attached to the name. Personal balances stay in their own wallets.

## Check the two calculations

The browser defers allocation using a weighted tree. The Python reader scans the ordered stakers and immediately allocates each fee using cumulative sums. It tracks fractional remainders separately, resets them when the underlying weights change and checks conservation after every action. Neither program imports computed balances. They follow the same provisional registration, stake, rounding, exclusion and action rules. Agreement does not settle the [open specification questions](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/34deddb490b56af130dfde80c7fdd796b68f24c8/release/sepolia/review/comparison).

From the repository root with Node 24 and Python, run the following. It uses invented, repeatable inputs only. No file paths or original action data are needed.

```bash
set -euo pipefail
r=sites/common-room/offline
w=$(mktemp -d)
python3 -I -B "$r/compare.py" > "$w/counts.json"
cmp "$w/counts.json" "$r/comparison.json"
```

[Results](comparison.json) cover the nine-stage three-name example at each of its 19 actions, all registration tiers, 21 full-length exercises with intermediate checkpoints, changed owners, partial and complete unstaking, reordering, fractional rewards, stale epochs, malformed data and self-payments. Each complete run ends at 360 actions and includes 3 to 64 names. Accepted states matched across all fields, including posts and activity. Both calculations refused 99 invalid histories. Nine separate invalid command-line inputs produced no account output. An additional repeat with socket creation denied matched the first aggregate. The normal Python test environment attempted local name-service cache lookups. No internet access is needed.

This is a second implementation of the **practice** rules. It never reads or authenticates a blockchain. For actual receipt and storage proof work, see [the separate funded recovery experiment](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/aca7d91937bb1b79124c09d9805867dc8c9cc7b7/release/sepolia/replay/block-range/logbook/ADOPTION.md). Independent operator custody and a public release remain open.
