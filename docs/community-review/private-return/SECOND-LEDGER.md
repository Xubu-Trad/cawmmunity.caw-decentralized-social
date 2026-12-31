# Can the amounts agree while the wrong person holds the name?

**31 December 2026 · Optional review with fictional records.** Yes. A trial transfer moves the account with the name while the author of an earlier post stays the same. Comparing totals alone misses a changed owner. An independent calculation can expose a disagreement without either person sending an account, a name, a screenshot or a result to the builder.

[The shared hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) stays in place. The agreed reader, source preparation and witness steps stay pinned. No enrollment, new files from participants, restart, online observer or scheduled outage is requested. There was one operator for these checks.

## What is compared locally

1. The [entry point](cross_check.py) verifies the approved source list, eight separate reference values, earlier witness records, inventory and the same eleven ordinary response files as the [history check](REPLAY.md). It requires the original JavaScript replay to pass first. That replay verifies header connections, receipt and state proofs, and the earlier and final transfer stops. File fingerprints alone cannot pass.
2. A [second ledger in Python](second_ledger.py) parses the actual receipt batches in memory. It derives movements and claims by contract role and event type. No selected account, assumed current holder or precomputed ledger answer is accepted. For two trial names there can be only one eligible non-payer for a social reward. Require that holder’s exact stake and derive the full payout in integer units. Credit includes pending income. Adding earlier earnings again would double count it.
3. The [local bridge](ledger_projection.mjs) asks the frozen JavaScript reader to derive the same fields from the captured bytes. Both results include the state of both names at blocks 20, 21, 23, 24, 27, 28 and 30, external balances, ownership periods, all five account amounts, transfer positions, author and later holder, ordered post bytes, charge, payee at the action and holder now. Neither side asks a provider which name to look up.
4. The parent compares ordered results using a fresh 32-byte random value for this process and a SHA-256 digest returned through a pipe. This is a local equality test. No comparison token, stable identifier, files, balances or selections are shown. The reference values, evidence and reader files are checked again after both results. On failure the public-facing output is one generic stop message. A timeout or interruption cannot issue a successful report.

The fixed scope is **30 blocks, 30 receipts, two names, four posts and three funded writer transfers**. Unsupported histories must stop. The six event identifiers and trial fees come from the [frozen local ledger](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/8a90899caae23809bcbf53d13bddfd853a092549/release/sepolia/replay/block-range/logbook/ledger.mjs). This simpler two-name calculation does not resolve fees, staking or rounding for a protocol. The basic comparison uses the existing proof verifier and its post-ID calculation. A [second post-ID check](#could-the-receipts-agree-with-one-another-but-point-to-a-changed-post) is available separately. There is no new execution engine, wallet authority, identity proof, origin attestation or finality claim.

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

## Could the receipts agree with one another but point to a changed post?

**Yes.** If a post ID and every reference to it are changed together, a lookup by ID can still find the expected entry. The original proof reader already checks the ID formula. The second ledger used to take the ID from the event as given. An optional [Go check](postid/main.go) now derives each ID again, separately from the JavaScript implementation. This is an additional software check using invented receipts. The witness procedure and the [hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) stay unchanged.

* Python orders the verified logs by block and transaction. In this trial there are four posts. The helper only receives a fresh comparison value, the trial pool address and the four pairs of token ID and raw event data through a pipe. There are no fields for expected post IDs, account names, sender addresses, local paths or an account selection. The token, timing and post bytes themselves can be identifying. Keep them on a trusted offline machine.
* Go checks the ABI offset, size, padding and UTF-8, then reconstructs each ID from the fixed trial chain ID (11155111), pool, one-based publication order, token, ownership epoch at posting and Keccak-256 of the unmodified body. It uses the existing Go library pinned in [go.sum](postid/go.sum). A later owner never replaces the writer. The writer address itself is checked in the ledgers, outside the ID formula.
* After exactly four complete events and end of input the child emits only a SHA-256 comparison of the fresh value and four computed IDs through the return pipe. The caller compares against the four IDs the receipts claimed. Missing or extra input, failed exit, diagnostics, timeout or disagreement stops the enhanced run. There is no fallback to the earlier check on failure. A match proves neither that the input records are genuine nor that a different person had them before an outage.

### Optional offline reproduction

Use **only the fictional fixture**. The commands below run from this directory after the earlier checkout checks. Use your own trusted copy of the helper sources, a clean isolated environment and a Go module cache populated and verified independently in advance. The local run used 55 reader and fixture files verified against the frozen Git tree, 19 original comparison files checked before applying the changes, Node 24.20.0, Python 3.10.12 and Go 1.27.5 on Linux with only loopback visible. Keep the code, executable and build output on trusted local storage. Use a private temporary filesystem for scratch data. File ownership alone cannot authenticate a program. Use a private source directory you own with no group or other write access. Do not accept a prebuilt program from an archive holder.

```sh
set -eu
umask 077
ulimit -c 0
test ! -e postid/postid
test ! -L postid/postid
export GOWORK=off GOFLAGS= GOENV=off GOTOOLCHAIN=local GOPROXY=off GOTELEMETRY=off CGO_ENABLED=0
(
  cd postid
  go mod verify
  go test -mod=readonly -count=1 ./...
  go build -mod=readonly -trimpath -buildvcs=false -o postid .
)
node synthetic-run.mjs "$FROZEN" --post-ids
node replay_interop.mjs "$FROZEN" --post-ids
```

The Go tests include a combining accent with an initial byte order mark, Japanese text, joined emoji and the maximum 8,192-byte trial body. The fixture changes each post ID together with its references. All four changes still give the Python ledger a consistent lookup. The new comparison rejects all four. Ten additional stops exercise a different pool, missing and extra posts, another token, a changed epoch, changed text, reversed order, a reused response, a failed process with correct bytes and unexpected diagnostics.

The full fictional replay with this option has four matches and nineteen stops, including fourteen cases where the file comparisons alone match. Those are the same inputs as the earlier replay. The Go comparison uses the publication events selected by Python. The two ledgers depend on the frozen proof verifier. A different archive with all its own replacement references can still agree. An independent witness, pre-outage custody and a separately authenticated recent checkpoint remain necessary.
