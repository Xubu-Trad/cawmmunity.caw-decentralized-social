# International reading release 6

**Publication on hold.** This is a separate release of the community website and developer guide. The sites can be built, reviewed and released independently of the funded pilot. Neither site asks a wallet to sign. No DNS change, public testnet, contract deployment, fee collection, shared test identity or migration is in this package.

[Browse the proposed reading screens](../reader-review/gallery/README.md) · [Reproduction](#reproduce-the-reading-sites) · [Translation and review](TRANSLATING.md) · [Test record](QA.md) · [Release checks](#release-one-site-at-a-time) · [Exact bytes](candidate.json) · [Offline comments and device review](../reader-review/README.md)

## What readers can try

- After choosing a language, move straight to the next control. Closing the language sheet now restores focus once. A delayed close event no longer takes focus from a reader who has moved on.

- Open **What can I do here?** on either site. Use a link to read, compare fee examples or inspect an offline proof. The panel explains the fifteen unavailable actions. On the Ledger, an em dash marks an unavailable value. Personal wallet assets, username account values and historical earnings have separate labels.

- Choose English, 日本語, فارسی or Español before sign-in. Search by native name or alias. Keyboard navigation, focus return, right-to-left Persian and left-to-right identifiers work in the illustrated sites, the decision reader and the neutral Ledger. The current page and draft text stay in place. Preferences belong to this origin.
- Check the Japanese status line against 81-R01-F01. It says **Sepoliaテストネット・公開準備は保留中**. A transfer changes control of the name and associated account. A value shown before inclusion can change. The five transfer questions invite discussion. A test token price, staking share and historical earnings are different quantities.
- The rectangular panels, foreground guides, topic banners and original themes come through the existing edition build. The builder checks the old inventory, compares every media file and reruns the artwork audit. No images are substituted for another language.
- Try the fee breakdown with localized numbers. The balance calculation uses integer units down to 10⁻¹⁸ of a token. Invalid precision produces an error. It cannot move any balance.
- **Every hosted Journal board is public, including Whispers.** A hosted handle is separate from an NFT. Only public post and reply text is eligible for optional translation. Choose the original language and use a browser with a supported local language pair already installed. Otherwise the original stays visible. Show Original restores the text. This path never downloads a model, calls a translation server or handles private messages. Browser support and quality vary.
- The exported Hunter’s Ledger reads local evidence. A self-consistent file from one provider does not establish a trusted checkpoint. Use an independently authenticated anchor. Test-only funding, sponsorship and recovery remain in the separate loopback rehearsal. A block must be **less than two hours old**. A result clears at that limit and is checked again when a page returns to view. The clock belongs to this device. A signed head, when supplied, may expire sooner.

There are 960 IDs per installed catalog. This includes all 871 existing IDs. Twenty-five additional languages have searchable names and no installed text. All new translations are drafts. See [how to correct or add a language](TRANSLATING.md). Primary sources, trial values, hashes and signed bytes stay unchanged.

## Reproduce the reading sites

Use a fresh LF checkout. These commands run from the repository root. The base is the unchanged #82 head `33f64c8aff428106cf64d8d8c50bf042dec5d27e`. This revision follows [reading release 5](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/0a5f299bef2447eab04d7d8f119fc832c0a02987/sites/reading). Use the exact commit of the release you review. The host builder limits the existing Journal handler to its discussion and media routes. HTML, scripts and CSS request no storage. The original Journal module, SQL, fee rules and artwork stay in place. See the [contrast check](../reader-review/ART.md). Keep a clean source copy to compare. Use Node 24.20.0 and Python 3.10.12 for exact comparison. Check the dependency locks before installation. No real account, node endpoint or compiled contracts are required.

~~~sh
set -eu
for folder in integration/local-console integration/local-console/registration release/sepolia/browser; do
  npm ci --prefix "$folder" --ignore-scripts
done
node sites/build.mjs
work=$(mktemp -d)
bash sites/reading/rebuild.sh "$work/paired"
bash sites/reading/rebuild.sh "$work/second"
diff -qr "$work/paired/preview" "$work/second/preview"
diff -qr "$work/paired/dist" "$work/second/dist"
cmp "$work/paired/verification/report.json" "$work/second/verification/report.json"
node sites/reading/preview.mjs "$work/paired/preview"
~~~

Open the two printed loopback URLs. Press Enter to stop. From an extracted `reading-preview.zip`, run `node preview.mjs` instead. Both previews omit login and the shared database. External source links leave the preview. The worker tests use generated identities and an isolated SQLite file.

`verify.mjs` requires the reviewed inventory, both workers, archive and exact restored files. It rejects an altered, truncated or concatenated archive and a wrong root. The expected root must arrive independently. Comparing a CID to a value supplied in the same untrusted download only checks internal consistency. A second local reconstruction can use Kubo 0.43.2 with an empty, disposable IPFS_PATH.

~~~sh
export IPFS_PATH="$work/local-only"
ipfs --offline init --empty-repo --profile=test
ipfs --offline dag import --pin-roots=true "$work/paired/dist/ledger.car"
ipfs --offline pin verify --verbose
cid=bafybeidazqtsc55vok527pfavhs27qbeiyteb7taavaxw2jfbokpbx5kpa
for file in entry.js index.html vale.webp wallet.css; do
  ipfs --offline cat "/ipfs/$cid/$file" | cmp "$work/paired/ledger/$file" -
done
~~~

No public pin, availability claim or independent operator follows from these checks. Keep the browser, source and archive reviews distinct. The [older pilot runbook](../../release/sepolia/pilot/RUN.md) still reproduces its original frozen bytes. Do not use this overlay to replace an older pilot checksum.

## Release one site at a time

**Follow the [two possible publication orders](../reader-review/STAGGERED.md#choose-a-path).** While a partner still runs legacy pages, only the compatibility build can go first. Use the paired version for the second site, then update the first. Repeat the cross-domain checks for any rollback. Keep the saved build number and SHA-256 next to the domain name.

1. Compare the commit, site name, worker SHA-256, saved version and archive against an independently reproduced copy. Keep the active version and its exact bindings available. Verify the native-reader, financial and privacy reviews and real Safari and VoiceOver results for this exact text and interface. `catalog.mjs --production` deliberately stops while those reviews are outstanding. Never change the expected digest to make a failed comparison pass. A changed asset requires a fresh candidate and consent.
2. For the guide, require an unbound worker. For the community site, require the existing DB and both unchanged migrations. Obtain an owner-controlled backup and restore it into isolated staging. Compare counts and private digests for profiles, posts, replies, pictures and relationships before writing any test record. Confirm scoped hosted identity, direct-origin policy, export, sign-out, deletion, provider retention, logging and rollback through the host. Keep real data out of this repository and other projects. A synthetic restore alone cannot approve this step. The guide has no dependency on the Journal backup.
3. Require authorization for the exact site and held version. Deploy only that immutable version through the owner’s existing project. Leave access, DNS and transaction capability untouched. Confirm the actual deployment ID, public access and certificate. Compare the signed-out custom domain to the reviewed assets and inspect the www redirect. Run the mobile, desktop and Apple checks again. Capture the actual version, time and any failure. A saved version alone is unpublished.
4. If a check fails, stop the rollout. Revert just the affected worker to its previously verified deployment with the same binding. Recheck preserved writes and the other domain. Never swap in an empty database or rewind live user data for a code rollback. A database recovery needs its own reconciled plan and authorization.

The [test record](QA.md) distinguishes local, hosted and outstanding independent evidence. This directory includes no deploy command.
