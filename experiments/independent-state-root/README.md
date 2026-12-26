# Independent offline transfer state-root verifier

This contributor-owned verifier reconstructs the retained EIP-155 legacy ETH transfer under the fixed synthetic Anvil London profile. The supported case has one transaction at index zero, three existing distinct code-free accounts, empty account storage and calldata, a positive transfer, and a recipient outside precompiles. Unsupported envelopes, account creation or deletion, contract execution, other chains or forks, multi-transaction blocks, withdrawals, and reward policies fail closed.

Python 3.12 on Linux x86_64 was used with pinned PyPI wheels. The requirements lock includes the exact platform wheel hashes. A different platform requires separately selected wheel identities and its own reproduction. Run from the repository root in a disposable checkout:

```sh
python3.12 -m venv /absolute/path/oi09-venv
PY=/absolute/path/oi09-venv/bin/python
V=experiments/independent-state-root
"$PY" -m pip install --require-hashes -r "$V/requirements-lock.txt"
export PYTHONDONTWRITEBYTECODE=1
export ETH_KEYS_BACKEND_CLASS=eth_keys.backends.NativeECCBackend

"$PY" "$V/verifier.py" prepare \
  --fixture experiments/signed-transfer-fixture/fixture.json --output /tmp/oi09-input.json
"$PY" "$V/verifier.py" compute \
  --input /tmp/oi09-input.json \
  --context-sha256 1babcde703ccca64221a55baa0241dedd81553e5a67ff7cf7e457382eb3af517 \
  --output /tmp/oi09-computed.json

# Seal the computed record separately before access to comparison evidence.
sha256sum /tmp/oi09-computed.json
"$PY" "$V/verifier.py" compare \
  --record /tmp/oi09-computed.json --record-sha256 "$REVIEWER_SELECTED_RECORD_SHA256" \
  --fixture experiments/signed-transfer-fixture/fixture.json --output /tmp/oi09-comparison.json
```

Use new output paths for each invocation. Exit 0 denotes successful preparation or computation, or comparison agreement. Exit 1 denotes a completed comparison with a mismatch. Exit 2 denotes rejected bytes, unsupported scope, or I/O failure. The verifier performs no RPC, network lookup, signing or transaction submission. Only the synthetic test harness signs test data using a publicly derivable key. The read-only fixture comes from the specified Git object, independently verified in the evidence. The pinned retained fixture is the CLI preparation and comparison default.

## Reviewer pins and evidence access

Preparation verifies the independently pinned fixture SHA-256 and Git Blob, both header hashes and linkage, block numbers, transaction hash and signature, transaction trie against the complete one-transaction block, London fee progression, and the bounded local context. Its output proposes a context digest. The compute process checks that proposal against a separately selected pin. Use the historical pin above or one independently obtained from the reviewed context. Selecting the digest solely because an untrusted package printed it defeats this authorization boundary. The R-02B reviewer derived the historical pin separately from checked R-02A inputs and pinned header and source identities.

Run computation in an isolated working copy containing the projected input and verifier files, with dependencies installed separately. Computation receives no outcome fields or child witnesses. Review the selected context and the sealed output digest over a separate handoff before comparison. The supplied digest authenticates selected bytes relative to a reviewer decision. The comparison loader checks that digest before reading the fixture, then verifies historical identities, child proof values and the one-receipt commitment. Per-transaction effective gas price is compared as capture metadata. The computation output includes the candidate source manifest hash.

The transaction and finalized block roots are equal under the reviewed unforked Anvil v1.8.1 London policy. Its mining code uses the committed transaction state with no applicable block subsidy, ommers, withdrawals or later-fork system operations. This result applies to the selected local block. It leaves canonical chain authentication, attestation of executing code and production acceptance open.

## Layout

| File | Responsibility |
| --- | --- |
| context.py | Historical pins, header and body validation, projection, external context-pin check |
| transition.py | Legacy signature recovery and independently derived typed state delta |
| commitment.py | Parent proof validation, repeated preimage and delta validation, trie update |
| comparison.py | Sealed record check, child proof and receipt-root verification, equality outcome |
| verifier.py | Three CLI entry points, runtime identity and deterministic record |
| common.py | Strict shared encodings and file I/O |
| tests/test_verifier.py | Historical regression, semantic rejection and synthetic sensitivity |
| SCHEMAS.md | Versioned record formats |

## Tests

```sh
mkdir -p /tmp/oi09-controls
export OI09_HISTORICAL_FIXTURE="$PWD/experiments/signed-transfer-fixture/fixture.json"
export OI09_HISTORICAL_CONTEXT_PIN=1babcde703ccca64221a55baa0241dedd81553e5a67ff7cf7e457382eb3af517
export OI09_CASE_OUTPUT=/tmp/oi09-controls
export PYTHONPATH="$PWD/$V"
"$PY" -m unittest discover -s "$V/tests" -v
```

The synthetic case constructs a complete reference trie separately from the verifier's partial update. It uses a new transfer amount and starting balances, includes a fourth account withheld from the witness set, and checks exact root equality and the preserved opaque commitment. The reference supplies a separate full-state reconstruction path using the same Keccak, RLP and trie libraries.
