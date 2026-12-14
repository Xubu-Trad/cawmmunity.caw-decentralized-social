# Check an older CAW recovery checkpoint and replace a missing archive

**PREPARATION · Sepolia controls only · external trust required · public CAW acceptance 0/12 NOT_RUN**

[Results and limits](HANDOFF.md) · [Restore a saved intent](../recovery/) · [Portable state proofs](../portable/) · [Release criteria](../../review/stages.md)

A missing result is a reason to check the chain before doing anything else. Keep the original intent outside the archive. No command here connects a wallet, signs, resends, changes permissions or establishes current username ownership.

## Which question are you answering?

| Question | Evidence required | Where verification stops |
| --- | --- | --- |
| Is the old starting root on the history I selected? | A separately trusted beacon root and its execution parent, the matching SSZ bootstrap, three history proofs and the older bootstrap | The choice of the later checkpoint remains external. |
| Did this signed transaction make it into the block? | The historical link, a signed light client chain, every transaction and receipt, the original signing hash and sender | Inclusion and outcome. A successful receipt alone cannot authorize an account. |
| Can I rerun the block after losing the first archive? | The same commitments plus a sufficient state witness and linked ancestor headers | Full block replay. A missing witness fails this mode. |
| Can I restore a funded CAW action? | Full replay, original funded digest, independent deployment descriptor and the matching ordered funded reads | The parent funded checks still apply. There is no public CAW deployment in these examples. |

## Where trust starts

Authenticate a recent finalized checkpoint independently, for example using your own continuously synced consensus and execution clients or another operator you trust who obtained it independently of the archive. Compare the network, the finalized epoch boundary slot, the full beacon block root and its committed parent execution hash over a second channel. Resolve disagreements before proceeding. Do not take these values from a recovery directory, an RPC majority or a sponsor. [Ethereum explains the initial trust assumption](https://ethereum.org/developers/docs/consensus-mechanisms/pos/weak-subjectivity/).

The literals below reproduce a historical experiment. Copying them from this repo exercises the code without independent checkpoint selection. For a different checkpoint, use a matching Gloas link collected for that checkpoint. A historical observation time is used only to repeat a historical check.

1. The [light client](../../observer/finality.mjs) hashes the bootstrap's beacon header under the external root, proves its committee and checks the Gloas execution branch against the second pin.
2. [anchor.mjs](anchor.mjs) recomputes every execution header hash. Under each authenticated state root it checks the [EIP-2935 contract](https://eips.ethereum.org/EIPS/eip-2935), code hash and storage proofs. Only preceding blocks within the 8,191-block ring are eligible. Three hops cover 17,294 blocks. The same walk commits to both target block hashes.
3. The terminal header must be exactly one slot after the requested old checkpoint. Its [parent beacon root](https://eips.ethereum.org/EIPS/eip-4788) determines the starting root. The reader verifies the old bootstrap at that slot, two committee rotations, finality signatures and the target execution header. The result must match the block independently reached on the backward walk.
4. Each archive is checked in a fresh private directory. Inputs from separate attempts are never combined. The reader ignores acquisition labels and any asserted verification status. It reconstructs the transaction and receipt tries, senders, log positions, receipt gas and blooms. Replay additionally runs the pinned Geth verifier and compares the original intent's outcome.

The historical walk allows one to four target heights, at most four history windows and adjacent slots at the two endpoints. The parent handles at most two forward rotations. These bounds can expire. No skipped-slot inference, unlimited archive search, live checkpoint refresh or choice between conflicting forks is provided.

## Reproduce from a separate publication

Use Linux with LF files, Node 24.20.0 and Go 1.27.5. Follow the [locked dependency setup](../recovery/README.md#check-the-review-package) first. Populate the Go module cache before disconnecting. Run from the repository root.

~~~sh
set -eu
r=release/sepolia/replay
z=$r/independent
out=$(mktemp -d)
export CGO_ENABLED=0 GOWORK=off GOTOOLCHAIN=local GOPROXY=off
node "$r/recovery/package.mjs"
sha256sum -c "$z/SHA256SUMS"
beacon=0xed2e6e28caefa37b65bce61616ad553996d3c1a7a049ed1d1fef562f4a184a67
execution=0x1b8ceb9465d35b130e664f1d39b40d411f132e1598f59b6c5d57a9d3f089ff33
link=$z/link.json
node "$z/anchor.mjs" verify "$beacon" "$execution" "$link" > "$out/link-result.json"
root=$(node -p 'require(process.argv[1]).startingRoot' "$out/link-result.json")
node "$z/sepolia-examples.mjs" "$root" "$out/examples"
~~~

The [eth-act project](https://github.com/eth-act/eip-8025/blob/main/PROGRESS.md) links a [public Sepolia archive](https://pub-afa6b160acfb4919bda1d0e2a00b5b77.r2.dev/testnets/sepolia/index.html) of stateless execution inputs. Download only the two specified batches, about 151 MiB combined. The archive host can see the requested batches and connection metadata. The [reviewed digests](fixtures.mjs) fix the compressed bytes and the individual members. These hashes check the transport. The checkpoint and execution checks establish chain consistency.

~~~sh
base=https://pub-afa6b160acfb4919bda1d0e2a00b5b77.r2.dev/testnets/sepolia/exports/batches
mkdir "$out/batches"
for batch in 12332100-12332199.tar.zst 12333000-12333099.tar.zst; do
  curl --proto '=https' --fail --max-filesize 90000000 --max-time 240 \
    "$base/$batch" --output "$out/batches/$batch"
done
~~~

Disconnect now. Use only the two fixed batch files and checked-in controls. The importer processes the input's SSZ schema 0x1501 and verifies the chain, fork, payload references and selected fixture digest. It takes signed transaction bytes, withdrawals, state nodes, code and ancestor headers from the fixture. It ignores the publisher's advertised execution result. [restore.go](restore.go) executes against a fresh in-memory database and materializes receipts. This is a bounded importer for two concrete versions of the [proposed stateless format](https://eips.ethereum.org/EIPS/eip-8025). It does not validate a ZK proof, the whole Engine API envelope or general EIP-8025 conformance.

~~~sh
for n in 12332195 12333044; do
  batch=$(node -e 'import("./"+process.argv[1]+"/fixtures.mjs").then(m=>console.log(m.fixtures[process.argv[2]].batch))' "$z" "$n")
  node "$z/extract.mjs" "$n" "$out/batches/$batch" "$out/$n.json"
  node "$z/restore.mjs" "$beacon" "$execution" "$link" \
    "$out/examples/$n/finality.json" "$out/$n.json" "$out/$n"
  node "$r/portable/archive.mjs" rebuild beacon "$root" "$out/$n" "$out/proof$n"
  node "$r/portable/archive.mjs" verify beacon "$root" "$out/proof$n"
  sha256sum "$out/proof$n/beacon-reads.json"
done
for i in 0 76; do
  node "$z/recover.mjs" replay "$beacon" "$execution" "$link" \
    "$out/unavailable" "$out/12333044" < "$out/examples/selector-$i.json"
done
~~~

Expect the first directory to be incomplete. The second should recover index 0 as SUCCESS and index 76 as REVERTED. Both are verified historical outcomes. The selector carries the original signing hash and sender. A mined transaction hash cannot substitute for that pair. For funded mode add `--deployment FILE` immediately after the link and use a [funded selector](../recovery/README.md) on stdin. The same archive must also contain `funded-reads.json`. A missing original digest remains unresolved.

## Optional online checks

The caller chooses each service. A provider can record connection details, timing and block selection. No user selector, CAW digest or wallet is required. The [Tatum gateway](https://docs.tatum.io/changelog/tatum-rpc-gateway) can route across providers. The [Sepolia registry](https://github.com/ethereum-lists/chains/blob/master/_data/chains/eip155-11155111.json) lists public peers. Distinct DNS names do not establish separate machines or ownership.

~~~sh
node "$z/corroborate.mjs" --online "$beacon" "$execution" "$link" \
  https://ethereum-sepolia-beacon-api.publicnode.com \
  https://sepolia.gateway.tenderly.co https://sepolia.drpc.org
node "$z/anchor.mjs" collect "$beacon" "$execution" "$out/fresh-link.json" \
  https://lodestar-sepolia.chainsafe.io https://rpc.sepolia.ethpandaops.io \
  11771904 12315964 12333044 12332195
for n in 12332195 12333044; do
  node "$z/acquire.mjs" --online receipts https://ethereum-sepolia.gateway.tatum.io \
    "$root" "$out/examples/$n/finality.json" "$out/tatum$n"
  node "$z/acquire.mjs" --online receipts https://sepolia.gateway.tenderly.co \
    "$root" "$out/examples/$n/finality.json" "$out/tenderly$n"
done
~~~

Corroboration re-hashes a canonical, finalized, non-optimistic beacon response and three consecutive headers per execution service. It checks both services' reported finalized heights cover the child. The reported finalized heads are observations. No service can override the supplied pins. Historical endpoints can stop serving these inputs. Each collector requires a new destination. A replay-capable RPC source may be tried by replacing `receipts` with `replay` and selecting a fresh destination. This requires the same service to supply the execution witness.

## Offline comparison and tests

~~~sh
node "$z/recover.mjs" inclusion "$beacon" "$execution" "$link" \
  "$out/unavailable" "$out/tatum12333044" < "$out/examples/selector-0.json"
export CAW_EARLY="$out/tatum12332195" CAW_LATE="$out/tatum12333044"
export CAW_OTHER="$out/tenderly12333044" CAW_RESTORED="$out/12333044"
export CAW_BATCHES="$out/batches"
node --test --test-concurrency=1 "$z"/*.test.mjs
(
  cd "$r/geth"
  for prefix in '' tatum tenderly; do
    CAW_CAPTURE="$out/${prefix}12332195" CAW_PORTABLE_BLOCK="$out/${prefix}12333044" \
      go test -count=1 -mod=readonly ../independent/roots.go ../independent/roots_test.go
  done
)
~~~

Require zero skips for the complete exercise. Without the environment variables, fixture-dependent tests explicitly skip. The Go checks use the pinned Geth implementation, so they are a second data path within one client family. The [handoff](HANDOFF.md) lists the observations and the independent operator exercise that remains open.
