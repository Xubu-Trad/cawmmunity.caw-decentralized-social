# Check the pre-outage reference without the holder software

An outside observer can compute the [same fingerprint as the JavaScript reader](../../block-range/logbook/custody-reference.md) with a separate Go implementation and Geth libraries. The tool has no RPC client, URL, wallet, CAW database, username or signing input. A missing or mismatched item stops the check. No login or standing permission from this project is required.

**Use your own evidence.** If the observer learned the program list, round and response files from the builder, a passing comparison cannot establish independent custody. Agree the trial, roles, software revision, independent sources and timing before collecting data. The source operator and witness should be different from both holders and the builder. Keep a record of the client, operating dependencies, clock uncertainty and any overlap. This test uses a local Cancun chain. It proves nothing about a Sepolia deployment.

## Practice on the public example

From the repository root, use Linux with the pinned Go toolchain and modules already available. The practice comparison also needs Node 24 and the existing project dependencies. Disconnect the guest if it cannot create an isolated network namespace. Do not run an unreviewed checkout against private files.

~~~bash
set -eu
cd release/sepolia/replay/geth
export GOWORK=off GOPROXY=off GOTOOLCHAIN=local CGO_ENABLED=0
unshare -rn go test -mod=readonly -trimpath -count=1 ./outside
unshare -rn go vet -mod=readonly ./outside
unshare -rn bash outside/practice.sh
~~~

The fixed public round yields `43a47d849d33f260e46892a32fed7390c453bc166f5b2f1cdda4b5983ec888ae`. It is a teaching example only. Never reuse the example round, pin or program list for a new trial. The Go example tests read just the two ordinary fixture files and an invented role list. They require no JavaScript runtime. The last command compares both implementations.

## Acquire separately before any outage

The observer and both holders need an independently authenticated ordered list of four address and code hash pairs for TestCaw, CawUsernameRegistration, FundedNames and FundedWallet. Obtain it from an independently checked deployment record or execution replay. All four programs must exist under the last state root. A matching code hash alone cannot tell you which job that code performs.

For a fresh local trial, retain the following outside the repository. Keep paths, the round and the result private. Use a dedicated directory you control, with no writable parent shared with other users.

1. **ROUND** is a file containing a fresh, random, nonzero 32-byte round identifier in lowercase hex without a prefix. Share the same label with both holders through authenticated channels before the cutoff. The later random challenge must be different.
2. **ROLES** contains exactly four ordered `["0x...","0x..."]` pairs inside one JSON array. Use lowercase 20-byte addresses and 32-byte code hashes.
3. **BLOCKS** contains the 170 hash-only results of `eth_getBlockByNumber` for heights 1 through 170. Do not supply full transactions. **PROOFS** contains four [ordinary account proofs](https://eips.ethereum.org/EIPS/eip-1186) at the final state for the four programs with empty storage-key lists. Ask your own source for these, without sending it a name, token ID, wallet or storage slot. Use one result or successful JSON-RPC 2.0 response per line. Ordering is immaterial. The exact supported trial profile is narrow. If the actual network or format differs, stop.
4. **REFERENCE** is a new file on the observer's storage. Both this file and ROUND require owner-only permissions. The observer sends the resulting fingerprint to each holder separately, who first keeps a local copy and authenticates its origin. The round, role list and reference must never be taken on trust from the same archive.

~~~bash
# Start in release/sepolia/replay/geth. Choose an unused binary path in a new private directory.
set -euo pipefail
umask 077
export GOWORK=off GOPROXY=off GOTOOLCHAIN=local CGO_ENABLED=0
unshare -rn go build -trimpath -mod=readonly -o "$PRIVATE_DIR/outside" ./outside
# Observer only. The output path must not exist.
unshare -rn "$PRIVATE_DIR/outside" reference trial "$ROUND" "$ROLES" "$BLOCKS" "$PROOFS" "$REFERENCE"
# Each holder on their own system, using their own four inputs and the received reference.
unshare -rn "$PRIVATE_DIR/outside" match trial "$ROUND" "$ROLES" "$BLOCKS" "$PROOFS" "$REFERENCE"
~~~

A match is only the comparison **before** an outage. Proceed to [holder acquisition](../../block-range/logbook/custody-disk.md) and [the witness checklist](../../block-range/logbook/custody-checklist.md) only with a separately confirmed reference. Record a missing role or mismatch as incomplete. Never replace the reference with a value computed from the holder's own archive to make the next step pass. If both holders already practice with the existing tool, this additional check does not invalidate their earlier work.

## What the verifier covers

Geth re-encodes the Cancun headers, checks parent linkage to the trial genesis, checks every height and timestamp and validates the account paths at the final root. The reader compares every decoded account field with the reported values and ordered program list, rejects unknown roles and requires all proof nodes to be used. Then it independently builds both array encodings and SHA-256 digests. It refuses duplicate keys, repeated heights, missing or surplus records, secret-file symlinks, a changed expected pin and an existing output. It only prints a bounded result. Rejected input returns code 2 without publishing private material.

Header hashes commit to roots. This command does **not** reconstruct transaction or receipt tries, validate post contents, prove the time of observation, identify an operator or establish finality. These are separate checks. It reads transaction hash lists for format only and ignores optional block size and total difficulty metadata. The existing holder readers retain their own verification requirements.

### Local results, 21 December 2026 UTC

On Linux x86-64, Go 1.27.5 and Geth 1.17.11 reproduced the earlier JavaScript references from both the record stream and the directory format for the 12-block example and both 170-block retained-zero trials. The second input was rewrapped in reverse order with ordinary response envelopes. All six matched the earlier stored pins. All six refused the wrong reference. In a separate control both valid 170-block histories were assigned the same round. In both directions the reader refused the other reference, the other four proofs and a chain made of 88 headers from one history and 82 from the other. Both intact controls passed. The checker ran in isolated processes that could read only the executable, four input files, and the designated exchange and result files. No receipt or post data went into this calculation. The two longer cases remain legacy evidence for downstream storage reads.

An ARM64 Linux binary cross-compiled with CGO disabled. It was **not run** on that platform here. No executable is distributed. This is one custodian testing separate implementations on the same machine. No outside operator, independent time source, new outage, transferable account demonstration by a third party or production decision follows from these numbers.
