# One name, three holders, no meeting

**Priority 1 · Independent funded recovery is on hold / not yet independently witnessed.** This optional lesson uses one operator, a made-up account and references from the same example. No collection, delivery, booking, restart, cutoff, enrollment or report is requested. The [single coordination notice](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) governs any change. Leave existing copies untouched.

## Try it privately

Use a clean disposable copy of the reviewed revision with Node 24. No package install, source server, wallet, network, selection prompt, Go or Python. Disconnect first if isolation matters. From the root run this exact command with no other flags or injected Node settings.

~~~sh
node --permission --allow-fs-read=. release/sepolia/replay/block-range/logbook/return-lab/one-name.mjs
~~~

Read the five rows as snapshots of the same fictional username. Compare blocks 11 → 12 and 15 → 16. The holder changes each time. Credit, stake, cumulative direct income, cumulative staking rewards and pending rewards travel unchanged across each transfer. An action in between can change them. At block 17 the name has 75,900 test units of credit **including** 8,000 pending, plus 100 staked. Never add the two earnings counters to credit.

The first holder wrote the post at block 8. The second held the name when someone else reCAWed it at block 15. The third holds it now. The writer stays the same.

### Who got the 4,000?

The reCAW cost the other name 4,000 test units. It sent 2,000 directly to the selected name and 2,000 to the pool. **In this example only**, all 2,000 from the pool also accrued to the selected name as pending stake rewards. Its credit went up by **4,000 in total**. Do not add the pending amount again.

| Block | What changed for the selected name | Credit after the block |
|---|---|---:|
| 12 | First transfer | 51,900 |
| 13 | Deposit 2,500 and pay 5,000 for a post | 49,400 |
| 14 | Withdraw 7,500 | 41,900 |
| 15 | Receive 2,000 directly and 2,000 in rewards | 45,900 |

Blocks 13 and 14 come from replaying receipts. The five storage checks do not include those two heights. From block 12 to 15 the net change was **−6,000**. Only the last step was **+4,000**. The stakes stayed in place for that step. This says nothing about personal profit, who signed or whether anyone could withdraw real funds. The fee rule remains open.

Two different holders can produce the same table. A fictional replacement history matched its own replacement references and showed the same numbers with a different final holder. Keeping even one of the earlier three references stopped that replacement. Never use this display as an identity check or take fresh references from the archive you are checking.

Require exit zero **and** the final line `END / FICTIONAL CHECK ONLY / ON HOLD` in the same run. A missing proof and a different reference must both be refused. An error, unexpected output or interruption is incomplete. Keep the first failure, even after a retry. Save completion cannot be inferred later from a set of files.

## What was actually read?

The compressed sample has 12 UTF-8 strings, in order. An observation, original receipt, proof inventory, five ordinary response streams, then four earlier proof groups at 11, 12, 15 and 16. The final proof is already in the ordinary files. The example reader bounds decompression and checks the uncompressed SHA-256 before parsing. The three retained digests are fixed in the example code. Shared software and this distribution supply all of them. **There is no independent trust here.**

The reader never calls the generator. It checks all names, receipts and historical proofs before selecting a local view. The private timeline keeps original references, chronological posts, holder periods, charges, credit recipients and historical balances. It marks transfers without two measured edges as unmeasured. Keep its contents local. Only the fixed example prints a summary. The lesson proves neither transaction association nor execution, real ownership, recoverability during an outage, finality or custody. Signing, real funds and public testnet remain off.

For a smaller offline copy, use the paths in `one-name.files` at the same revision, maintaining their relative layout. On a reviewed Git checkout this creates a new ZIP in a fresh folder. Use the **full** checkout for the optional tests.

~~~sh
p=release/sepolia/replay/block-range/logbook/return-lab
git archive --format=zip --output=one-name.zip HEAD -- $(cat "$p/one-name.files")
node --permission --allow-fs-read=. --test --test-isolation=none "$p/one-name.test.mjs"
~~~

The tests regenerate the uncompressed bytes with the public generator, check the numbers, withhold files and references, and compare two coherent histories that disagree about the last owner. The second history matches its own references. Each earlier digest, kept apart, stops the substitution. Obtaining all replacements together defeats this protection. A digest copied from the offered folder does not authenticate its origin.

## What would count later?

**Do not run the held exercise.** This checklist explains the distinction only. It does not change [the frozen procedure](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/d41d2e45282447b8243b7864f6cde68ff22af8af/release/sepolia/replay/block-range/logbook/WITNESS-DAY.md).

1. Two holders need independently controlled, complete ordinary archives already held before loss. In the separate 30-block unsigned rehearsal, each ordinary set has chain ID, blocks, receipts, program proofs and terminal storage proofs, plus storage paths at 20, 21, 23, 24, 27 and 28. Check every required account, program, path and reference against the agreed range, not just the file count. The 17-block sample cannot fill any gap. Two copies from one producer can only test separate possession.
2. Agree privately before collection on reviewed revisions, distinct control and shared dependencies, observation order, clock bounds, timing, safe contact and stops. Authenticate the outside reference apart from both archives and the builder. A separate witness must check through another route and observe both prior holdings, independent cold reopens, loss of builder and source access, a fresh challenge and the order of returns. Matching labels, files and endpoints cannot prove this.
3. Stop on unsafe contact, uncertain control, missed step, absent material, conflict, unconfirmed save or broken isolation. Keep each original and each independent answer before comparing. Never borrow a missing file, replace an earlier pin or switch to first use after a conflict. Record separately what was missing, what disagreed and what was never observed. A later retry cannot erase a stop.
4. For the optional **fictional software check only**, a private note can say “revision … / first incomplete step … / matched, missing, disputed or unobserved … / shared assumptions … / on hold, unwitnessed.” No public account or response is required. If useful and safe, a reviewer may share only the public revision and broad outcome in [#116](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116). A group summary requires everyone's consent to the exact text. Never post roles, names or hashes, assignment, timing, endpoints, contact details, paths, files, screenshots or logs. GitHub itself can identify a contributor.
