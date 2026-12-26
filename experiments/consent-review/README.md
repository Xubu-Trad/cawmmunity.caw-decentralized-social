# What a refusal leaves in place

Follow-up to [ahdmesh's review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/83#issuecomment-7735914673) of [the optional settlement experiment](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/65566e61e982ed49d3587c7fefdee7c9beaf4042/experiments/funded-consent). This directory adds observations. Ordinary transfers remain available. No change to the trial contracts, original 38 cases, website, hosted data or #82 package. **Q10 stays open.**

## What the participant should see

- **Cancelling closes this agreement.** It can leave the name approval, any standing operator permission and the buyer's payment allowance in place. Check each grant and its scope individually. Revoking one can leave the others available. None of those grants alone supplies mutual agreement for the helper.
- **A refusal still costs the submitter local test gas.** The name, ledger, payment and observed agreement state stayed as they were before the failed call. Each of the 30 mined failures had status 0 and no logs. The submitter’s native balance fell by gas used times the effective gas price. Replaying a used agreement leaves its already-closed status in place.
- **80,000 total may mean 75,900 available plus 4,100 staked.** The [refusal rows](expected.json) record actual execution-time credit, stake, direct earnings, staking earnings, owner, epoch and approvals. The two delivery doubles report their own simulated ledger in raw units, with unavailable lifetime counters marked null. A direct token balance held separately by a person is never part of the name's funded account.
- **After the permission checks**, the seller sent the name directly. In two isolated branches, the seller or recipient first cancelled. We confirmed the two retained approvals. We then deliberately enabled a standing operator permission in the test, cleared the name approval, cleared the standing permission, and finally cleared the payment allowance. Separate assertions protect each step. The name could still transfer with its linked account. These are test actions after the refusal, outside the 38-case report. No automatic revocation is implied.

## Try the cancellation checklist

[WD-27 asked what a participant would see after pressing Cancel](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/89#issuecomment-7936224646). Open the local checklist with either trial selected. **Two grants were still active in both records.** The seller had approved one name. The buyer had approved up to 700 trial CAW. The standing permission was **off** then. Select the later grant to see why clearing only the individual name can still leave the helper approved across the whole registry.

Each **Preview revoke** button removes just one grant in memory. Watch who granted it, whether the helper retains any transfer permission and how much of the buyer's allowance remains. The agreement stays closed. Reset or change the case to begin again. The preview checks only these three grants for one helper. A grant is distinct from an executable agreement. The underlying helper must also satisfy its other conditions.

From this directory with Node 24, on the trusted checkout, use a new local output path.

~~~sh
node --test approvals.test.mjs
node checklist.mjs /tmp/permission-review.html
# Optional, with Python Playwright and both engines installed
python3 checklist.py /tmp/permission-review.html
~~~

Open the resulting HTML locally. The builder checks the digest of [expected.json](expected.json), reads both cancellation records and checks the matching cleanup observations. The file contains a fixed projection. It cannot read your wallet, reach a provider, save choices or revoke anything. No local server or browser extension is needed.

I built two identical files. SHA-256 `ad8203a5055f23ab784d7580d90fb993d500f2e63abf8faf2e20a91df578e13d`. The offline tests covered both cancellations, all six removal orders for each later three-grant example, and missing or changed evidence. Only the original cleanup order was exercised on the local EVM. The others are interface simulations. Chromium and WebKit both passed at widths 390, 820 and 1440 in network isolation, including keyboard use and reset. Playwright's WebKit capture attempted to inject a stylesheet blocked by the page policy, so the optional screenshot output uses Chromium only. No real Safari device was tested.

## Two different Anvil files

Both binaries are Linux x86-64, 34,276,528 bytes. The source digest is `b0a9dd9ceda36f63e2326ce530c10e6916f4b8a2` in both verified GitHub Actions attestations. The issuer, signer workflow, workflow ref, repository and owner IDs, source commit, invocation, Rekor entry and artifact subject were checked. Each file **failed** verification against the other tag. Evidence identifies two builds. It does not prove a bit-for-bit reproducible binary or explain every byte difference. Both runners were self-hosted.

| Run and release | Anvil SHA-256 |
| --- | --- |
| [Stable, December 22, 2025](https://github.com/foundry-rs/foundry/actions/runs/20430791965/attempts/1) · [historical project pin](../../docs/SIGNED_LOCAL_LIFECYCLE.md) | `1eaa28361b8ef92f80a0eaf4f1d90e42744e07e79a3bee5e5de95e178c8aeedf` |
| [Versioned, December 19, 2025](https://github.com/foundry-rs/foundry/actions/runs/20372391234/attempts/1) · [v1.5.1](https://github.com/foundry-rs/foundry/releases/tag/v1.5.1) | `b47362d2159aa0f2f575320e5e529bb5a91093cb62dc6bd30c0022018aa9f738` |

The versioned [Linux tarball](https://github.com/foundry-rs/foundry/releases/download/v1.5.1/foundry_v1.5.1_linux_amd64.tar.gz) SHA-256 was `73640b01bd9ed29fdb4965085099371f8cf0dbbec3e2086cf54564efc4dcfe88`. Its Anvil member matched the member of [the npm package](https://registry.npmjs.org/@foundry-rs/anvil-linux-amd64/1.5.1) after checking registry integrity. These package hashes differ from extracted file hashes. The stored `.jsonl` files are public attestation bundles. They carry no executable or user credential. Use your own trust material. Never accept a binary just because its version string looks familiar.

## Reproduce without signing on a public chain

Use a clean temporary checkout with the [original prerequisites](../funded-consent/README.md). The first fresh versioned run stopped before testing because the checkout lacked the locked dependencies. Restoring those dependencies and keeping the same pins resolved it. Choose one already installed and trusted file at a time. Compare with the [GitHub CLI documentation](https://cli.github.com/manual/gh_attestation_verify). The provenance check ran with GitHub CLI 2.107.0. An unavailable verification tool or trust source leaves provenance incomplete.

~~~sh
set -eu
d=experiments/consent-review
python3 -B "$d/attestation.py" "$(command -v anvil)"
node release/sepolia/pilot/handoff.mjs "$work/four.json" > "$work/transfer.json"
cmp "$work/transfer.json" release/sepolia/pilot/results/handoff.json
node experiments/funded-consent/simulate.mjs "$work/four.json" > "$work/original.json"
cmp "$work/original.json" experiments/funded-consent/results.json
node "$d/recheck.mjs" "$work/four.json" > "$work/refusals.json"
~~~

A temporary sibling module instruments the pinned original in a disposable checkout. It separately compares the original output byte for byte, then requires all new observations in [expected.json](expected.json). Identifiers use roles because local addresses vary. [Two samples](observed.json) include the individual gas charges. Prices and gas can differ between runs. A sample count is not an economic bound or a fee quote.

| Exact comparison | SHA-256 |
| --- | --- |
| Prior six outcomes | `de8e66741a5139f42e624b183006a5fc0da13c9995959ff0de21b52fa7d762f2` |
| Original 38-case result, 8 accepted and 30 refused | `bf8fe9cfc9f495c8d56a2bc1987e722b03c34d74db9fcd81bd6e94880fba4239` |
| Supplemental observations | `d700ee85735f22019ae44081a1675a59a98f6d37aad779b728c06895d7d7f103` |

ahdmesh independently matched the original 38-case result using Node 24.22.3. This follow-up used Node 24.20.0 and both attested files. His verdict remains **QUALIFIED_WITHIN_TESTED_SCOPE**. The independent Python results are his reported observations. The new supplement still needs its own review. Contract recipients, other permission systems and integration with public wallets remain outside these tests. There is no release approval, marketplace requirement or new protocol authority here.
