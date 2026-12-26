# A second execution of the two community E-01 packages

[Lost replies, failed carriers and delayed inclusion](INTERRUPTION.md) · Reopen a static receipt and compare six outcomes for the same archived post. The two programs and direct route run on one host.

**Strict comparison incomplete.** Geth reproduced the checked fields of 42 of the 43 wallet transaction receipts and all 38 mined relay and setup receipts. A 9,200 gas difference in a preliminary delegation transaction is preserved. No public transaction was sent.

These are ahdmesh's [wallet experiment](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/6#issuecomment-6675991546) and [relay experiment](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/7#issuecomment-6676031726). WD-27 independently checked the published [wallet records](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/6#issuecomment-6789068363) and [relay records](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/7#issuecomment-6789676584). This additional run executes the existing test bytes in Go Ethereum's Prague VM. No input here comes from a live CAW deployment.

[Independent Prague execution and exact receipt limits](DIVERSITY.md) · [Machine-readable comparison](prague-summary.json). The Python engine checks both competition orders and the full wallet and relay histories against the same public files. The missing initial state is still unresolved.

## Reproduce in a clean checkout

Obtain the **original zip files** linked in the two issue comments. Keep them outside the repository. They are historical disposable test fixtures. Never import their accounts. Do not execute files from the archives. [packet.go](packet.go) checks every byte against the following SHA-256 digests before opening any member and reads the specific data members in memory. No extraction or installation from either attachment is needed.

| Issue | SHA-256 |
| --- | --- |
| 6 | `cca343fbef9277600215f910663b9bf367d5ed47303820a8c7039874187af7b4` |
| 7 | `216c5ffde44fc6bd07d6c7a61b949ba0999322d51b6a7a205257264f8fd5c939` |

Use Go 1.27.5 and the existing [Geth 1.17.11 lock](../geth/go.mod) with its [checksums](../geth/go.sum). Cache dependencies with `go mod download` from the geth directory before going offline. Build in an isolated environment with no private data or credentials. From the repository root on Linux, set `WALLET` and `RELAY` to the absolute paths of the two zip files.

~~~bash
set -euo pipefail
cd release/sepolia/replay/geth
export GOWORK=off GOTOOLCHAIN=local GOPROXY=off CGO_ENABLED=0
p=../submission
src=("$p"/{packet,prague,compare,wallet,routes,outage,opening,responses}.go)
tmp=$(mktemp -d)
unshare -rn -- go test -mod=readonly -count=1 "${src[@]}" "$p/compare_test.go"
unshare -rn -- go vet -mod=readonly "${src[@]}" "$p/compare_test.go"
unshare -rn -- go build -mod=readonly -o "$tmp/check" "${src[@]}"
unshare -rn -- "$tmp/check" "$WALLET" "$RELAY" > "$tmp/results.json"
cmp "$p/replay.json" "$tmp/results.json"
rc=0
unshare -rn -- "$tmp/check" "$WALLET" "$RELAY" --require-exact > "$tmp/strict.json" || rc=$?
test "$rc" = 2
cmp "$tmp/results.json" "$tmp/strict.json"
~~~

The first exit 0 means the **recorded discrepancy** reproduced. Requiring exact agreement exits 2. A swapped or altered zip also exits 2, with **no results**. On a disconnected system without namespaces omit `unshare -rn --` and report how the system was isolated. [Output](replay.json) includes payer, fee cap, native spending, post text, validity bounds, exact paid amounts, ID owners, epochs, credits, stakes, nonces and per-transaction changes. The output is a deterministic comparison, never a wallet or transaction API.

## Read the result

| Local fixture | Wallet #6 | Submission #7 |
| --- | ---: | ---: |
| Restored cases | 10 | 13 |
| Transactions executed, including setup | 43 | 38 |
| Successful posts | 6 | 14 |
| Executed post reverts | 8 | 9 |
| Reproduced contract reads and dry calls | 752 | 1,984 |
| Of those, matching revert data | 8 | 7 |
| Applied type-4 authorizations | 10 | 0 |
| Events compared | 20 | 28 |

The [driver](compare.go) follows the two recorded sequences independently. Each case restores the original setup snapshot. The [engine](prague.go) decodes and re-encodes the raw transactions, checks the hashes, chain, sender and nonce, applies the original type-4 authorizations, checks the installed delegation and next authority nonce, and executes the transactions. It checks receipt status, type, gas, cumulative gas, position, created address, bloom, log addresses, topics and bytes. It uses the supplied block context and effective price to derive the base fee under the verified uncapped fixture conditions. The archive's balance and synthetic-token overrides remain explicit assumptions. Neither block headers nor a chain of historical state or receipt roots were authenticated. No public network, operator independence, delegation provenance or custody is implied.

### Where the first wallet receipt differs

The sixth transaction, `PREREQUISITE-signed-type4`, authorized a separate account. Its code and nonce were read. No opening balance for that authority is recorded in the 1,105-entry RPC log. Rebuilding only the supplied state starts that account empty. The archived receipt used 36,800 gas. Geth used 46,000, with the same status and delegation. A **separate control** initializing that authority with one simulated wei reproduced 36,800. The following transactions continue on the empty-account branch, never the altered one.

[ahdmesh reviewed the original records](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/6#issuecomment-7900027270). Code and nonce are recorded. The balance observation is missing. [Three separately constructed opening states](METERING.md) show why gas alone cannot settle it. Both 1 and 2 simulated wei produce 36,800 gas. Keep the original result incomplete. The new reader checks the account proof, first transaction and receipt under a separately supplied child hash.

[wallet.go](wallet.go) adds 26 isolated interface controls using inert contracts and preinstalled delegation indicators. Both modes cover the 4,096 and 4,097 byte caller boundary, insufficient and excessive gas budgets, empty, short, padded, trailing and incorrect return data, a revert and the read-only rule. A 32-byte word with extra padding or a trailing byte can pass a loose prefix policy. An exact-word policy rejected both. This is a policy comparison with synthetic responses, not evidence about a named wallet. [ERC-1271](https://eips.ethereum.org/EIPS/eip-1271) compatibility, gas and size policy and consent after a wallet changes still need review. No rule was changed.

### What a retry cost

[Run the alternate submitter and interruption exercise](ROUTES.md) to see both charges and the six worker results.

The [relay records](replay.json) contain 15 setup or case transactions and 23 mined attempts. The other three attempts were withheld, rejected by the node or dropped while pending. Their signed data was checked but the transport classifications are supplied observations. None became simulated settlements. A relay outage and a reported censorship case both had a successful alternate submitter. The two competing pairs each used identical action calldata with different gas payers. Each settled once and the duplicate reverted. Both executions are applied before the shared block-end queries. The comparison also records each transaction's own state immediately before and after execution.

In `E01-03-censorship-fallback`, ID 1 spent 5,000 synthetic units. ID 2 received 1,666,666,666,666,666,666,666 base units, ID 3 received 3,333,333,333,333,333,333,333 and one remained in the pool. The alternate submitter paid 189,315,101,453,067 synthetic native wei. The fixture lets IDs 1 and 2 share an owner. Its self-exclusion is by **ID**. This differs from experiments that exclude the payer's entire ownership group. No fee, rounding or eligibility policy is approved by this reproduction.

The failed `E01-04-relay-duplicate` cost its submitter 66,078,244,502,775 synthetic native wei. The failed post charged zero tokens and left the application nonce and observed ledger unchanged. A signature that was invalid at one moment settled after the original stake distribution returned. Treat a lost reply as unresolved. A revert or dropped relay does not necessarily cancel the underlying intent.

Please report the exact commit, both file digests, Go version, earliest differing case, outcome, gas and whether you reconstructed the starting state separately. Report only public identifiers and aggregates. Never share local keys or full machine logs. Neither synthetic suite counts as community acceptance, a deployable contract nor a live relay.
