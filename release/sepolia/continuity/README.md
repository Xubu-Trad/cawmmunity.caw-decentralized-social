# Did my post go through?

**PREPARATION · Local rehearsal · Independent reproduction pending**

Suppose the sponsor accepts a signed post, the connection drops and you lose the browser that sent it. Before paying again, check whether the action already landed. This [separate reader](../browser/continuity/) needs no sponsor journal, browser storage, signing key or transaction hash. It does need the original authorization digest, an independently trusted execution block hash and access to historical chain evidence. A missing match is **unresolved**. Do not automatically sign or resend.

[Wallet and relay](../browser/adapter/README.md) · [Parent package](../review/README.md) · [Decisions](decisions/) · [Privacy](privacy/) · [Website preview](../../../sites/immersion/) · [Source checksums](manifest.json)

## Reproduce without a wallet

Start at the repository root on Linux with LF line endings and Node 24.20.0. Compare the exact revision and manifest digest with the review request. Do not regenerate the inventories or run with `--record`.

~~~sh
git rev-parse HEAD
sha256sum release/sepolia/continuity/manifest.json
node release/sepolia/continuity/package.mjs
node --test release/sepolia/continuity/decisions/reconcile.test.mjs
~~~

This checks the parent inventories, additional inputs and the accounting model. To exercise the chain, install the three locked projects and pinned verifier from [the funded setup](../README.md#reproduce-the-funded-candidate). Keep `verifier_dir` pointing at that verifier. Use Anvil 1.5.1, Python Playwright 1.58 and Chromium 145. The commands run locally with disposable test accounts. Never fund them.

~~~sh
set -eu
a=release/sepolia/browser/continuity
out=$(mktemp -d)
node release/sepolia/browser/adapter/artifacts.mjs "$verifier_dir" "$out/four.json"
node "$a/exercise.mjs" "$out/four.json" "$out/data"
node "$a/check.mjs" "$out/data"
node "$a/export.mjs" "$out/site" > "$out/archive.sha256"
cmp release/sepolia/continuity/archive.sha256 "$out/archive.sha256"
python3 "$a/test-browser.py" "$out/site" "$out/data" "$out/shots"
python3 -m http.server 8777 --bind 127.0.0.1 --directory "$out/site"
~~~

Open http://127.0.0.1:8777/ and choose `data/publish.json`. Copy `saved.publish` and `anchor` from `data/controls.json`. Compare the recovered hash to `outputs.publish`. Repeat with `move.json` and `saved.move`. Both controls come from one local exercise for demonstration. In actual review, save the digest shown **before** signing and authenticate the anchor separately. Never trust a collector to supply its own answers. Serve only the ten static files. Keep the proofs and control values outside the served directory.

The rehearsal checks registration, deposit, stake, follow, like, reCAW, unstake, withdrawal, publication and NFT transfer. The sponsor deliberately loses its reply after mining the post at index 1 behind an unrelated transaction. Ownership changes before collection. A new collector process finds the post from the saved digest and checks the historical debit of 5,000 test CAW. The later transfer moves @nightjar from owner epoch 1 to 2 with 38,950 available and 50 staked. The 5,000 lifetime staking earnings are already reflected in available funds. Do not add them again.

## Collect separately

With your own compatible loopback Anvil archive and its deployment record, provide exactly two hashes on standard input, e.g. `{"digest":"0x…","anchor":"0x…"}`. Use full 32-byte hashes. Choose a block at or after the action. The script creates a new output file and refuses to overwrite one.

~~~sh
node "$a/collect.mjs" "$port" "$record" "$out/delivery.json" < "$lookup"
~~~

The lookup digest stays on the collector. The RPC operator can see the blocks and accounts requested. The evidence includes mined calldata, public signatures and account information. Keep it private. Never import secrets or an unsubmitted signature. The browser rechecks the evidence in a local worker. Only presentation preferences are persisted by the page.

## What the reader proves

* Follow parent hashes back at most 63 links from the supplied anchor. Rebuild the selected block's transaction and receipt roots from ordered signed transactions and receipts. Match their index, type, receipt status and logs.
* Verify the ML-DSA-65 signature, reconstruct the exact funded call, check its deployment, time window and owner epoch, and require the wallet nonce at slot 0 to increase by exactly one. Bind the reported gas payer to the signed outer transaction.
* Check the runtime and storage proofs on both sides of the block. For likes and reCAWs prove the author's account at mapping slot 12. Check the payer and direct recipient separately. Refuse ambiguous blocks with competing registry or ledger emitters.
* Limit the search to 64 blocks and 32 transactions per scanned block, with at most 512 recorded reads and a 1 MiB evidence file. A rejected, unavailable or out-of-window result cannot establish non-delivery.

Only direct top-level funded wallet calls on this local Cancun configuration are covered. The reader uses the existing Anvil-specific empty-trie handling. The chain ID alone cannot identify a real public chain. No finality, execution replay, key recovery, DM availability, universal history reconstruction or authority to spend follows from this check. The separate collector and sender share a test chain and operator. Public use still requires independent consensus and execution evidence, approved contracts and separate operators. Nothing here enables public signing or changes the [release stages](../review/stages.md).
