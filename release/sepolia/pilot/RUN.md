# Reproduce the funded pilot review

Use a clean Linux checkout, Bash, LF source bytes and a private work directory **outside** the checkout. Review the source and its locks before building. These exercises use disposable signers on loopback, read-only public fixtures and independent build tools. They require no user wallet, keys, passwords, transaction signatures or real assets. Do not use any personal signer or deploy anything.

## 1. Identify the candidate

Use the exact source commit and its Git tree from [the report](REPORT.md). Check the Git references independently. For the two-commit review branch immediately after the freeze, the report commit's parent is the source, which itself directly follows PR #81. Compare the two files added by the report commit, with no other changes allowed. If reviewing a later branch tip, first select the exact report revision.

~~~bash
set -euo pipefail
umask 077
r=release/sepolia
p=$r/pilot
j=$r/browser/pilot
v=$r/replay
e=sites/edition
work=$(mktemp -d)
source_rev=$(git rev-parse HEAD^)
source_tree=$(git rev-parse "$source_rev^{tree}")
test "$(git rev-parse "$source_rev^")" = 8db517ff48884b2aa2edaf11fadd989aa448c2f5
git diff --name-status "$source_rev" HEAD
git status --short
for dir in integration/local-console integration/local-console/registration "$r/browser"; do
  npm ci --prefix "$dir" --ignore-scripts
done
node "$p/package.mjs" verify "$source_rev" "$source_tree"
if node "$p/package.mjs" --require-ready "$source_rev" "$source_tree"; then
  echo 'Unexpected stage advancement' >&2
  exit 1
else
  test "$?" = 2
fi
~~~

Use a new checkout for this step. Check all three dependency locks before installation. Verification reconstructs the Git tree, SHA-256 inventories, decision and authority summaries, evidence bindings, earlier package identifiers and real stage gate. It does **not** rerun the EVM, prove a remote reference, authenticate a human or advance the stage. The two generated records are outside the source tree. Compare the report and manifest through a separate channel. Use a plain checkout with no symlinked dependencies or extra source files.

## 2. Build from source

This run used Node 24.20.0, Anvil 1.5.1-stable, Go 1.27.5, Python 3.10.12 for orchestration and Playwright 1.58.0 with Japanese fonts. Use Python 3.12 for the isolated EELS environment. Follow the [funded build](../README.md#reproduce-the-funded-candidate) and [receipt setup](../replay/receipts/README.md) for dependencies. Keep verification inputs separate. Use the Go module locks in the Geth and consensus readers. Verify the source and provenance of every binary separately.

~~~bash
verifier="$work/verifier"
git clone --quiet https://github.com/skalenetwork/mldsa-solidity.git "$verifier"
git -C "$verifier" checkout --quiet 088fee22dcacfc788fbf79bcc1b62daf4f26a5cf
node "$r/review/contracts.mjs" "$verifier" --print > "$work/contracts.json"
cmp "$r/review/contracts.json" "$work/contracts.json"
node "$r/browser/adapter/artifacts.mjs" "$verifier" "$work/four.json"
sha256sum "$work/four.json"
node "$r/check.mjs"
node "$r/review/package.mjs"
node "$r/browser/adapter/package.mjs"
node "$p/decisions.mjs" > "$work/decisions.json"
node "$p/rights.mjs" > "$work/rights.json"
sha256sum "$work"/{contracts,decisions,rights}.json
~~~

The compiler command without `--print` verifies the stored JSON internally and prints a status line. Use `--print` as shown to compare the complete JSON bytes separately.

Expected SHA-256 digests for this source

| Artifact | SHA-256 |
| --- | --- |
| Contract record | `41a8810c265b92460c09498d1968f6ae54ab891d9711354cf6b1487568939699` |
| Four compiled artifacts | `7b4032920e82582ff5d5e5cf5957e4f9ead8396e96101a94d823b900efd59bb7` |
| Decision comparison | `61aa278fab184d1daee4861cbdf46e2a151fb413ceaf19b5ee15f4b6d57459a7` |
| Authority inventory | `924f07b528cff2a985187155186b441069cf08201886b3e3491f0c8a400cf331` |

## 3. Exercise economic and account behavior locally

~~~bash
node "$r/funded-rehearsal.mjs" "$verifier"
node "$p/handoff.mjs" "$work/four.json" > "$work/handoff.json"
cmp "$p/results/handoff.json" "$work/handoff.json"
for n in 1 2 3; do
  node "$p/measure.mjs" "$work/four.json" > "$work/gas$n.json"
  node "$p/three.mjs" "$work/four.json" > "$work/three$n.json"
done
node "$p/budget.mjs" "$work"/gas{1,2,3}.json > "$work/budget.json"
for seed in 731 1653 20261214; do
  node "$p/ledger.mjs" "$work/four.json" "$seed" > "$work/seed$seed.json"
  cmp "$p/results/seed$seed.json" "$work/seed$seed.json"
done
node "$p/asset.mjs" 0xee2e8f6c512ea1039e35ca6c30e540b7452264ca09e65ea212dc3be37370f55c > "$work/asset.json"
cmp "$p/results/asset.json" "$work/asset.json"
~~~

Compare the accounting invariants, refusal reasons, receipts, gas bounds and end states in [results](results), not timestamps or random wallet data. The gas trials use fresh keys. Within each three-person run, both local nodes must agree at every step. Check the final withdrawal and both refusals. Neither node represents an independent person. The historical token exercise uses a supplied Ethereum mainnet root **only for a read-only, offline comparison**. See [the registration question](RULES.md). It authorizes no real token interaction.

## 4. Repeat the Sepolia funding measurement without a wallet

Get the [fixed inputs and Go dependencies](../replay/onboard/README.md#repeat-the-public-controls), [native execution build](../replay/diverse/README.md#build-the-native-host), [independent inputs](../replay/independent/README.md#reproduce-from-a-separate-publication) and [three-client controls](../replay/receipts/README.md#reproduce-the-historical-run). Use absolute paths. Set `CAW_ONBOARD_INPUTS` to the historical inputs directory, `CAW_ETHREX` and `CAW_ETHREX_SHA256` to the separately built and reviewed binary and its fingerprint, `CAW_EELS_SOURCE` to the pinned EELS source directory and `CAW_EELS_PYTHON` to its isolated interpreter. Check the pins in the parent instructions. The reference run used Geth 1.17.11 and EELS 21.0.7. No binaries are supplied here.

The external inputs are the approximately 26 MiB history and control bundle with its original [index](snapshots/input-sha256.txt) and one 87,024,052-byte public archive batch. Do not take either as an authority on the starting root. The following optional network request acquires just the latter. It reveals the batch range and your IP to the archive. You can fetch the same hash from another source.

~~~bash
url=https://pub-afa6b160acfb4919bda1d0e2a00b5b77.r2.dev/testnets/sepolia/exports/batches/12339300-12339399.tar.zst
batch="$work/12339300-12339399.tar.zst"
curl --proto '=https' --fail --silent --show-error --max-filesize 90000000 --max-time 240 "$url" --output "$batch"
echo "baf0897d43ba92229b25f265476e339d826bdbe39e8e06201534803c0458621d  $batch" | sha256sum -c -
cmp "$CAW_ONBOARD_INPUTS/SHA256SUMS" "$p/snapshots/input-sha256.txt"
(cd "$CAW_ONBOARD_INPUTS" && sha256sum -c SHA256SUMS)
~~~

Now disconnect. Start with a new output path. Keep the independently obtained engine pins. The first replay below rechecks four historical heads, the public payer and three address projections, then re-executes the funding block without using an account proof for the payer in the execution path.

~~~bash
export CGO_ENABLED=0 GOWORK=off GOTOOLCHAIN=local GOPROXY=off
node "$p/repeat.mjs" "$CAW_ONBOARD_INPUTS" "$batch" "$work/history-run"
cmp "$p/results/offline.json" "$work/history-run/offline.json"
cmp "$p/results/preflight.json" "$work/history-run/preflight.json"
node "$p/restore.mjs" --recheck "$work/history-run/old/history" "$work/recheck" > "$work/later.json"
cmp "$p/results/recheck.json" "$work/later.json"
node --test "$p/pending.test.mjs"
~~~

The separate recheck replays a fifth checkpoint and the two original state proofs at block 12,340,203. Each provider response must match its own byte digest. Both decoded objects and verified account results must agree. The pending tests reconstruct a comparison of [unverified RPC observations](results/pending.json). They do not turn that comparison into a proof.

Check `summary.json` in the new directory. It is written only after every check. Compare `execution.json` with [the reference](results/execution.json). The local Ethrex digest must match the separate pin supplied to the checker. A different local build is recorded explicitly. Every other execution field must agree. The archived history branch and block data still matter. The independent execution input omits the account paths, never the [block-history contract proof](https://eips.ethereum.org/EIPS/eip-2935). A missing batch, delayed source or changed serialization merits investigation. Keep failed attempts separate.

This verifies **historical consistency under a starting assumption**. A saved root, a long chain of committee transitions and several API names do not establish an independently chosen recent checkpoint. For a fresh observation use the [onboarding procedure](../replay/onboard/README.md#enroll-a-recent-checkpoint), [public reader](../replay/beacon/README.md), your own authenticated root and an independently obtained archive. Record who chose and operated each source. Never replace a stale or conflicting root with a provider vote.

A source operator can extend the historical periods using `history.mjs --online INPUTS NEW_HISTORY TARGET_PERIOD`. The saved extension ends at period 1440. The new files alone authorize nothing. The public review tool consumes the separately verified receipt directory, periods, external receipt digest, decimal slot and root. Example with previously collected pins and a fresh output filename

~~~bash
node "$p/preflight.mjs" --online "$record" "$periods" "$digest" "$slot" "$root" "$work/account.json" panda
node "$p/preflight.mjs" verify "$record" "$periods" "$digest" "$slot" "$root" "$work/account.json" > "$work/account-result.json"
node "$p/pending.mjs" --online "$work/account-result.json" > "$work/rpc-status.json"
~~~

The optional preflight contacts one public provider and reveals the public address and the derived addresses together. For the second provider replace `panda` with `tenderly` and use a new file. The separate pending command contacts both providers with the public address. It checks chain ID and genesis, samples block heights around latest and pending balance and nonce and reports missing, changed or moving data. Exit 2 means recheck. Save that output before trying again in a fresh file. No response, including a match, grants permission, proves the absence of a pending transaction or rules out private order flow. Retain the age, state root, failures and assumptions. Recheck prices, pending transactions and runtime before any separately approved action.

## 5. Check the regression groups

Supply the earlier [independent fixtures](../replay/independent/README.md) and [portable records](../replay/portable/README.md) at absolute paths. Here `raw` contains the two restored block directories, `batches` the earlier two archive batches and `portable` the portable reader records. Set `independent` to the directory holding the two readers’ historical records from the [independent preparation](../replay/independent/README.md#reproduce-from-a-separate-publication). For this run the Tenderly pair was compared with the later Tatum response. Both an earlier and later height and the restored directory are required for those cases. The observer replay needs exactly one post-block storage path. Do not reuse a two-height tape or label an archive without storage as a complete observation. The selection below leaves the original intact.

~~~bash
for key in raw batches portable independent; do
  test -n "${!key:-}" && test -d "${!key}" || { echo "Set directory variable $key" >&2; exit 1; }
done
export CAW_EARLY="$independent/tenderly12332195" CAW_LATE="$independent/tenderly12333044"
export CAW_OTHER="$independent/tatum12333044" CAW_RESTORED="$raw/12333044"
for dir in "$CAW_EARLY" "$CAW_LATE" "$CAW_OTHER" "$CAW_RESTORED"; do test -d "$dir"; done
export CAW_PILOT_ARTIFACTS="$work/four.json" CAW_PILOT_COSTS="$PWD/$p/results"
export CAW_FUNDING_SNAPSHOT="$work/history-run/old/first/proof"
export CAW_PERIODS="$CAW_ONBOARD_INPUTS/history"
export CAW_ONBOARD_ARCHIVES="$raw" CAW_EXTERNAL_ARCHIVES="$raw" CAW_BATCHES="$batches"
export CAW_RECORDED_BLOCK="$raw/12332195" CAW_PORTABLE_BLOCK="$raw/12333044"
export CAW_STORAGE_FIXTURE=1 CAW_CAPTURE="$work/selected"
node "$r/browser/continuity/exercise.mjs" "$work/four.json" "$work/data"
export CAW_RECOVERY_DATA="$work/data"
mkdir "$CAW_CAPTURE"
cp "$CAW_RECORDED_BLOCK"/{block,receipts,witness,finality}.json "$CAW_CAPTURE/"
node --input-type=module - "$CAW_CAPTURE" "$portable/12332195/beacon-reads.json" <<'JS'
import fs from 'node:fs';
const [x,path]=process.argv.slice(2);
const tape=JSON.parse(fs.readFileSync(path));
const block=JSON.parse(fs.readFileSync(x+'/block.json'));
const rows=tape.filter(v=>v.request[1][2].blockHash===block.hash);
if(rows.length!==1||rows[0].request[0]!=='eth_getProof')throw Error('post-state proof');
fs.writeFileSync(x+'/storage.json',JSON.stringify(rows),{flag:'wx'});
JS
for group in independent accounts receipts; do
  sha256sum -c "$v/$group/SHA256SUMS"
done
node --test --test-concurrency=1 "$r/check.test.mjs" "$r"/review/*.test.mjs
node --test --test-concurrency=1 "$v"/{beacon,accounts,receipts,diverse,onboard,independent,portable,recovery}/*.test.mjs
node --test --test-concurrency=1 "$r"/observer/*.test.mjs "$v"/*.test.mjs "$r/mixed-post.test.mjs"
node --test --test-concurrency=1 "$r"/browser/{adapter,transfer}/*.test.mjs "$r"/browser/*.test.mjs
node --test sites/access/check.test.mjs
node --test --test-concurrency=1 "$p"/*.test.mjs "$j"/*.test.mjs "$e/package.test.mjs" "$v"/receipts/*.test.mjs
~~~

Use the [test record](results/qa.json) per group. These scopes overlap. Review skip counts explicitly. A missing input can skip a fixture even when the process exits successfully. A digest check alone does not re-execute an example.

## 6. Build the reading sites and Ledger

Use the same tool versions for binary reproduction. Two builds here used the same machine. A second operator still needs to repeat the build.

~~~bash
node sites/build.mjs
node sites/build.mjs --check
node sites/access/build.mjs "$work/site"
python3 -B "$j/prepare.py" --export "$work/ledger"
node "$e/build.mjs" "$work/site/preview" "$work/ledger" "$work/preview"
python3 -B "$e/pack.py" "$work/ledger" "$work/dist" --preview "$work/preview"
cmp "$p/results/artifacts.json" "$work/dist/artifacts.json"
node "$p/language.mjs" --html "$work/language-review.html"
cid=bafybeif3ast32hx5dghktbwhxgtojxd4ki3rh3rl4cez2gy3tta5kjnhbm
node "$e/recover.mjs" "$work/dist/ledger.car" "$cid" "$work/recovered"
diff -qr "$work/ledger" "$work/recovered"
node sites/access/preview.mjs "$work/preview"
~~~

Get the expected CID through a separate authenticated channel. From an extracted `sites-local.zip`, run `node sites/access/preview.mjs` at the archive root instead. Open the printed loopback address, choose English or 日本語 and switch between the Journal and developer guide. End with Enter. This manual reader has no sign-in or ability to settle transactions. Never publish its server or the test host.

For an independent reader check use a temporary, empty Kubo repository. This is **offline only**. Kubo 0.43.2 was used for the comparison.

~~~bash
export IPFS_PATH="$work/ipfs-test"
ipfs --offline init --empty-repo --profile=test
ipfs --offline dag import --pin-roots=true "$work/dist/ledger.car"
ipfs --offline pin verify --verbose
for name in entry.js index.html vale.webp wallet.css; do
  ipfs --offline cat "/ipfs/$cid/$name" | cmp "$work/ledger/$name" -
done
~~~

For the interactive local account rehearsal, run `python3 -B "$j/prepare.py" --rehearse "$work/four.json"`. The preview-only entry point is `python3 -B "$j/prepare.py" --public`. It serves on loopback. Use an isolated browser without personal wallets. For reproducible automation, run each engine sequentially.

~~~bash
for c in chromium firefox webkit; do
  python3 -B "$j/check.py" "$c" --historical --widths 320 375 390 820 1280 1440 --shots "$work/$c-saved"
  python3 -B "$j/check.py" "$c" --artifacts "$work/four.json" --widths 390 1440 --shots "$work/$c-local"
  python3 -B "$e/check.py" "$work/preview" "$work/$c-sites" "$c"
done
~~~

Install browsers, platform dependencies and CJK fonts in advance. The run used Linux WebKit GTK. Leave browser overrides unset unless supplying verified Playwright-compatible launchers. The historical browser fixture uses its recorded clock. Inspect the script before comparing it to a fresh observation. Neither the record nor an emulated phone viewport is public acceptance.
