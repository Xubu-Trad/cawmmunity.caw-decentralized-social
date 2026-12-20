# Hand the historical control to another reader

Can another reader reconstruct an interrupted history, start a fresh process, and verify the receipts and two account snapshots without contacting the first collector?

This exercise uses **test-only Ethereum Sepolia history**. It covers two separate sets of public proofs. The name, stake and earnings rehearsal still uses [invented funded names on a local chain](../block-range/logbook/GATHER.md). It needs an unrelated custodian of those trials. None of these checks deploys a contract or requests a signature.

## What travels

A data-only ZIP contains 89 JSON records and a list of their SHA-256 digests. The ZIP is kept out of the repository. The reader, checkpoint policy, operator's starting root, approved local verifier digest and the ZIP fingerprint are obtained separately. The selected root for this historical trial was [reported by WD-27](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7733948123) at slot 11,800,064. Check the full root and provenance independently. Reusing our values reproduces the control and does not independently establish trust.

| Contents | Files |
| --- | ---: |
| PublicNode historical inputs, with holes retained | 34 |
| Explicit ChainSafe supplement | 11 |
| Seven observation directories, with the sixth long link absent | 37 |
| Thirdweb proof from which to recover that missing link | 1 |
| Block from one store and receipts from another | 2 |
| Two history paths and two separate sets of account proofs | 4 |
| **Total JSON inputs** | **89** |

The test reader permits just the listed names and regular, uncompressed files. It verifies the separately supplied fingerprint before parsing and rewrites the ZIP in memory to check every byte. It rejects extra paths, a prefilled missing link, an embedded trust policy and existing output directories. A transported checksum can show that bytes arrived unchanged. It cannot show who selected them.

## Receiver

Use a reviewed, clean checkout with the Linux [operator dependencies](../operator/README.md). This subset used Python 3.10.12, Node 24.13.0 and Go 1.27.5 with Geth v1.17.11. Build and review the Go receipt verifier first using [the reproducible build command](GAP.md#verify-full-transaction-and-receipt-sets). The following values identify this historical run on Linux amd64.

| Item | Reference SHA-256 or root |
| --- | --- |
| ZIP, 23,467,160 bytes | `2da2d8247426399e891386596f3fd2422e2815335a2135bea6631b70cacd8744` |
| Starting beacon root | `0xb06ed9b7f9950036a9bcb2276aef3921d53a0498228dc14c9d1609a32dc68211` |
| Local receipt reader | `4b02a7f0ea3d5ea733e3142dce7c5060207618858472cdf945f364bde7821aa6` |

The ZIP can be opened without a network connection once the code and dependencies are present. Set the absolute variable `media` and supply independently checked values for the three variables below. Start in the repository root.

```bash
set -euo pipefail
umask 077
cd release/sepolia/replay/corroborate
export GOPROXY=off GOSUMDB=off GOWORK=off GOTOOLCHAIN=local CGO_ENABLED=0 GOFLAGS=''
: "${media:?absolute path to the data ZIP}"
: "${zip_sha:?expected ZIP SHA-256}"
: "${root:?independently chosen historical root}"
: "${digest:?reviewed local Go verifier SHA-256}"
out=$(mktemp -d)
python3 -I -B handover.py open "$media" "$zip_sha" "$out/in"
(cd "$out/in" && sha256sum -c --quiet SHA256SUMS)
node offline.mjs --rebuild "$out/in" "$out/work" "$root"
```

Stop the first process. In a fresh process use the same trusted checkout and the same input directory. You can restart this step after an interruption. It ignores earlier status reports and recomputes the signed chain and every account result. If the first step stopped before recovery, give it a fresh work directory and keep the incomplete one for review.

```bash
node offline.mjs --verify "$out/in" "$out/work" "$root" "$digest"
```

[Rebuild record](reference-pilot/offline-restored.json) · [Receipt and account result](reference-pilot/offline-verified.json) · [Transport and network checks](reference-pilot/transport.json).

On 20 December 2026 we traced both commands and their descendants with `strace -f -qq -e trace=connect`. Neither the initial restore nor the independent verification process made a connection attempt. This covers these commands on this machine. Obtaining dependencies or collecting the public inputs separately requires another source.

Report the revision, local tool versions, root provenance, whether you collected the data yourself, chain height, receipt count, agreement or first refusal. Keep the raw ZIP, addresses, service details, logs and credentials private. Independent reproduction requires another operator.

## Check the browser path

[The integrated receiver](RECEIVER.md) repeats the second pass in process after checking the preparation build. The browser matrix includes the real revert and expiry boundary.

## Prepare the same exercise

Follow [the two-source rotation test](ROTATIONS.md) and [the account comparison](PROJECTED.md). Use the primary history path and secondary account records for both heights. For the reference transport the block came from the retained PublicNode copy and the receipts from the retained Tenderly copy. The sender supplies directories, never executable paths or URLs.

```bash
python3 -I -B handover.py pack "$secondary" "$supplement" "$body" "$receipts" "$paths" "$accounts" "$new_zip"
python3 -I -B handover_tests.py
```

This transport is deliberately fixed to the 20 December sample. A different set of missing periods or changed public bytes warrants its own reviewed inventory. The historical example can never upgrade itself to a current checkpoint or a funded release decision.
