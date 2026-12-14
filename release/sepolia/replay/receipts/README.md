# Sepolia recovery with two complete receipt exports

[Measured results](verified.json) · [Handoff](HANDOFF.md) · [Earlier payload comparison](../diverse/README.md)

This is a separate read-only recovery command. It takes an operator's policy, a retained observation digest and raw archived data. It does not connect to a wallet. It releases no account result if any requested block, receipt or proof fails.

## Reproduce the historical run

Use Linux, Node 24, the [locked Go and historical inputs](../onboard/README.md#repeat-the-public-controls), the [Ethrex build](../diverse/README.md#build-the-native-host) and the [EELS 21.0.7 environment](../diverse/eels/README.md) with CPython 3.12. Install the locked integration/local-console dependencies including ethers 6.16.0. Keep the executables and private inputs separate from the archive. The wrapper verifies the operator's binary digest. The Python source tree, interpreter, native toolchain and host are trusted local dependencies.

Set CAW_ONBOARD_INPUTS to the directory with history/ and stateless/. For tests set CAW_EXTERNAL_ARCHIVES to the parent directory of the two previously materialized Geth folders (12332195/ and 12333044/). The recovery command creates its own temporary folders from the SSZ inputs and does not use those cached answers. Set CAW_ETHREX, CAW_ETHREX_SHA256, CAW_EELS_PYTHON and CAW_EELS_SOURCE as in the parent instructions. Run from the repository root.

~~~sh
set -eu
umask 077
export CGO_ENABLED=0 GOWORK=off GOTOOLCHAIN=local GOPROXY=off
f=release/sepolia/replay/receipts
sha256sum -c "$f/SHA256SUMS"
pin=ad9931ca40e83efc9f1b3c3e6957c6c1ed13a9255cedc66937ebb0308dec9324
inputs="$CAW_ONBOARD_INPUTS/stateless"
node "$f/checkpoint.mjs" verify "$f/live/policy.json" "$f/live" "$CAW_ONBOARD_INPUTS/history" "$pin"
node "$f/recover.mjs" "$f/live/policy.json" "$f/live" "$pin" "$CAW_ONBOARD_INPUTS/history" \
  "$CAW_ETHREX" "$CAW_ETHREX_SHA256" "$CAW_EELS_PYTHON" "$CAW_EELS_SOURCE" \
  12332195 "$inputs/12332195.json" "$inputs/12332195.ssz" 12ee99a151bb96ca27ecf26e8e7959a1daa717cb1c83fb233f2576f62956ed73 \
  12333044 "$inputs/12333044.json" "$inputs/12333044.ssz" 9c6de881db021f0730871f7c3eae3f609351354a16992867cf8d91c87eae672d
node --test --test-concurrency=1 "$f"/*.test.mjs
node --test --test-concurrency=1 release/sepolia/replay/diverse/*.test.mjs
~~~

Check for zero skips. Compare the two receipt roots, orderedSha256 values, logs, transaction outcomes and state transcript digests to the [reference run](verified.json). A different compiler can change the local Ethrex binary digest. Copying this historic policy and pin proves reproducibility only. It cannot produce a new trusted checkpoint.

## Enroll from separate sources

1. Choose a recent finalized Sepolia epoch root and slot outside the recovery archive. Prefer your own synchronized consensus client or an independent authenticated source you trust. Verify the chain and exact slot and retain this choice locally. Use a second historical checkpoint from another source for corroboration. It must be older and less than 8,191 slots behind the collection clock. Only the first root can satisfy the one-hour enrollment window. See [weak subjectivity](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/).
2. Create a local policy using [the example shape](live/policy.json). The source and prior.source origins describe those two external decisions. The collector does not contact them or authenticate their operators. Select three other execution RPC origins, obtaining the expected DER SubjectPublicKeyInfo SHA-256 digests in advance. Use separate origins for the bootstrap, execution proofs and intended archive. No paths, API keys or credentials in the policy. There is no automatic provider substitution.
3. The three execution endpoints must agree on the same finalized Sepolia block. The reader binds every HTTPS connection to its expected hostname, WebPKI chain and pinned key. It rehashes every header. The proof service must supply all four [EIP-4788](https://eips.ethereum.org/EIPS/eip-4788) storage paths under the agreed state root. Each child timestamp and parent beacon root must match. An unchanged root with a reused timestamp slot fails.
4. A signed update under the recent root must finalize that exact execution hash. The independent historical committee walk must authenticate the same signed descendant. A reverse execution history proof links it to the exact child of the selected checkpoint. A second walk links the older bootstrap and the requested blocks. These checks require the same committee period for the recent update and adjacent slots at the boundaries. Missing slots, disagreement during a provider transition, missing proofs and timeouts can stop acquisition. Wait for suitable evidence and use a new directory. Never edit the time, lower the threshold or reuse a partial output.

~~~sh
node "$f/checkpoint.mjs" --online "$operatorPolicy" "$newDirectory" "$periods" \
  "$olderBootstrapSlot" "$exactChildHeight" "$firstTarget" "$secondTarget"
~~~

The rehearsal used 11771904, 12315964, 12332195 and 12333044. These values are bounded by the [history window](../independent/README.md). Supply the committee files through the signing period. Keep the printed observationSha256 outside the recovery directory along with your policy. For replay, substitute the policy, directory, digest and period directory in the offline command. Offline verification checks the age at enrollment. It never renews an old root. TLS observations are local records, and the operator must guard against rollback of their own saved digest.

## What the comparison covers

The [Geth exporter](geth.go) re-encodes the freshly reconstructed receipts and derives their trie again. The [Python exporter](eels.py) receives only the original SSZ input. It uses CPython monitoring to capture the upstream apply_body result and waits for successful guest validation before emitting any data. It reconstructs its own receipt trie in index order. Neither guest reads the other implementation's answers.

For each index the [comparison](compare.mjs) hashes the signed transaction again, checks both transaction labels, then compares all consensus bytes including the [typed envelope](https://eips.ethereum.org/EIPS/eip-2718), status, cumulative gas, bloom, log addresses, topics and data. It checks the EELS request commitment against Ethrex and local SSZ. The ordered digest is SHA-256 of compact JSON over [[transactionHash, receiptHex], ...] with no newline. Both trie roots must match the authenticated header. The cumulative charge in the final receipt and the maximum of execution and state gas are separate checks under [Amsterdam](https://github.com/ethereum/execution-specs/blob/4721bbed3f58027479ff930ba09e8c2ef7fd669e/src/ethereum/forks/amsterdam/fork.py).

The full comparison covers consensus receipts. Geth remains responsible for derived RPC metadata and account read proofs. Ethrex supplies a third payload verdict. For one approved funded target only, insert `--funded DESCRIPTOR` after the Python source path, optionally followed by `--supplement FILE`, and supply the [private intent](../onboard/README.md#recover-a-funded-account) on stdin. The historical examples contain no deployed CAW account. Do not publish private lookups or run a wallet action on the basis of these controls.
