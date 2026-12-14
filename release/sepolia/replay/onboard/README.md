# Recovering a funded name from an archive

**Review build · Sepolia only · read only.** [Recorded results and open issues](HANDOFF.md) · [Parent](../independent/README.md) · [Journal preview](../../../../sites/focus/README.md)

A replacement archive can supply a block body, witness and missing state. It cannot choose your trust source, deployment, action or target height. No wallet connection, resend or transaction submission is part of recovery. A failure means **INCOMPLETE**. It tells you nothing about whether a payment went through.

## What to keep separately

1. Your own recent finalized Sepolia beacon root from an independently synchronized client, or the Ed25519 public key of a publisher whose identity and operating practices you authenticated elsewhere. Verify the chain, clock and finality status before enrolling. A publisher can lie. Two URLs can have the same operator. The program cannot check how you obtained the root or key.
2. The checkpoint receipt, **its SHA-256 fingerprint recorded separately**, and the exact history link. A backup that can replace the fingerprint can also replace your decision. Keep the latest fingerprint under your own control. There is no global rollback service, automatic renewal or recovery of a lost trust decision.
3. Your approved deployment descriptor, its independently checked SHA-256 and your original authorization digest. No seed phrase or private key. Knowing only your username or a transaction hash is insufficient.

The historical path uses [Geth's Sepolia configuration](https://github.com/ethereum/go-ethereum/blob/v1.17.11/beacon/params/networks.go) as an additional starting point. Its embedded root is old. [Ethereum's weak subjectivity requirement](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/) still applies. Matching a historical chain or several remote responses does not enroll a new user. No CAW operator or project key is a default authority.

## Repeat the public controls

Use a private Linux directory, Node 24.20.0 and Go 1.27.5. Follow the [locked dependency setup](../recovery/README.md#check-the-review-package), including the parent Geth module. From the repository root, populate the separate light-client dependency cache while online. Review the module checksums.

~~~sh
set -eu
umask 077
r=release/sepolia/replay
z=$r/independent
v=$r/onboard
export CGO_ENABLED=0 GOWORK=off GOTOOLCHAIN=local
(cd "$v/chain" && go mod download && go mod verify && go vet -mod=readonly main.go)
export GOPROXY=off
node "$r/recovery/package.mjs"
sha256sum -c "$z/SHA256SUMS"
sha256sum -c "$v/SHA256SUMS"
work=$(mktemp -d)
pin=0xf89c36985e444f5969e2866fdc10ca61834c8cdc2c3f4e1920154f984bc7a643
node "$v/checkpoint.mjs" observe "$v/link.json" "$pin" "$work/observation" > "$work/result.json"
fingerprint=$(node -p 'require(process.argv[1]).receiptSha256' "$work/result.json")
~~~

This pin is for a **historical control only**. The observation mode refuses funded reads. There are two ways to prepare the public inputs.

- With the review input ZIP, verify its digest against the handoff, extract to an empty directory, set `CAW_ONBOARD_INPUTS` to that absolute directory and check `(cd "$CAW_ONBOARD_INPUTS" && sha256sum -c SHA256SUMS)`.
- To source the inputs independently, follow the [two-batch instructions](../independent/README.md#reproduce-from-a-separate-publication) in a separate shell. Set `examples` to that run's absolute output folder. It contains the two extracted, digest-checked fixture JSON files and the examples directory. Then run the following optional acquisition. The chosen beacon host sees your connection and requested periods. Historical best updates can change. A differing file digest requires separate investigation.

~~~sh
export CAW_ONBOARD_INPUTS="$work/inputs"
mkdir -p "$CAW_ONBOARD_INPUTS/stateless"
for n in 12332195 12333044; do
  cp "$examples/examples/$n/finality.json" "$CAW_ONBOARD_INPUTS/stateless/$n.json"
  node -e 'const data=Object.values(require(process.argv[1]))[0].engineNewPayloads[0].statelessInputBytes
    require("node:fs").writeFileSync(process.argv[2],Buffer.from(data.slice(2),"hex"),{flag:"wx"})' \
    "$examples/$n.json" "$CAW_ONBOARD_INPUTS/stateless/$n.ssz"
done
node "$v/history.mjs" --online "$CAW_ONBOARD_INPUTS/history" "$v/finality.json" "$v/link.json" https://lodestar-sepolia.chainsafe.io
~~~

From either source, reproduce the historical check and reconstruct both archives offline. The raw digests in [the test](archive.test.mjs) cover the binary inputs with the two-byte schema identifier. They do not cover the enclosing JSON.

~~~sh
inputs=$CAW_ONBOARD_INPUTS
sums=$PWD/$v/periods.sha256
(cd "$inputs/history" && sha256sum -c "$sums")
node "$v/history.mjs" verify "$inputs/history" "$v/finality.json" "$v/link.json"
export CAW_ONBOARD_ARCHIVES="$work/rebuilt"
mkdir "$CAW_ONBOARD_ARCHIVES"
for n in 12332195 12333044; do
  case $n in
    12332195) digest=12ee99a151bb96ca27ecf26e8e7959a1daa717cb1c83fb233f2576f62956ed73 ;;
    12333044) digest=9c6de881db021f0730871f7c3eae3f609351354a16992867cf8d91c87eae672d ;;
  esac
  dest="$CAW_ONBOARD_ARCHIVES/$n"
  node "$v/stateless.mjs" "$v/link.json" "$work/observation" "$fingerprint" \
    "$inputs/stateless/$n.json" "$inputs/stateless/$n.ssz" "$digest" "$dest"
  node "$v/recover.mjs" beacon "$v/link.json" "$work/observation" "$fingerprint" "$n" "$work/missing" "$dest"
done
export CAW_CAPTURE="$CAW_ONBOARD_ARCHIVES/12332195"
export CAW_PORTABLE_BLOCK="$CAW_ONBOARD_ARCHIVES/12333044"
(cd "$r/geth" && go test -count=1 -mod=readonly -v ../onboard/witness.go ../onboard/witness_test.go)
node --test --test-concurrency=1 "$v"/*.test.mjs
~~~

Set `CAW_RECOVERY_DATA` from the [disposable local exercise](../recovery/README.md#regression-tests) before that last command for the local funded controls. Check skipped counts. Those private test files do not belong in the public ZIP. The tests build partial canonical tries from captured storage words and code, including the fixture name preimages needed by the short-string getter. They replace the Anvil roots. They do not prove public execution or finality.

## Enroll a recent checkpoint

Use a fresh history link from [anchor.mjs](../independent/anchor.mjs), with the intended heights included in its target list. Independently verify a recent finalized beacon root. The client re-hashes the bootstrap and checks the execution parent under it. Use **one** of the following, with a new receipt path. The clock must be within 3,600 seconds of the checkpoint slot. This hour is an application policy.

~~~sh
node "$v/checkpoint.mjs" node "$link" "$beacon" "$receipt"
node "$v/checkpoint.mjs" publisher "$link" "$beacon" "$receipt" "$publicKey" "$signature"
~~~

The publisher signs the UTF-8 output of [statement](checkpoint.mjs), a compact JSON array followed by one LF. Fields in order are the literal `community.caw/sepolia/checkpoint/1`, numeric chain ID 11155111, the fixed Sepolia genesis validators root, numeric finalized slot, beacon root and execution parent hash. Roots use lowercase 0x hex. Key and signature use 64 and 128 lowercase hex characters without a prefix. No signing service is included. The caller authenticates the publisher key separately and retains the printed receipt fingerprint. Reopening checks that fingerprint, signed statement, original enrollment time and exact link bytes. It authorizes **only that historical read** and never promotes an old checkpoint to fresh trust.

## Recover a funded account

The approved deployment, finality bundle and selected signed action must exist first. This path is **BLOCKED for public CAW** until deployment and independent evidence exist. No example pretends to supply them.

~~~sh
node "$v/stateless.mjs" "$link" "$receipt" "$fingerprint" "$finality" "$ssz" "$inputDigest" "$archive"
node "$v/recover.mjs" funded "$link" "$receipt" "$fingerprint" "$height" \
  --deployment "$descriptor" "$archive" < "$privateLookup"
~~~

The first command supports Amsterdam 0x1501 binary stateless inputs up to 16 MiB. It extracts transactions, withdrawals and witness data, uses the authenticated header and reconstructs receipts by local execution. It checks the resulting roots. This is a bounded importer, not a general SSZ validator. For a complete archive already containing block.json, receipts.json, witness.json and finality.json, skip that command. The second accepts one to four directories in priority order. Every attempt starts clean. It requires a successful selected transaction, exact signed intent, runtime pins, before and after proofs, ordered getters and matching account reports from a second verification. No inclusion-only fallback.

The private lookup is at most 1,024 bytes of JSON with exactly three fields. Use `kind` equal to `funded`, `deploymentSha256` as 64 lowercase hex characters and `digest` as a 0x-prefixed 32-byte value. Do not send it to the archive. If the witness lacks untouched state, use `--supplement` immediately before the archive directories to require supplement.json in each directory. Only trie nodes in `state` and bytecode in `codes` as hex arrays are accepted. Responses and claimed balances cannot stand in for missing nodes.

Amounts are test CAW. Available includes pending rewards. Stake is separate. Lifetime earnings are historical totals and must not be added a second time. Reports can expose names, balances, activity and addresses. Keep reports and command history private. Public logs and network metadata remain linkable. These tools do not restore keys, DMs, lost intent, or a wallet. No broadcast, fee change, custody change or website deployment occurs.
