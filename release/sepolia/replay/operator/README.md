# R-02 · historical Sepolia handoff for a second operator

This kit checks Ethereum evidence for **block 12,332,195** without a wallet. It compares four sets of receipt responses with two local receipt encoders. It also reconstructs the execution input from a separately collected prestate and retries a missing first archive. No RPC is needed during verification. The target contains public Ethereum transactions. No CAW deployment or funded user action is established.

For ahdmesh, WD-27 or another reviewer, the useful result is the first point where your evidence differs. An incomplete input set is worth reporting. Please use the [short report](REPORT.md). The [candidate evidence table](EVIDENCE.md) covers the remaining public decisions. An offline reproduction does not give public exercise credit.

## Decide what you can verify

1. **Choose trust off the archive machine.** Record the chain, observation time, source, slot and full root independently. For current state, use your own verified consensus client with a recent weak-subjectivity checkpoint, or authenticate a recent finalized root via a separately trusted operator and confirm it against another independent view. Document freshness, the finalized execution hash and any shared infrastructure. Stop on disagreement or an unverified choice. Do not import a key or a trust policy supplied with the evidence.
2. **Separate the historical control.** This dated comparison recognizes only the [historical Geth bootstrap](../onboard/history.mjs), slot 9,032,384. Supply its root as `HISTORICAL_ROOT` yourself after checking where it came from. If you rely only on the repository, label the run *relative to the repository anchor*. A different selection stops this comparison. It never silently changes the anchor. For a new, independently sourced current checkpoint, start with [external onboarding](../diverse/EXTERNAL.md) instead. There is no current-head option here.
3. **Measure independence.** Use a machine and sources you operate. Choose your own trusted code revision and operator toolchain, acquire your own inputs and compare with the retained control. Record overlap. Two endpoints, environments, directories, encoders or VMs under one operator do not count as two operators. An archive digest identifies bytes. Chain trust and operator identity require separate evidence.

## What to provision

Start from this review commit, on top of [the immutable #98 reference](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/95e08088c27382741b45e34399eab2b64433e959). Keep the checkout, tools, independent pins, inputs and outputs separate. Use Linux, LF and absolute paths. Use the [Geth and Node setup](../checkpoint-cases/README.md), [Ethrex build](../diverse/README.md) and [EELS setup](../diverse/eels/README.md). Fetch dependencies in a separate preparation step. Review executables locally. No binary comes from the observations zip.

| Component | Local lock |
|---|---|
| Node 24.20.0 | Run `npm ci --ignore-scripts` in `integration/local-console`, `integration/local-console/registration` and `release/sepolia/browser`. The console and browser resolve ethers 6.16.0. Registration supplies `@noble/post-quantum` 0.8.0 for the continuity reader. |
| Go 1.27.5 | go-ethereum v1.17.11. Populate both module caches, then use local offline builds. |
| Ethrex | Upstream `fc798864956e4c298c993d1926af38a817e3c0ec`. The pinned preparation script checks the tarball. Build with Cargo locked and verify your own executable digest separately. |
| EELS | execution-specs `4721bbed3f58027479ff930ba09e8c2ef7fd669e` and Python 3.12.16. Use its hash-locked requirements. The preflight checks the source tree and installed versions. |
| Packaging | Python 3.10.12 standard library. No package installation by the transport. |

The preflight verifies eleven dependency and input lockfiles and imports each of the three installed Node libraries. For extended replay, install the same three trees in the separate clean observer checkout. Include `--observer "$OBSERVER"` on `preflight.py` to check its pinned revision, files and installed dependencies as well. It also checks both Go module caches. It cannot establish that the host is clean or that a local digest came from a trustworthy source. Verify the fresh builds and isolate networking independently. Use `CAW_ETHREX`, `CAW_ETHREX_SHA256`, `CAW_EELS_SOURCE` and `CAW_EELS_PYTHON` from your own provisioning. Never load environment variables or commands from evidence files.

## Bring or collect the data

There are two routes. Record which route you used. Keep all raw files private until separately reviewed for sharing.

* **Retained comparison.** Receive the data-only zip and its expected digest separately from the operator. Compare with [this observation record](reference.json) if reproducing that capture. Use the verified witness digest from the same record as `WITNESS_SHA256`. The zip contains the original control and public inputs only. It does not contain the reviewer tools, a trust file, an approval or any signing material.
* **New collection.** Use the [committee batch instructions](../checkpoint-cases/README.md) for 35 files. Check `periods.sha256`. Obtain the [older stateless control](../onboard/README.md) at the target height and compare its digest independently. Differences in batch serialization or the old control must be resolved separately. Do not change the pins to fit. Then use the following optional public, read-only requests on the **online collection host**. Use a new private folder per run. Start with the plan command in [the witness guide](../portable-inputs/README.md) if you want to fill requests individually from your own sources. A new collection may be slow or unavailable. The CLI collector supports the two documented execution endpoints. Record whether the requests came through shared services.

```sh
set -eu
umask 077
r=release/sepolia/replay
op="$r/operator"
work=$(mktemp -d)
obs="$work/queries"
for section in main state; do
  if [ "$section" = main ]; then set -- "$obs"; else set -- --state "$obs/state"; fi
  # Code 2 preserves unavailable sources. Check every observation record.
  python3 -B "$op/observe.py" --online "$@" panda thirdweb publicnode tenderly || {
    rc=$?
    [ "$rc" -eq 2 ] || exit "$rc"
    echo "Some requests failed. Inspect this collection before continuing."
  }
done
node "$r/portable-inputs/prestate.mjs" --online 12332195 thirdweb "$work/witness"
node "$r/portable-inputs/plan.mjs" 12332195 "$work/witness" > "$work/plan.json"
python3 -B "$op/packet.py" pack "$PERIODS" "$obs" "$work/witness" "$RETAINED_SSZ" "$work/observed.zip"
```

Confirm the plan has no missing requests. Record its `inputSha256` as your expected witness digest, then compare it with an independently obtained control or your own reconstruction. The retained file remains a separate, exact comparison. Keep the transfer digest outside the package. Never accept only a digest from the same unverified download.

## On the offline operator machine

Run from the repository root. Use a clean environment with only the reviewed tools and offline dependencies. Put the zip in `MEDIA`, its separately checked digest in `MEDIA_SHA256`, and set the two independently recorded values above. Do not mount the evidence over the code, Go modules or any interpreter path. The unpacker accepts a bounded, canonical, uncompressed input set and creates a new folder. It does not run any file from the package.

```sh
set -eu
umask 077
export GOTOOLCHAIN=local GOWORK=off GOPROXY=off CGO_ENABLED=0
export GOMAXPROCS=2 GOMEMLIMIT=192MiB
export PYTHONDONTWRITEBYTECODE=1
unset NODE_PATH NODE_OPTIONS PYTHONPATH PYTHONHOME GOFLAGS
op=release/sepolia/replay/operator
out=$(mktemp -d)
data="$out/inputs"
sha256sum -c "$op/toolchain.sha256"
python3 -B "$op/preflight.py" > "$out/tools.json"
python3 -B "$op/check_packet.py" "$MEDIA" "$MEDIA_SHA256" > "$out/controls.json"
python3 -B "$op/packet.py" unpack "$MEDIA" "$MEDIA_SHA256" "$data" > "$out/received.json"
(cd "$data" && sha256sum --quiet -c SHA256SUMS)
set -- --historical "$HISTORICAL_ROOT" "$data/periods" "$data/observations" \
  "$data/witness" "$WITNESS_SHA256" "$data/control.ssz"
node "$op/controls.mjs" "$@" > "$out/negative.json"
node "$op/verify.mjs" "$@" > "$out/recovered.json"
node "$op/status.mjs" > "$out/gaps.json"
sha256sum "$out/recovered.json"
```

Controls use changed, in-memory copies of the real inputs and a separate empty directory. A missing or changed response is different from a recorded provider failure. The run requires exact requests, all four sets of receipts and at least two complete history and before/after proof responses. It checks every supplied proof. Incomplete providers stay labeled `INCOMPLETE`. If a required check fails, stop and record the first problem. No positive result should be inferred from an empty output file.

## How to read the result

* The bootstrap walk covers 338 rotations. The two path observations share a first hop through 12,342,693 and proof block 12,334,502. Indices 4,679 and 4,740 bind child 12,332,134 and target 12,332,195. The R-02 starting slot is **11,789,184**. A 495-participant update was checked at historical time 1797205661. This clock never certifies present freshness.
* The collected witness differs from the older SSZ. The request, body, withdrawals, transaction order and parent headers agree. Only the order of 4,305 state nodes and 169 code entries differs. Compare bytes with multiplicity, and execute the **new unmodified input**. No sorting of transactions, receipts or VM inputs is allowed.
* Four ordered RPC receipt sets match the consensus bytes regenerated by Geth and EELS. Ethrex is a third execution check. Count 105 unique receipts once, 101 successful, four reverted and 285 logs. Cumulative billed gas is 60,663,023. The header uses the larger of 17,974,497 execution gas and 44,160,390 state gas. The two quantities serve different purposes.
* Check the beacon-root ring at the parent and target against the two verified state roots. This system-contract comparison establishes no funded username or user balance. The first recovery location is intentionally absent. The second is reconstructed locally. Preserve both outcomes. Do not add this historical block to the [four-block totals](../continuity/README.md).
* No observer in this reference independently authenticated the initial root, operated a second archive or confirmed a public CAW installation. A verifier still needs its own authenticated trust choice and an independently operated archive. Do not report a pilot, public acceptance or general recovery from this result.
