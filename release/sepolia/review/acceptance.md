# Three-party Sepolia acceptance exercise

**NOT RUN · 0/12 public checks · Host replacement NOT RUN**

This is a proposed exercise for [funded account rules v1](rules-v1.md). The [candidate](../candidate.json) remains blocked. No participant has been assigned. Existing [local results](../funded-rehearsal.md) and [unrelated Sepolia block samples](../replay/FINALIZED.md) earn no checks here.

## Before a public run

- From a clean checkout preserve LF line endings, record `git rev-parse HEAD` and follow the [locked setup](../README.md#reproduce-the-funded-candidate). Run `node release/sepolia/check.mjs` and `node release/sepolia/funded-build.mjs "$verifier_dir"`. Keep any mismatch. Never regenerate the expected files during reproduction. The first command currently reports a blocked public release.
- Separately review the draft, deployment plan, build outputs and control paths. Under the [staged evidence checks](stage-gate.mjs), record the candidate review first. Only a separately authorized deployment can supply pilot evidence. The remaining steps require an independently checked pilot and a working client on that deployment.
- Recruit three consenting people with independent devices, environments and fresh **test-only** wallets A, B and C. Include mobile and desktop. Record which device performs each step. Repeat with fresh identities and reversed device roles to cover sending and receiving on both sizes. Use only non-sensitive public text. Never publish keys, cookies, private messages or unspent authorizations.

## Public checklist

For every row keep a dated result, independent observer, client revision, package SHA-256 and evidence location. For each transaction preserve chain ID, transaction hash, finalized block number and hash, index, status, logs, before/after proofs, expected and actual raw-unit deltas, gas paid and payer. Keep failures. Mark **INCOMPLETE** for missing proofs, competing activity that cannot be reconciled or unsupported client paths.

1. **Verify deployment.** Obtain the pilot record and trusted starting checkpoint independently. Follow the [deployment comparison](../observer/deployment.md) with separate providers. Check creation transactions, addresses, runtime bytes including immutables, dependency wiring, public key commitments and chain 11155111 against the reviewed inputs. Record the checkpoint source and ancestry. Provider agreement alone cannot establish finality.
2. **Register.** Each participant obtains test gas or identifies the relay paying it. Claim one tCAW grant per fresh caller. Fund the actual signing wallets if claimants differ. Choose three unique lower-case alphanumeric names at least eight characters long. Record IDs, owners, epochs, price and exact 1,000,000 tCAW debit and sink credit each. Check unchanged supply.
3. **Fund.** Deposit 80,000 per name and stake 100 each in A, B, C order. Check 79,900 credit per name, 300 total stake and 240,000 total vault assets for a fresh pool.
4. **Publish.** Each name posts once in A, B, C order. Verify the canonical text, original writer, owner epoch and post ID. Save B's post ID. Reload on the other device and compare.
5. **React.** A follows B, likes B's original post and reCAWs it. Before each signature verify target, current epoch, cost, distribution, gas responsibility and expiry. Compare the mined action and app display with the signed intent.
6. **Reconcile.** Independently compute every distribution in execution order. Check both lifetime counters against history and compare spendable credit, stake and vault backing with the table below.
7. **Transfer.** B transfers its funded NFT to C. Confirm the owner and epoch changed, B's post still attributes the original writer, and credit, stake, history and social references remain on B's name. C's first name keeps its own balance.
8. **Check former control.** Have the previous holder attempt a paid action and withdrawal on B's name using its own disposable account. Record rejection and unchanged name state. Separate a UI refusal or simulation from an actual failed receipt. A rejected on-chain transaction can still cost gas.
9. **Earn after handoff.** A publishes again. B's name earns its stake share under C's control. Verify the old wallet received none of it.
10. **Exit.** C unstakes 100 from B's name, then withdraws all that name's credit to the current owner wallet. Verify its token increase, zero remaining credit and stake for B's name and unchanged lifetime totals. Verify continued access to A and C's own names.
11. **Reproduce independently.** Use [execution replay](../replay/FINALIZED.md) and [state proofs](../observer/STATE.md). Verify the signed transaction, block inclusion, receipt status, event emitter and transaction-specific changes against authenticated roots. For other writes in the same block require intermediate replay. A block-end difference is insufficient. Report any block outside verifier coverage.
12. **Recover.** From a clean install with no local index, reconstruct names, post history, social links, ownership epochs and the final balances from independent public records through the same finalized hash. Compare with both clients and repeat the host exercise below.

### Expected results for an isolated run

These figures are **predictions** in whole tCAW. Multiply by 10¹⁸ for raw units. Assume an initially empty ledger, exactly three equal stakes, no donations and no other activity affecting the calculation. A public pool is open to others. Record the starting state and replay all intervening changes if these assumptions fail. Never exclude another staker to fit this table.

| After | A credit | B name credit | C original credit | Total stake | Vault |
|---|---:|---:|---:|---:|---:|
| Deposit and stake | 79,900 | 79,900 | 79,900 | 300 | 240,000 |
| Three posts | 79,900 | 79,900 | 79,900 | 300 | 240,000 |
| A follows B | 49,900 | 106,900 | 82,900 | 300 | 240,000 |
| A likes B's post | 47,900 | 108,700 | 83,100 | 300 | 240,000 |
| A reCAWs B's post | 43,900 | 111,700 | 84,100 | 300 | 240,000 |
| B transfers to C | 43,900 | 111,700 | 84,100 | 300 | 240,000 |
| A posts again | 38,900 | 114,200 | 86,600 | 300 | 240,000 |
| C unstakes B | 38,900 | 114,300 | 86,600 | 200 | 240,000 |
| C withdraws B | 38,900 | 0 | 86,600 | 200 | 125,700 |

B's name earns 27,600 direct and 11,700 staking over the run. Credit already includes these amounts. The withdrawal increases C's wallet by 114,300. It leaves B's lifetime counters intact.

## Replace the original host

**NOT RUN.** Use a second machine under an independent operator. Leave the original services untouched.

1. Save the reviewed source and release inputs, dependency locks, deployment record, independently authenticated checkpoint and final comparison block. Start a fresh profile with no original site data, database, API credentials, builder wallet, private configuration or cached proof reports.
2. Build and serve the client independently. Configure independent consensus, execution and archive sources. Exclude the original website, API, relay, index, preferred RPC and builder machine from the test client's connections. Record its actual network destinations with sensitive data removed.
3. Rebuild from deployment through the comparison block. Compare exact owner, epoch, credit, principal, earnings and post IDs with step 12. Test a distinct local display filter and verify the underlying record remains retrievable.
4. With separate authorization for test writes, use a replacement relay or self-submit a fresh publication and exit through the new client. Record costs, finalized receipts and effects on both clients. If the original service must approve, sign, sponsor, index or restore any operation, record that dependency and keep this check open.
5. Withhold a required proof locally. Confirm the client withholds verification and can recover from an independent source. Publish only sanitized evidence with reviewer consent. Report any dependence on hosted media separately.

Passing this exercise would cover the funded public trial only. Direct-message history, independent private recovery, permanent availability and agreement on disputed economics each require separate evidence.
