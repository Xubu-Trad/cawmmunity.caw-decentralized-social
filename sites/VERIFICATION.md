# Journal and Boards verification · 12 December 2026

See [setup and test commands](README.md). The public website and the local blockchain client use separate identities, databases and balances. Neither imports posts or profiles from the other.

| Exercise | Observed result | Scope |
| --- | --- | --- |
| [Website service](test-flock-browser.py) | Two users and a guest passed at 1440×900 and touch 390×844. Profiles, JPEG thumbnail, posting, topic filtering, threads, following, likes, reCAWs, reload and the character limit worked. The board composer appeared within the first screen. | Built website service with simulated hosting identities and temporary SQLite. No production profile or post was created. |
| [Art and navigation](test-browser.py) | 28 browser checks passed. The gallery, chapter art, zoom, five-press unlock, saved themes, intro controls and reduced motion worked. Editor checks passed again at 320 and 390 after widening mobile controls. Journal and Boards navigation passed again after moving the composer. | Packaged roots. The eight scene sheets were decoded by Chromium. The [audio test](test-audio.mjs) used offline rendering. |
| [Local boards](../integration/local-console/registration/test-live-boards.py) | Both public entry links led to the local portal. All 29 destinations opened on desktop and touch. Public and private exchanges passed. | Fresh local Anvil deployment with separate ciphertext relay. |
| [Local social and handoff](../integration/local-console/registration/test-social-browser.py) | Paid posts, replies, follow, like, reCAW and fee splits passed. Two-way encrypted chat worked. The username changed owners at epoch 2, the former owner was denied new access and the current owner recovered history with a peer. Reload restored the public thread without a connected wallet. | A different disposable local deployment. Early parallel runs timed out. Both suites subsequently passed in sequence. |

The EVM suites start at the packaged website with the shared API deliberately unavailable. They exercise the optional loopback links, then use disposable local wallets. The final changes to the mobile theme editor and topic ordering were checked in the website suites. The local portal and its links did not change. A former owner may retain any messages or keys already copied.

## Funded portal follow-up

The [funded browser test](../integration/local-console/registration/test-funded-browser.py) starts inside the local social app. The desktop (1440 × 900) and touch (390 × 844) runs each used a fresh Anvil chain with three wallets. The seller deposited 80,000 test CAW, staked 100 and published. A peer followed and replied. Across the parent block and the NFT transfer block, the name held the same 104,400 available, 100 staked, 24,000 earned directly and 5,500 earned through staking. The earnings had already been credited. The seller retained 20,000 in their own wallet and could no longer withdraw from the name.

The peer liked and reCAWed the earlier post. Its writer stayed unchanged. The inherited name earned another 4,800. The buyer posted, unstaked and withdrew 104,300. The vault held 40,800 against 40,700 in credit and 100 in principal. The [reader checks](../integration/local-console/registration/lifecycle/test-reader.mjs) independently replayed local account activity. The handoff used an empty message history. The separate conversation tests above cover message contents.

## Review priorities

The [funded ledger](../integration/local-console/registration/lifecycle/README.md) is shared by the browser portal and a separate contract-wallet trial. Seven accounting checkpoints reconciled and two stale withdrawals reverted in the latter trial. The pinned Sepolia candidate is unchanged. The treatment of later earnings, fee allocation, durable recovery and public verification remain open for review. See the [messaging implementation and recovery conditions](../integration/local-console/registration/DIRECT_HISTORY.md).

## Staking beyond 32 names

The [large-pool check](../integration/local-console/registration/lifecycle/test-many.mjs) ran on a fresh local Anvil with 42 staked names. The two names held by the payer earned zero from its payments. The 42nd name crossed the sale with 120,785 available, 100 staked, 25,600 in lifetime direct earnings and 285 in lifetime staking rewards. Both attempted withdrawals by the former owner reverted. A later reCAW on an older post added 2,050 to the inherited account. The buyer unstaked and withdrew 122,935. At block 346, 3,982,165 test CAW backed 3,978,065 credit and 4,100 stake.

The turnover run repeated the scenario and continued to block 370, alternating owners eight times and varying another stake by a single raw unit. The reader reconciled the account at epoch 9. The tree carries integer remainders between distributions while weights stay stable. This can change the last few raw units received by individual names compared with the previous rounding order. The test demonstrates 42 stakers. The local app reader still limits history to 64 profiles, 64 posts and reCAWs combined, and 512 funded actions.

## Public pictures and themes

The [hosted gallery suite](test-flock-browser.py) uses a local worker, an isolated database and two simulated identities plus a guest. The [local media suite](../integration/local-console/registration/test-post-media.py) uses an Anvil publication from desktop and a phone reply. Both loaded again, and a substituted picture was withheld. Keep a separate backup of the local media store. See [image retention](../integration/local-console/registration/post-media.md).

The [browser checks](test-browser.py) cover both websites' presets, custom banner uploads and saved edits, plus playback controls on the public homepage. [Artwork coverage](test-artwork.py) uses the production crop code for all 29 topics per preset. The desktop and touch tests use Chromium viewports. No personal account or live post is required for these tests.

The nine [release checks](../release/sepolia/check.test.mjs) passed, including the expectation that public readiness remains blocked. No public-chain deployment or real CAW transfer was made.
