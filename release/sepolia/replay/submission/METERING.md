# Which opening balance did the delegation use?

**The original Issue 6 comparison remains INCOMPLETE.** The E-01 receipt says 36,800 gas. A disconnected replay assuming an empty separate authority gave 46,000. [ahdmesh checked the original evidence](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/6#issuecomment-7900027270) and confirmed nonce zero, no code and no preserved observation of the opening balance. The initial local funding list excludes that address. This cannot establish its balance. The original node was stopped and no parent snapshot was found.

## What a new experiment shows

The [tests](opening_test.go) independently re-execute the five original setup transactions in Geth and reuse the public fixture's existing type-4 transaction. They create three fresh parent states. No signature is created. None of these headers is the original block. The transaction is the first in its constructed block, and the authority and the outer gas payer are different accounts.

| Synthetic opening balance | Parent proof | Gas used |
| ---: | --- | ---: |
| 0 wei | Proved absent | 46,000 |
| 1 wei | Proved present | 36,800 |
| 2 wei | Proved present | 36,800 |

The same gas measurement fits at least two different balances. [EIP-7702](https://eips.ethereum.org/EIPS/eip-7702) describes the authorization processing and refund. The [controls](opening-controls.json) preserve the ambiguity. Running the original comparator with `--require-exact` still exits 2. A new run cannot fill in a missing historical observation.

## Evidence to keep on the next local run

Work with a disposable, private, local Prague fixture on chain 31337. Record the client version, fork rules and setup changes. Immediately before the first type-4 attempt retain a separately observed parent hash and the account proof, balance, nonce and code for its **authorization authority**, which can differ from the submitter and implementation. Use a fixed parent block hash with [canonical block selection](https://eips.ethereum.org/EIPS/eip-1898) on a read-only archive supporting [account proofs](https://eips.ethereum.org/EIPS/eip-1186). After inclusion independently confirm the child hash, expected transaction hash, authority and parent relationship. Verify no intervening local overrides, resets, funding changes, state patches or system writes affecting that account. If they cannot be excluded, mark actual execution prestate **INCOMPLETE** even when the proof check passes.

The reader covers the single-authorization, first-use case only. It requires an authority distinct from the sender, the exact local chain on both the transaction and authorization, nonce zero, no code, empty storage and either absence or an explicitly proved positive balance. It checks the first position in the block. For a later position, the parent alone is insufficient. Preserve and replay the intervening transactions using a separate procedure. The checker cannot infer the result for such a position.

### Ordinary JSON input

Put these eight named **result values** in one private JSON object. No server, scripts or network access are needed to check this file. Do not paste account state or raw transaction data in an issue.

| Field | Data |
| --- | --- |
| `parent`, `child` | Full block headers with declared hashes, e.g. results of local block reads by hash |
| `transactions` | All raw typed or legacy transactions from the child as hex strings in block order |
| `receipts` | All child receipts in the same order with block, transaction, index, cumulative and individual gas fields |
| `proof` | Parent `eth_getProof` for the authority with an empty storage key list |
| `balance`, `nonce`, `code` | Separate `eth_getBalance`, `eth_getTransactionCount` and `eth_getCode` results from that same parent |

[The ordinary reader](responses.go) refuses duplicate keys, over 8 MiB, more than 512 transactions, mismatched receipt metadata, incorrect aggregate gas or bloom, changed values and both transaction and receipt root mismatches. The targeted receipt must have succeeded. A successful receipt by itself cannot establish authorization application or what caused a refund.

### Compact input

The [other representation](opening.go) is a canonical RLP list of eight items, up to 512 KiB. In order these are the ASCII tag `CAW-LOCAL-FIRST-7702-1`, the parent and child RLP header bytes, raw first transaction bytes, raw first receipt bytes, transaction path, receipt path and parent account path. The paths are lists of node bytes, root first, with neither surplus nor missing nodes. Transaction and receipt keys are RLP(0). The account key is the Keccak hash of the recovered authority address.

Both routes recover the sender and authority using the existing Geth library. They share a final verifier. Two matching formats are **one implementation**. The caller must independently supply the three expected identifiers. The checker authenticates data relative to these inputs only. It does not check consensus, validate all fork rules, run the entire supplied block, exclude local overrides or establish custody. It has no signing, RPC, relay, funding or deployment capability. The checked balance in the output is private.

## Reproduce without a provider

Follow [the build instructions](README.md#reproduce-in-a-clean-checkout) including the locked wallet attachment. Keep `tmp`, `src`, `p`, `WALLET` and the built reader from that shell. Create fresh private files only. No fixture code from the zip is installed or executed as a host program.

~~~bash
umask 077
export CAW_E01_FILE="$WALLET"
export CAW_PARENT_CASES=$(mktemp -d)
unshare -rn -- go test -mod=readonly -count=1 -v "${src[@]}" "$p/compare_test.go" "$p/opening_test.go"
unshare -rn -- go vet -mod=readonly "${src[@]}" "$p/compare_test.go" "$p/opening_test.go"
for i in 0 1 2; do
  base="$CAW_PARENT_CASES/case-$i"
  # Pins from this test only. Never take a genuine expected hash from the data supplier.
  read -r H T A < <(python3 -c 'import json,sys; d=json.load(open(sys.argv[1])); print(d["Child"],d["Tx"],d["Authority"])' "$base.pins")
  unshare -rn -- "$tmp/check" --check-parent "$base.rlp" "$H" "$T" "$A"
  unshare -rn -- "$tmp/check" --check-responses "$base.json" "$H" "$T" "$A"
done
~~~

On each constructed state the two readers agreed on all fields except their input description. Both refused a different expected authority, for six CLI rejections with no result. Negative tests also change the nonce, balance, code, index, headers, transaction, receipt, account nodes and independent pins. Tests run without `CAW_E01_FILE` skip the three full controls. Never report that skip as reproduction.
