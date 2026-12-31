# Can the amounts agree while the wrong person holds the name?

**31 December 2026 · Optional review with fictional records.** Yes. A trial transfer moves the account with the name while the author of an earlier post stays the same. Comparing totals alone misses a changed owner. An independent calculation can expose a disagreement without either person sending an account, a name, a screenshot or a result to the builder.

[The shared hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) stays in place. The agreed reader, source preparation and witness steps stay pinned. No enrollment, new files from participants, restart, online observer or scheduled outage is requested. There was one operator for these checks.

## What is compared locally

1. The [entry point](cross_check.py) verifies the approved source list, eight separate reference values, earlier witness records, inventory and the same eleven ordinary response files as the [history check](REPLAY.md). It requires the original JavaScript replay to pass first. That replay verifies header connections, receipt and state proofs, and the earlier and final transfer stops. File fingerprints alone cannot pass.
2. A [second ledger in Python](second_ledger.py) parses the actual receipt batches in memory. It derives movements and claims by contract role and event type. No selected account, assumed current holder or precomputed ledger answer is accepted. For two trial names there can be only one eligible non-payer for a social reward. Require that holder’s exact stake and derive the full payout in integer units. Credit includes pending income. Adding earlier earnings again would double count it.
3. The [local bridge](ledger_projection.mjs) asks the frozen JavaScript reader to derive the same fields from the captured bytes. Both results include the state of both names at blocks 20, 21, 23, 24, 27, 28 and 30, external balances, ownership periods, all five account amounts, transfer positions, author and later holder, ordered post bytes, charge, payee at the action and holder now. Neither side asks a provider which name to look up.
4. The parent compares ordered results using a fresh 32-byte random value for this process and a SHA-256 digest returned through a pipe. This is a local equality test. No comparison token, stable identifier, files, balances or selections are shown. The reference values, evidence and reader files are checked again after both results. On failure the public-facing output is one generic stop message. A timeout or interruption cannot issue a successful report.

The fixed scope is **30 blocks, 30 receipts, two names, four posts and three funded writer transfers**. Unsupported histories must stop. The six event identifiers and trial fees come from the [frozen local ledger](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/8a90899caae23809bcbf53d13bddfd853a092549/release/sepolia/replay/block-range/logbook/ledger.mjs). This simpler two-name calculation does not resolve fees, staking or rounding for a protocol. The proof verifier and post-ID calculation still use the existing reader. There is no new execution engine, wallet authority, identity proof, origin attestation or finality claim.

## Reproduce without contacting anyone

Use the [existing clean checkout instructions](README.md#reproduce-without-joining-a-trial), including the separate reader revision `8a90899caae23809bcbf53d13bddfd853a092549`. Use a disposable, offline Linux environment showing only loopback, with a private temporary filesystem in `/dev/shm`, Python 3.10+ and Node 24.13.0. Use the supplied fictional examples only.

```sh
set -eu
ulimit -c 0
test "$(git -C "$FROZEN" rev-parse HEAD)" = 8a90899caae23809bcbf53d13bddfd853a092549
test -z "$(git -C "$FROZEN" status --porcelain --untracked-files=all)"
python3 -I -B test_second_ledger.py
node synthetic-run.mjs "$FROZEN"
node replay_interop.mjs "$FROZEN" --second-ledger
```

| Control | Expected and observed locally |
| --- | --- |
| Two original copies, an alternative with its own references, and a repeat | Four matches |
| Missing or wrong references, source or file sets, including fourteen internally consistent file comparisons | Nineteen stops |
| Different final holder with equal account amounts, reversed post order, or a later holder substituted as payee | Three disagreements rejected across the two programs |
| Missing, duplicated or altered receipt groups, invalid order and malformed events | 27 rejected |
| Change each scalar of the comparison independently | 501 comparison values changed. These are field coverage checks, not 501 end-to-end replays. |

The two implementations can agree on the same fictitious history. A complete substitution with its own replacement references can pass. Only a genuinely outside reference, separately held copies predating the outage and an independent witness can address that limitation. A local comparison cannot tell whether two people control separate machines. Private use still depends on trusted tools, storage and host. Swap, terminal capture, crash collection and a compromised machine could reveal data. Never share a command transcript or use a game room as a witness channel. A private stop is a valid outcome.

Only an agreed aggregate result could be published later, including unresolved disagreement or missing records. If reporting would identify a participant, keep the result unconfirmed.
