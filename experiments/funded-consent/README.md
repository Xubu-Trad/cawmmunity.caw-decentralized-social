# What does transferring a funded name deliver?

**Local experiment · Q10 open · no deployment path.** See the [unchanged transfer baseline](../../release/sepolia/pilot/results/handoff.json), [reviewed trial rules](../../release/sepolia/pilot/RULES.md) and [independent feedback](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7724767184). Parent `33f64c8aff428106cf64d8d8c50bf042dec5d27e` is unchanged.

A review at 79,900 available plus 100 staked showed 80,000 tCAW. The same ordinary transfer delivered withdrawable totals of 80,000, 85,000, 76,000, 80,000, 80,000 and 80,000 across the original six branches. These observations do not bound the amount. Even equal totals can conceal a different principal or different historical counters. Only available credit plus stake is counted. Credit already includes accrued claimable rewards. The separate wallet is outside the account.

## Decision options

| Route | What it promises | Price of that choice |
|---|---|---|
| Ordinary ERC-721 transfer, gift or approved operator | Account control passes at execution. Existing name approvals can exercise that right. | No recipient acceptance or delivery bounds. Say this before giving an approval as well as before moving the name. A warning cannot enforce a balance. |
| Recipient floor only | Blocks short delivery. The observed withdrawal down to 76,000 fails. | An unexpected reward could leave the seller delivering 85,000. |
| Sender cap only | Blocks that increase. | Can leave the recipient with 76,000. |
| Both parties bind only the total | Constrains the sum. | A shift between credit and stake can still pass. |
| Separate inclusive credit, principal and total intervals | Constrains each number. At the chosen bounds, 76,000 and 85,000 can be allowed deliberately. | Narrow bounds can delay a transfer after a legitimate action. Historical counters can still vary. |
| Exact components with historical commitment | Both parties agree to the same component values and counters. A reward, withdrawal, composition change or net-zero history change can invalidate the terms. | Cheap unsolicited rewards can make an exact quote stale. A fresh agreement or wider range is needed. |
| Negotiated sale | A positive fixed tCAW price moves directly from buyer to seller within the delivery transaction. | Requires the exact token allowance and a per-name transfer approval. No fair-price claim. The submitter still pays network gas. |

**Recommendation for review.** Preserve ordinary ownership and explicit execution-time warnings. Offer a separate mutually authorized settlement path only if the community accepts its limits. Use a visible zero price for an accepted gift. Never describe a generic approval as a protected sale. A one-sided protection must be visible to both parties. No sale rule, marketplace mandate or change to Q10 follows from the manifesto source alone.

## Experiment

[LocalConsent.sol](LocalConsent.sol) uses two EIP-712 signatures over identical terms, including chain, helper contract, ledger, registry, currency, token ID, parties, epoch, price in base units, ranges, optional earnings commitment, time window and salt. A zero earnings commitment explicitly leaves historical counters free. Both endpoints of the at most 600 second interval are included. Anyone may submit. Either party can cancel before settlement. Competing orders are decided by execution order. A mined cancellation cannot reverse an earlier final transfer. No admin, fee extraction, custody contract, order book, matcher or off-chain approval service participates.

The helper checks the owner and the per-name approval, measures both accounts, makes a direct payment if the price is positive, and checks owner, epoch, components and delivery after the NFT moves. A later revert unwinds payment, allowances and settlement state. Each successful recipient actually unstakes and withdraws the full linked balance. The experiment uses a 700 tCAW price as a fixture only. Amounts in [results.json](results.json) are integers in 10⁻¹⁸ units. The result intentionally omits gas from random-address transactions.

Of 38 checks, 36 exercise the original name contracts. The other two deliberately substitute [a delivery double](Declined.sol) after real local test-token payment to exercise a refused delivery and changed credit. Neither double establishes behavior by a live receiver. Rejections compare the selected ownership, balance, approval and order fields before and after a mined revert. The harness verifies sender recovery, raw transaction hash, transaction trie root, receipt trie root and the absence of logs for reverts. See [simulate.mjs](simulate.mjs) for the exact assertions. They are bounded checks on one local client.

### Limits requiring a decision

- The helper is strictly for the pinned synthetic Anvil genesis. The original test asset requires numeric chain ID 11155111. The harness creates a new local process with throwaway accounts, no fork and no connection option. No production wallet should touch it.
- Both parties are regular signing accounts. Contract recipients, smart accounts, delegated code and the post-quantum wallet adapter have no demonstrated path here. The latter cannot express the required per-name approval through its current action set. This is not a recommended replacement for those clients.
- An existing ERC-721 operator or the owner can still move the name directly, bypassing this helper. No protection extends to a side agreement, price paid in advance, ordinary gift or a different marketplace. Cancel terms, revoke approvals and verify the epoch separately. A rejected settlement does not reimburse the submitter’s gas.
- An explicit sale path in an eventual release needs independent interoperability, economic, accounting, user-consent, failed-delivery and authority review. The helper is outside the four-runtime package and never routed from the browser. If integrated, review a new exact package.

## Repeat with no personal wallet

Build `four.json` with the locked dependencies and verifier revision in [reproduction steps 1–2](../../release/sepolia/pilot/RUN.md) at the pinned parent. Check the SHA-256 `7b4032920e82582ff5d5e5cf5957e4f9ead8396e96101a94d823b900efd59bb7`. At this experiment revision use Node 24.20.0, Anvil 1.5.1-stable and the same dependency locks. Run from the repository root with `work` set to an isolated directory containing that artifact.

~~~sh
set -eu
node release/sepolia/pilot/handoff.mjs "$work/four.json" > "$work/original.json"
cmp "$work/original.json" release/sepolia/pilot/results/handoff.json
for i in 1 2; do
  node experiments/funded-consent/simulate.mjs "$work/four.json" > "$work/terms-$i.json"
  cmp "$work/terms-$i.json" experiments/funded-consent/results.json
done
~~~

Both fresh final runs gave SHA-256 `bf8fe9cfc9f495c8d56a2bc1987e722b03c34d74db9fcd81bd6e94880fba4239`. Eight accepted scenarios and thirty refusals include terms exercised at their deadline and a mined rejection one second later. The first version only checked the precise later timestamp at simulation. This version also asserts the actual rejection block time. Independent reproduction of the new helper is pending.
