# Journal and Boards verification · 12 December 2026

See [setup and test commands](README.md). The public website and the local blockchain client use separate identities, databases and balances. Neither imports posts or profiles from the other.

| Exercise | Observed result | Scope |
| --- | --- | --- |
| [Website service](test-flock-browser.py) | Two users and a guest passed at 1440×900 and touch 390×844. Profiles, JPEG thumbnail, posting, topic filtering, threads, following, likes, reCAWs, reload and the character limit worked. The board composer appeared within the first screen. | Built website service with simulated hosting identities and temporary SQLite. No production profile or post was created. |
| [Art and navigation](test-browser.py) | 28 browser checks passed. The gallery, chapter art, zoom, five-press unlock, saved themes, intro controls and reduced motion worked. Editor checks passed again at 320 and 390 after widening mobile controls. Journal and Boards navigation passed again after moving the composer. | Packaged roots. The eight scene sheets were decoded by Chromium. The [audio test](test-audio.mjs) used offline rendering. |
| [Local boards](../integration/local-console/registration/test-live-boards.py) | Both public entry links led to the local portal. All 29 destinations opened on desktop and touch. Public and private exchanges passed. | Fresh local Anvil deployment with separate ciphertext relay. |
| [Local social and handoff](../integration/local-console/registration/test-social-browser.py) | Paid posts, replies, follow, like, reCAW and fee splits passed. Two-way encrypted chat worked. The username changed owners at epoch 2, the former owner was denied new access and the current owner recovered history with a peer. Reload restored the public thread without a connected wallet. | A different disposable local deployment. Early parallel runs timed out. Both suites subsequently passed in sequence. |

The EVM suites start at the packaged website with the shared API deliberately unavailable. They exercise the optional loopback links, then use disposable local wallets. The final changes to the mobile theme editor and topic ordering were checked in the website suites. The local portal and its links did not change. A former owner may retain any messages or keys already copied.

## Review priorities

The [funded-name trial](../integration/local-console/registration/lifecycle/README.md) tests one proposed policy for liquid balances, principal and earnings on transfer. Seven accounting checkpoints reconciled and two stale withdrawals reverted. It is separate from the browser wallet and the pinned candidate. The 32-name staking bound, treatment of later earnings, fee allocation, durable recovery and public verification remain open. The [messaging implementation and recovery conditions](../integration/local-console/registration/DIRECT_HISTORY.md) are available for review.

The nine [release checks](../release/sepolia/check.test.mjs) passed, including the expectation that public readiness remains blocked. No public-chain deployment or real CAW transfer was made.
