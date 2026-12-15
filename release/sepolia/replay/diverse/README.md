# Check a Sepolia recovery with separate execution implementations

**Read-only research build.** [Results](HANDOFF.md) · [External trust and recovery](EXTERNAL.md) · [Historical inputs](../onboard/README.md) · [Python reference](eels/README.md)

Can a new reader authenticate the starting root independently of the archive, then tell whether the supplied bytes describe a valid transaction history? This reader requires the externally enrolled checkpoint and two execution implementations. An optional third implementation must agree when selected. It will never sign, send, or recommend retrying a payment.

## How a result is earned

1. The operator keeps a separate digest after authenticating two checkpoint services and a full beacon node during enrollment. [The observation](live/external.json) is a historical example. Copying it and its digest from this repository provides reproducibility alone. A new operator must make their own trust decision.
2. [The bridge](bridge.mjs) checks a later signed update twice. It uses the committee reached by the long historical Geth walk and the committee proven under the external beacon root. Both paths must agree on the signed descendant. The execution history proof reaches the exact child whose parent beacon commitment is the observed checkpoint. The checkpoint in turn authenticates the target heights using the [existing reader](../independent/README.md). Endpoint agreement alone cannot establish this ancestry.
3. [The verifier](verify.mjs) snapshots the selected SSZ input, checks its separately supplied SHA-256 and binds its payload to a finalized Sepolia header. Geth reconstructs the transactions and receipts and verifies the fork, transaction, state and receipt commitments. Only the raw SSZ input goes to the independent guests.
4. Ethrex executes the [native host implementation](https://github.com/lambdaclass/ethrex/tree/fc798864956e4c298c993d1926af38a817e3c0ec/crates/guest-program-v2). With `--eels`, the [Ethereum execution specification](https://github.com/ethereum/execution-specs/releases/tag/tests-zkevm%40v21.0.7) executes it too. The [local SSZ calculation](request.mjs) must match the first 32 bytes of every result. Byte 32 must be 1. The remaining fields must identify Sepolia 11155111 and Amsterdam 0x1501, both little-endian. The 43-byte result is an execution verdict and a request commitment. It does not contain an independent list of receipt logs or account balances.
5. The Geth-backed proof reader rechecks the block and reconstructs the requested state reads. If any selected check fails, no partial report is emitted. Lack of evidence never authorizes another transaction.

A historical root cannot establish fresh [weak subjectivity](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/). This test has no proof of the organizations behind the endpoints or continued data availability. It establishes neither multi-operator liveness nor censorship resistance.

## Build the native host

Use Linux x86-64 in a private directory with an ordinary unprivileged account. The recorded build used Rust and Cargo 1.100.1, Python 3.10 for preparation, Node 24.20.0 and Go 1.27.5. Complete the [parent dependency and historical input setup](../onboard/README.md#repeat-the-public-controls) first. Start at the repository root. The network commands below contact GitHub and the Cargo registry.

~~~sh
set -eu
umask 077
d=release/sepolia/replay/diverse
work=$(mktemp -d)
sha256sum -c "$d/SHA256SUMS"
revision=fc798864956e4c298c993d1926af38a817e3c0ec
curl --fail --proto '=https' --max-filesize 67108864 --max-time 240 \
  "https://codeload.github.com/lambdaclass/ethrex/tar.gz/$revision" -o "$work/ethrex.tar.gz"
python3 "$d/ethrex/prepare.py" "$work/ethrex.tar.gz" "$work/host"
(cd "$work/host" && cargo fetch --locked && cargo build --offline --locked --release -j 3 -p caw-ethrex)
export CAW_ETHREX="$work/host/target/release/caw-ethrex"
export CAW_ETHREX_SHA256=$(sha256sum "$CAW_ETHREX" | cut -c 1-64)
~~~

[Preparation](ethrex/prepare.py) checks the source tarball digest and the registry dependencies against the upstream lock. It stages six crates, omits an unused zkVM target dependency and a test oracle, and adds the [stdin wrapper](ethrex/main.rs). No upstream Rust source is patched. Keep the build directory apart from the archive. Record the binary digest in your own custody. The digest detects later substitution. It cannot certify an untrusted compiler or binary. Do not run an executable supplied by the archive. The Rust host uses no proof system or remote verifier.

## Repeat the two historical controls

Set `CAW_ONBOARD_INPUTS` to an absolute directory containing the 35 historical committee files in `history/` and the two SSZ and two finality files in `stateless/`. The same ZIP as #78 works. Prepare the optional [EELS Python environment](eels/README.md) separately and set `CAW_EELS_PYTHON` to its absolute Python path and `CAW_EELS_SOURCE` to the absolute extracted specification src directory. Preserve the host directory when following the Python recipe.

~~~sh
export CGO_ENABLED=0 GOWORK=off GOTOOLCHAIN=local GOPROXY=off
pin=87fd8b88f49d184d5fbede51043d21bf87030214f05771f1f7f60ff359737e49
inputs=$CAW_ONBOARD_INPUTS/stateless
node "$d/verify.mjs" "$d/live" "$pin" "$d/bridge" "$CAW_ONBOARD_INPUTS/history" \
  "$CAW_ETHREX" "$CAW_ETHREX_SHA256" --eels "$CAW_EELS_PYTHON" "$CAW_EELS_SOURCE" \
  12332195 "$inputs/12332195.json" "$inputs/12332195.ssz" 12ee99a151bb96ca27ecf26e8e7959a1daa717cb1c83fb233f2576f62956ed73 \
  12333044 "$inputs/12333044.json" "$inputs/12333044.ssz" 9c6de881db021f0730871f7c3eae3f609351354a16992867cf8d91c87eae672d
export CAW_EXTERNAL_ARCHIVES=$CAW_ONBOARD_ARCHIVES
node --test --test-concurrency=1 "$d"/*.test.mjs
~~~

Compare with [the public report](verified.json). Build paths and toolchains can change the local binary hash. Check for skipped tests. `CAW_ONBOARD_ARCHIVES` is the pair of reconstructed block folders from #78. Omitting the entire `--eels` option requests Geth and Ethrex only. A failed EELS check never triggers that mode automatically.

## Collect a later proof for a fresh enrollment

Follow [the external enrollment procedure](EXTERNAL.md). Keep its fingerprint separately. Wait for a later finalized update at least four execution blocks beyond your checkpoint. The current bridge expects adjacent slots at the historical endpoints and a descendant signature in the same committee period. It rejects missing or conflicting evidence. For an expired period start with a new enrollment.

~~~sh
node "$d/collect.mjs" --online "$observation" "$fingerprint" "$beaconOrigin" "$rpcOrigin" "$newBridge"
node release/sepolia/replay/onboard/history.mjs --online "$newPeriods" \
  "$newBridge/finality.json" "$newBridge/link.json" "$beaconOrigin"
node "$d/bridge.mjs" "$observation" "$fingerprint" "$newBridge" "$newPeriods"
~~~

The online steps reveal the requested period range and block interests to the selected services. Run the offline reader with those four inputs in place of the historical examples. Keep finality and stateless inputs for the target block. One to four distinct heights are supported within the existing history bounds. A version change, fork or skipped slot may require new evidence or a reviewed implementation change.

## Funded mode

For a single real funded target, insert `--funded DESCRIPTOR` after the engine options and before the height. Supply the [private lookup](../onboard/README.md#recover-a-funded-account) on standard input. Add `--supplement FILE` after the descriptor only if missing trie nodes or bytecode are needed for the additional reads. A supplement cannot repair failed block execution. Only the account reader consumes the lookup. Keep the resulting names, addresses and amounts private. The public examples contain no funded CAW action. Full public funded recovery remains blocked pending an approved, deployed test instance.
