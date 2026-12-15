# Where does a payment go after a username changes hands?

**Decision evidence for Q01–09. All questions remain open.** No change to any contract, price, deployment, browser or [source passage](../../sources/primary/manifesto-pinned.md). The starting point is the [#82 review](../../release/sepolia/pilot/REPORT.md) at `33f64c8aff428106cf64d8d8c50bf042dec5d27e`. Keep the [decision register](../../release/sepolia/pilot/decisions.mjs) and [proposal comparisons](../../release/sepolia/continuity/decisions/reconcile.mjs) in view. These tests describe consequences. They confer no approval.

## Follow a single post

The author publishes as @redstart. Someone follows the name. Then the author gives the name away with its available credit, stake and follow relationship. The first writer remains in the post record. @blackcap pays for a like and a reCAW after the handoff. The payer owns another staked name and neither payer stake qualifies. @redstart holds one quarter of the eligible weight and the other staker holds three quarters. Amounts below are whole test tokens. The historical counters are included in the balance, never an extra withdrawal.

| Local action in order | Cost | Direct to name | Staking reward to same name | Other eligible name | First writer's separate wallet |
| --- | ---: | ---: | ---: | ---: | ---: |
| Publish | 5,000 | 0 | 0 | 5,000 | 0 |
| Follow before handoff | 30,000 | 24,000 | 1,500 | 4,500 | 0 |
| Like after handoff | 2,000 | 1,600 | 100 | 300 | 0 |
| reCAW after handoff | 4,000 | 2,000 | 500 | 1,500 | 0 |

The successor can withdraw exactly 124,700 after unstaking. That is the starting 100,000 less 5,000 plus 25,500, 1,700 and 2,500. The historical totals of 27,600 and 2,100 remain when the balance reaches zero. The old owner cannot withdraw. A new ownership epoch on either side preserves the follow. Repeating the follow, like or reCAW after the paying name also changes hands fails without a second charge. No purchase price or DM history is involved.

### What if the first writer were the intended payee?

The following alternatives are **arithmetic only**. Each row uses the same debit and eligible weights. The trial above credits the username. The two numbers in each cell refer to the like and reCAW respectively.

| Alternative | Current name | Original wallet | Other stake |
| --- | ---: | ---: | ---: |
| Full amount to name | 2,000 / 4,000 | 0 / 0 | 0 / 0 |
| Appendix split, direct amount to original wallet | 100 / 500 | 1,600 / 2,000 | 300 / 1,500 |
| Full amount to original wallet | 0 / 0 | 2,000 / 4,000 | 0 / 0 |

Lines 40–47, 52–58, 117–119 and 137–140 leave material differences between an account, an original writer and a staking pool. For Q05 and Q06 decide **both** where the direct amount goes and whether the appendix split governs. Preserve the current split only for disclosed comparison until these are settled. For Q07 explain that the relationship belongs to the names. Show the exact current recipient and epoch before consent. Do not charge again for an existing relationship. A historical writer may be a contract address with no accessible withdrawal path. Redirecting payments to that address could strand value.

## Other decisions

- **Q01** · Line 36 names literal zero. The historical mainnet CAW code rejects both tested zero routes in a generated state. Depositing into `0xdEAD000000000000000042069420694206942069` credits that address, changes no supply and establishes no proof that it can never spend. The local test token has a different runtime. Both reject the two paths in these fixtures. A supply reduction is a separate hypothetical operation. Keep literal zero as the unresolved requirement. Explicitly review any pilot exception, with no automatic carry into a permanent deployment.
- **Q02** · The table on lines 128–135 gives eight prices and a plateau at eight, unlike the broad statement on line 37. All eight, 9, 63, 64 and 65 are checked against the local registry. The browser agrees through 64 and rejects a one-unit error in either direction. One smallest unit of excess allowance persists after a successful purchase until revoked. Use the exact quote. A short allowance or duplicate purchase leaves ownership unchanged.
- **Q03** · The 65-character ASCII name registered and the current browser refused it. A buyer using another client could be unable to reach the account here. Choose a documented interoperable bound or extend every reader and recovery path before relying on this. The 65-character result does not demonstrate unlimited length. Two buyers cannot acquire the same name. Empty input, capitals, a Cyrillic lookalike, a full-width digit, whitespace, a joiner, punctuation and an emoji fail. Keep the original lowercase ASCII rule on line 38.
- **Q04** · A first post fails without another eligible stake. An unstaked name can withdraw and can post when somebody else stakes. With no eligible pool even the direct portion of a like or reCAW stays unspent. Show the prerequisite and preserve the draft before requesting approval. Deferral would need explicit rules for beneficiaries, time, rounding, refunds and unclaimed money. No deferred pot or new fee recipient is implemented.
- **Q08** · All staked names of the paying address are excluded. Transferring one to a second address makes it eligible. Different addresses do not demonstrate different people. An incomplete, repeated, unsorted, foreign or outdated ownership list fails. At 1:2 weights a change of order can move one smallest unit at the first post. The cumulative split after three stable posts is exactly 5,000 and 10,000, including when the first staker withdraws one smallest unit between posts. In the tested three-leaf arrangement temporarily removing a payer stake resets carry. That moves two smallest units from the first beneficiary to the other over three posts. No value goes missing. Review the effect of ordering and weight changes before describing the rule as fair.
- **Q09** · Line 32 and lines 146–150 need a consistent client rule. Trial text accepts 1–420 Unicode scalar values and up to 1,680 bytes. A joined emoji or decomposed accent can use several places. The text and link bytes survive exactly, and precomposed and decomposed strings produce distinct requests. A URL occupies its full length. Offer any shortening as a user choice **before** review and show the bytes to authorize. No automatic rewriting, shortening service or remote fetch is used.

## Reproduce

Use Node 24.20.0, Go 1.27.5 with the pinned dependencies cached and Anvil 1.5.1 in Linux. Follow [the pilot build instructions](../../release/sepolia/pilot/RUN.md#2-build-from-source) to produce the exact four artifacts. Compare the pilot package itself in a separate clean checkout of #82. The experiment checkout adds only this directory. From its root run the following with `work` pointing at the private output folder.

~~~sh
set -eu
r=release/sepolia
x=experiments/fee-paths
sha256sum "$work/four.json" "$r/pilot/results/asset.json"
node --test "$r/pilot/asset.test.mjs" "$x/compare.test.mjs"
node "$x/rehearse.mjs" "$work/four.json" >"$work/fee-paths.json"
cmp "$x/expected.json" "$work/fee-paths.json"
sha256sum "$work/fee-paths.json"
~~~

- Four artifacts · `7b4032920e82582ff5d5e5cf5957e4f9ead8396e96101a94d823b900efd59bb7`
- Prior CAW observation · `70124ff1ac948e28c12d6f7e44f2557c4d9200e195946500daf34835bd555c5b`
- [Normalized result](expected.json) · `9fe1c821590a17bfc2f6ebdb0408b7aada116d6b49f3918a4874f47a015cbc3d`

The runner rechecks the original bytecode sample at Ethereum block 26,632,656 against two signed updates conditional on the recorded historical root. It runs that code separately in Geth on generated balances. No fresh external trust anchor has been established. It then checks the different TestCaw, registration and ledger artifacts on two disposable loopback Anvil processes, with the local chain ID required by the test token. The second process has no accounts. Each raw local transaction is replayed with the same timestamp, then block and receipt commitments are compared. The 164 operations include setups, 47 mined refusals and rolled-back scenarios. These are local branches, not a single public chain. Browser prices, scalars and summaries use the original unsigned encoder with fixed fixture fields. There is no funded browser signature, real wallet or public network transaction. No raw transaction, actor material or real endpoint goes into the result.

Independent reproduction, alternate implementation of the whole scenario, resolution of Q01–09 and any funded pilot approval remain outstanding.
