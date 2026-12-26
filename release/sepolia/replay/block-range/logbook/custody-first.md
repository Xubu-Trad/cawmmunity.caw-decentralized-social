# Can each holder recover before seeing the other answer?

[Run one role with only its own files visible](custody-room.md) · Optional Linux procedure for fresh rounds.

**Optional review exercise. Independent operation NOT RUN. Public release blocked.** Do not restart a completed rehearsal just to adopt this step. For a new attempt, agree on one exact revision before collection. This adds a private comparison between the original challenge and the original review. It never gates [standalone recovery](custody-witness.md#one-surviving-reader).

A holder could otherwise wait to see the other answer before recording a result. Here each holder first opens their own inventory, rebuilds the book with the separate earlier backup digest and calculates their own answer. They commit privately to both outputs using fresh random masking bytes. The witness keeps both commitments before anyone exchanges answers. Each holder reopens their own archive and checks the very same ordered pair before releasing their reply. The witness can later compare both commitments against the normal reciprocal reports without receiving the book, the name or the posts.

## Limits and prerequisites

- Use the [normal procedure](custody-witness.md) with A on record streams and B on the directory. Use separate trusted, offline Linux environments with Node 24.20 or compatible. Assume private processes, no other writers and trusted parent directories. Keep all files and commands private. Disable tracing, history and terminal logging. Use fresh 0700 directories, 0600 files and `umask 077`. Keep the earlier pins separately from the laptop or directory being tested.
- A and B must each have obtained ordinary responses, reference material through a separate trust path, the earlier inventory card and their own `BACKUP` before the outage. The witness must already know how to authenticate the two holders and compare pins with each of them independently. Never take a pin from the file it is meant to check. If either person shares an upstream, observer, source or storage operator, record the overlap.
- Use `example-paths` for public practice. The older `trial-legacy-zero` data remain practice only. Only `trial-paths` is eligible for observed use here. The split body/receipt procedure uses a different output and is excluded. No new network access, private key, signature, wallet or transaction is needed.
- Use the original restart, timing, outage and independent review requirements. Confirm no builder service, mirror, mounted builder copy or fallback is accessible. Do not infer an outage from these files. If any part is missing, keep the refusal or an INCOMPLETE record.

## After the witness issues the challenge

Run the original instructions through [issue](custody-witness.md). Use the issue record digest `ISSUED` and challenge `Q` supplied by the witness on the agreed private channel. **Pause before exchanging replies.** Each holder keeps their existing variables, including the `evidence` array from [intake](custody-intake.md), and runs from this directory in Bash.

~~~bash
set -euo pipefail
set +x
umask 077
FIRST="$NOTES/before-exchange"
mkdir -m 700 "$FIRST"
mine=("$Q" "$REV" "$BACKUP" "$SIDE" "$KIND" "$MODE" "$ROUND" "$FP" "$ROOT" "${evidence[@]}")
node custody-first.mjs hold "$FIRST" "$ISSUED" "${mine[@]}" > "$NOTES/$SIDE-first.json"
~~~

Send only the resulting `a-first.json` or `b-first.json` privately to the witness. Keep `blind.json` and `local.json` in your private directory. No name or account is selected by a remote service. The holder derives the only transferred token from the verified transfer record. Its pre-transfer author, epoch, five positive balances and post references must survive the handoff. The check also reconciles both accounts, circulating supply, escrow, active stake, credited income, posts and the two sides of each social action. Pending amounts are already part of credit. Earnings are cumulative. Adding either to spendable credit again would overcount it.

If interrupted before exchange, rerun the same hold command with the original directory and pins. Compare with any first copy you sent. If either the mask or its earlier sealed record is lost after commitment, stop. Preserve that attempt and agree on a fresh round. Never regenerate a missing original pin.

## The witness records the pair

Copy the two small holder files unchanged into `LOG`. Keep this log private. Retain the existing witness records exactly. The observer supplies the actual uncertainty bound `ERR` in milliseconds. A bound touching the challenge interval is insufficient. Use the helper `field` from the original procedure.

~~~bash
node custody-first.mjs freeze "$LOG" "$ISSUED" "$ERR" > "$NOTES/pair-receipt.json"
PAIR=$(field pairPin < "$NOTES/pair-receipt.json")
~~~

Retain the exact pair digest away from the log. Send the exact bytes of `$LOG/frozen.json` to both holders. Each saves that file as `$FIRST/frozen.json` and compares the digest `PAIR` over a separate authenticated channel with **both** other people. A and B must agree on one pair before releasing anything. No comparing just the first few digits. A disagreement stops the round.

## Exchange and reopen

Each holder uses the saved pair digest, never one recalculated from their incoming copy. The release step reads the original inventory, backup and archive again. It emits only the existing private challenge answer after the holder finds their original commitment in the agreed pair.

~~~bash
MY_REPLY=$(node custody-first.mjs release "$FIRST" "$ISSUED" "$PAIR" "${mine[@]}" | field response)
~~~

Exchange replies privately. Set `PEER_REPLY` to the other answer, use the original check and restore instructions and then run the following on each holder's machine. Do not display the recovered account in a shared terminal.

~~~bash
action report "${evidence[@]}" "$REV" "$Q" "$PEER_REPLY" > "$FIRST/outcome.json"
node custody-first.mjs open "$FIRST" "$ISSUED" "$PAIR" "${mine[@]}" > "$NOTES/$SIDE-opening.json"
~~~

Use the two private `outcome.json` files for the usual [witness review](custody-witness.md). Send the opening files only to the witness, who stores them in `LOG` under their original names. The witness saves the normal `FINAL` digest independently, then runs the check again.

~~~bash
node custody-first.mjs audit "$LOG" "$ISSUED" "$PAIR" "$FINAL"
~~~

The issue, freeze and review intervals must be strictly disjoint in that order. The original five-record audit remains mandatory. A missing opening, a swapped role, a different body, an altered balance or a changed result fails the comparison. A withheld opening leaves a holder able to recover their own copy.

## What to retain

Report only revision, scope, software, independently controlled roles, count totals, any shared infrastructure and the first failed step in [#73](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73). The [source and witness request](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) is still open. No private digests, openings, account details, raw records, names, URLs, timestamps or command lines in public.

This is a consistency check. A party that can see both answers early, a dishonest clock or colluding operators can still make matching records. A matching audit cannot prove independent custody, exclusive possession, identity, a restart, an outage, the timing of private communications, public finality or signing control. It also cannot ratify the fee rules.

## Reproduce

~~~bash
node --test custody-first.test.mjs
node --test custody-first-linux.test.mjs
~~~

The first command rebuilds all 12 publicly invented headers and 17 receipts, compares four program paths and both sets of storage proofs, then checks the two full accounts and two posts against ordinary reciprocal recovery. The second imports both formats from those same responses, moves the source aside, withholds and restores earlier evidence, and exercises the holder and witness commands. Both use a single operator and invented times. See [results and limits](custody-first.local.json).
