# Check a Sepolia observation

See [verified contract state](STATE.md) for the live Sepolia storage checks and local username transfer results.

**Public application still blocked · 13 December 2026.** This reader compares two reports of the Ethereum Sepolia chain. It can run without a wallet. The [funded account reproduction](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73) is a separate test on a frozen revision. Use the commit named in that issue for the review.

## Check a signed finality proof

Use the [persistent Sepolia reader](FOLLOW.md) to keep a verified checkpoint across restarts. The watcher fetches missing committee transitions and saves each advancing finalized block. Two captured live tips are included for offline replay.

For [automatic rotation and checkpoint corroboration](ROTATION.md), use the new reader with two external observations and a caller-selected root. The earlier command below is still limited to one committee.

The [Sepolia light-client verifier](FINALITY.md) checks the sync committee signature and finalized root against an externally supplied beacon checkpoint. It includes a public sample and a live command. The browser comparison below remains separate. Both reviewers have now [reproduced the funded account experiment](FINALITY.md#independent-funded-account-review) within its local scope.

## Try it

Open [Releases in the developer guide](https://cawmmunity.codes/#release). Selecting **Compare blocks** sends five read requests each to [PublicNode](https://ethereum-sepolia-rpc.publicnode.com) and [ethPandaOps](https://rpc.sepolia.ethpandaops.io). Both providers see your network address. A successful check offers a JSON download. The file stays on your device. A new check clears the previous result.

Alternatively, from this checkout with Node 24, use the CLI. The first command works offline with the saved [13 December example](observed-2026-12-13.json). Only `--live` contacts the providers. Use a fresh filename for each result and check the exit status before reading it.

~~~sh
o=release/sepolia/observer
node "$o/observe.mjs" --check "$o/observed-2026-12-13.json"
node "$o/observe.mjs" --live > my-observation.json &&
  node "$o/observe.mjs" --check my-observation.json
~~~

The example captured at 14:23:01 UTC identifies block **12,329,509**, hash `0x3b0a850cd5ef9ccb7d7426912983651e7620b8f0bdbd1af584c02e267962c815`. A fresh run should move with the network. The example is a historical fixture. Never use a downloaded file as an authority for releasing funds or selecting a deployment.

## What the check establishes

1. Each view must report chain ID 11155111 and the [Sepolia genesis hash](https://github.com/ethereum/go-ethereum/blob/master/params/config.go). Both must return the same height and hash for [the finalized tag](https://ethereum.org/developers/docs/apis/json-rpc/#eth_getblockbynumber). If an epoch changes mid-check or one provider lags, retry later.
2. Each view supplies the parent by number and the selected block again by number. The reader reconstructs the execution headers, computes Keccak-256 over their RLP encodings, checks the parent link and requires increasing timestamps. The [fork schedule](https://github.com/eth-clients/sepolia/blob/main/metadata/genesis.json) determines the [field layout](https://github.com/ethereum/go-ethereum/blob/master/core/types/block.go). The selected block must be no more than one hour old or 30 seconds ahead of your clock. An unsupported header layout stops the check.
3. On a successful run the file keeps one copy of each matching header. The offline check recomputes the hashes and link relative to the recorded time. It cannot authenticate the observation time, provider labels, current network state or a claim that either provider actually served the file.

There is no automatic switch to another provider, an older block or `latest`. The transport allows read methods only, rejects redirects, limits each response to 1 MiB and 12 seconds, and rejects malformed UTF-8, duplicate fields, ambiguous RPC envelopes and mismatched IDs. In a capability check, Tenderly's public endpoint reported method not found for `eth_getRawTransactionByHash`. The two selected endpoints both answered that method and hash-bound code and call reads during the test. Provider capabilities may change.

**Two matching reports do not establish consensus.** The providers could share infrastructure or a mistaken chain view. There is no beacon light client, independent operator attestation, transaction or receipt trie reconstruction, state proof or execution replay in this check. It cannot activate the [candidate](../candidate.json).

## Compare a deployment

Only after obtaining a [separately reviewed record](deployment.md), use `node release/sepolia/observer/observe.mjs --live --deployment reviewed.json` with the [Linux dependencies](../README.md#reproduce-the-funded-candidate) installed. No public record is supplied. Choose a fresh, independently sourced checkpoint. The CLI requires its exact height and hash to match the current pair. If the pair advances, re-establish the checkpoint independently. Do not copy a provider's response into the record just to pass.

The verifier compares signed creation bytes, receipts, the compiler's runtime templates, constructor values, code and getters across the four contracts on two nodes. It does not prove ancestry across gaps back to older deployment blocks. A match says nothing about who should distribute the identifiers or whether a deployment domain has ever been reused.

## Reproduce the checks

~~~sh
node --test release/sepolia/check.test.mjs release/sepolia/observer/*.test.mjs
node release/sepolia/observer/deployment-local.mjs "$verifier_dir" > local-observation.json
node release/sepolia/check.mjs --require-ready
~~~

Follow the Linux setup above for the pinned compiler and verifier directory. The release and observer suites passed 45 tests. Two disposable local Anvil processes under one operator matched all four deployments at block 5. The integration run rejected 11 altered records or observations. The final command should exit 2 with `BLOCKED` and `deploymentEnabled: false`. The review candidate and its deployment configuration remain unchanged.

For the [browser tests](../../../sites/test-observer.py), run `node sites/build.mjs` and then `python3 sites/test-observer.py` with Playwright and Chromium. At 1440 × 900 and 390 × 844 they simulate both providers, test the download and reject a wrong chain before a successful retry.
