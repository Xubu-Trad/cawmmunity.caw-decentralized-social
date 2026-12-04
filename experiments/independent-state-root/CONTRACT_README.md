# Restricted London contract verifier

This contributor-owned lane supports unforked synthetic Anvil v1.8.1 London, chain 31337, one EIP-155 legacy transaction at index zero, zero value, empty calldata, and three witnessed existing accounts. It interprets PUSH1, ADD, SLOAD, SSTORE, STOP and REVERT with zero-length output. The 128-byte straight-line interpreter uses exact 256-bit word arithmetic, tracks slot warmth and current values, and applies London net gas and refunds. It rejects unwitnessed storage, unsupported opcodes and exceptional halts. It has no general EVM, account creation, nested calls, memory expansion, external state lookup or RPC.

The transfer verifier and all thirteen transfer test groups retain their R-02B bytes. The contract lane reuses canonical encodings, header and transaction-body validation, EIP-155 recovery, 3-account proof infrastructure, trie graph traversal, and single-receipt validation. It adds separate files for contract context, interpreter, commitment, comparison and CLI. R-02B supplied the platform-specific pip lock. The completed CLI computes roots relative to selected local evidence. Context pins and record hashes bind selected bytes. Independent confirmation of the historical producer, public-chain canonicality and production acceptance require separate evidence.

## Execution

From the repository root, use a clean Python 3.12 Linux x86_64 environment. Commands shown assume the three environmental paths are already set with absolute paths. SELECTED is the independently obtained context JSON for FIXTURE, and PIN is its separately selected SHA-256. The evidence's context provenance was assembled from the previously verified R-02A inventory and fixed Git identities before invoking candidate preparation.

```sh
V=experiments/independent-state-root
python3.12 -m venv /tmp/oi09-contract-venv
PY=/tmp/oi09-contract-venv/bin/python
"$PY" -m pip install --require-hashes -r "$V/requirements-lock.txt"
export PYTHONDONTWRITEBYTECODE=1
export ETH_HASH_BACKEND=pycryptodome
export ETH_KEYS_BACKEND_CLASS=eth_keys.backends.NativeECCBackend

"$PY" "$V/contract_verifier.py" prepare --fixture "$FIXTURE" --selection "$SELECTED" --output /tmp/contract-input.json
"$PY" "$V/contract_verifier.py" compute --input /tmp/contract-input.json --context-sha256 "$PIN" --output /tmp/contract-record.json
sha256sum /tmp/contract-record.json

# Compare once the record digest is sealed and communicated separately.
"$PY" "$V/contract_verifier.py" compare --record /tmp/contract-record.json \
  --record-sha256 "$SEALED_RECORD_SHA256" --fixture "$FIXTURE" --selection "$SELECTED" \
  --output /tmp/contract-comparison.json
```

Use new output paths. Exit 0 means success or matched comparison. Exit 1 means a completed comparison with differing results. Exit 2 means invalid or unsupported input or an I/O failure. Computation needs only the projected input, separate context pin and verifier distribution. It must be isolated from fixture outcome data. The evidence includes a retained process-local Linux seccomp launcher and exact reproduction commands. Use the separately retained record digest before child evidence is opened.

## Semantics and scope

The restricted interpreter implements London SSTORE accounting for proven nonzero original slots. It permits writes to zero and restores original values within the frame. A journal is applied only on successful termination. REVERT keeps the sender nonce and charged fees and discards tentative writes and refunds. The trie writer authenticates preimages again and rederives the allowed delta before applying anything. Zero is a deletion. A required compression sibling is loaded only from the combined authenticated parent proofs.

The selected local finalization policy is inherited from R-02A and R-02B. It carries no applicable state transitions after the single transaction, established against the fixed synthetic Anvil producer path. Transaction and finalized commitments are recorded separately. The receipt comparison authenticates status, cumulative gas, bloom and logs with the verified child header. Effective gas price is compared as RPC metadata.

Tests include the four exact historical fixtures, signed fresh fixtures and complete-state trie references, missing-witness and unexpected-opcode rejections, cross-fixture substitution, and output record tampering. The synthetic reference shares cryptographic, encoding and trie libraries. The test run requires OI09_CONTRACT_HISTORY pointing to the historical case directory with each fixture, selected context and sealed result, and OI09_CONTRACT_CASE_OUTPUT for generated test case records. The existing transfer test environment is documented in README.md.
