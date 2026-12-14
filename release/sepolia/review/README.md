# Sepolia preparation package · 13 December 2026

**PREPARATION · Independent review pending · Public deployment blocked**

The review unit is the exact Git commit plus the SHA-256 of [manifest.json](manifest.json). Reviewers should obtain both independently. The package records a proposal for a funded social trial on Ethereum Sepolia, chain 11155111. It carries no public contract addresses, constructor values, deployment signatures or authority to broadcast.

## Start here

| Question | Evidence | Remaining decision |
| --- | --- | --- |
| Which parts of the manifesto are provisional? | [14 decisions and source references](rules-v1.md) | Record objections, agreement and deviations for this version. |
| What would be deployed? | [Four contract records](contracts.json) and [compiler instructions](contracts.md) | Review authority, constructor inputs, deployment order, test asset distribution and runtime bindings. |
| What can the browser prove? | [Receipt and account verifier](../browser/transaction.mjs) and [wallet display](../../../integration/local-console/registration/changes.mjs) | Reproduce the local journey and the separate historical Sepolia check. |
| What still needs a public trial? | [Independent three-person acceptance and replacement-host plan](acceptance.md) | **0 of 12 public checks run.** No public funded account has been tested. |
| Who can advance the review? | [Evidence and reviewer policy](stages.md) | No accepted reviewer keys or approvals. The evaluation cannot enable a wallet. |

The [previous independent reproductions](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73) covered `bcc12d85`. Do not carry those results forward as approvals of this revision.

## Reproduce from a clean checkout

Use LF line endings, Linux, Node 24.20.0, Anvil 1.5.1 on PATH and Python Playwright with Chromium. Work from the repository root. Save the revision, tool versions, outputs, failed attempts and any skips. Compare the digest before interpreting any result. Stop on a mismatch and preserve the evidence. Never regenerate expected results during review.

~~~sh
git rev-parse HEAD
sha256sum release/sepolia/review/manifest.json
node release/sepolia/review/package.mjs
node --test release/sepolia/check.test.mjs release/sepolia/review/*.test.mjs
~~~

The offline check covers a fixed list of sources, the preparation record, both inventories and contract metadata. The funded and browser input sets overlap. The manifest excludes itself and any later signatures. A matching inventory does not establish successful compilation, site reproduction or consensus.

Install the three locked projects and acquire the pinned external verifier as described in [funded candidate setup](../README.md#reproduce-the-funded-candidate). Keep `verifier_dir` set to that checkout. Run these rebuilds separately.

~~~sh
node release/sepolia/review/contracts.mjs "$verifier_dir"
node sites/build.mjs
node release/sepolia/browser/review.mjs
node --test release/sepolia/browser/transaction.test.mjs
python3 integration/local-console/registration/test-funded-browser.py --separate-relay
node release/sepolia/funded-rehearsal.mjs "$verifier_dir" > funded-run.json
node release/sepolia/review/package.mjs
~~~

The transaction test compares SHA-256 over both browser modules, including the portal-specific local module. The site inventory separately checks seven packaged outputs. The local browser and two-node rehearsals use different assets, deployments and signing paths. Keep their results separate.

## Inspect the browser journey

On a fresh local portal register a name, deposit and stake. Publish, follow, reply, transfer the funded name and react to its earlier post. Open the expandable local proof in the wallet or Journal. Verify the two owners and epochs, available credit, locked principal and both earnings counters. Follow, like and reCAW show the payer and recipient. Lifetime earnings are cumulative and must never be added to the available balance.

The Chromium test uses three isolated profiles at 1440 × 900 and 390 × 844 with touch emulation on the smaller viewport. At the transfer expect epoch 1 → 2 with **104,400 available, 100 staked, 24,000 direct and 5,500 staking rewards** unchanged. Check that the previous owner loses control. After the reactions expect 109,200 available, 27,600 direct and 6,700 staking rewards. After publishing and unstaking, the new owner withdraws 104,300. Reload the wallet and use **Check a past account change**. A wrong name must clear the old result. Checking the transfer again must leave the wallet nonce unchanged.

The portal stores the most recent name and transaction hash as a lookup hint. It rebuilds proofs when asked. Unsupported RPC methods or missing historical state leave the change unverified. Do not send another transaction to recover a missing proof.

## Public network evidence

Follow [the historical block capture procedure](../replay/FINALIZED.md#reproduce-the-first-block) with its documented root and Go dependencies. Preserve the four block files with the original finality inputs. With `CAW_CAPTURE` pointing to that directory run

~~~sh
CAW_RECORDED_BLOCK="$CAW_CAPTURE" node --test release/sepolia/browser/recorded-transaction.test.mjs
~~~

The optional test skips without the recording. It checks Sepolia block 12,332,195 at its recorded time against the supplied beacon root, rebuilds 105 raw transaction hashes and both ordered tries, and checks the selected signed transaction and receipt. It rejects a failed receipt, a different root and expired evidence. This historical sample is unrelated to CAW. Full execution replay runs separately in Go.

The local browser trusts its selected node's canonical chain and genesis. Its pinned chain-1337 code and Anvil zero-leaf handling stay in a separate build. The public module requires finality evidence and a trusted starting root. It supports a transaction at most 128 parents behind that tip, bounded to 512 entries and 8 MiB of envelopes. For account changes it also requires separate deployment pins. Both modules decline attribution when another receipt in the block emitted from the same ledger or registry. Such blocks need transaction-level intermediate states. No proof result grants spending permission.

## Return a review

Include the full commit and manifest SHA-256, environment, exact commands, both build comparisons, observed account changes and first divergence if any. Report each path as passed within scope, failed, incomplete or not run. Identify who selected the checkpoint and hosted each service. Exclude secrets, wallet data and message content. The next decision is whether to accept the trial rules, authority boundaries, public wallet and relay design and independent evidence for a reviewed candidate. Public pilot deployment requires separate authorization.
