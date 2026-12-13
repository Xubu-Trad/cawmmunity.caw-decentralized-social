# CAW A Hunter’s Dream

For the browser tests below use Node.js 24.20.0, Anvil 1.5.1, Python Playwright and Chromium. For the optional `--public-entry` path, first run `node sites/build.mjs` from the repository root. This opens the offline copy of the public website, then follows its local links. The [hosted website](https://cawmmunity.tech/#journal) has separate profiles and free public posts. It never moves test funds or takes custody of a username.

For a local app that reopens the same usernames, posts and encrypted history after a restart, follow [Saved local CAW deployment](PERSISTENCE.md). Use independent disposable deployments for the test scenarios below.

The [live Hunter’s Boards](http://127.0.0.1:34736/#/boards) are part of the local social client. Open **Boards** beside the palette, choose Index or Catalog, and select a topic. Chapter headings open artwork. Topics open working tools. A transfer, signature or receipt only appears when that wallet has the corresponding state. Use a disposable local wallet and test data. **Whispers → Recovered** opens [new-device recovery](DIRECT_HISTORY.md#restore-on-a-new-device).

## Fund a username

Run `npm run social` from the repository root after the [operator setup](OPERATOR.md#use-one-wallet-across-the-runtime-deployment). This starts a fresh funded portal on local chain 1337. For a saved chain use [create --funded](PERSISTENCE.md). Existing deployments keep their original contracts and data. There is no automatic migration.

1. Register with a throwaway wallet. In the wallet's username account, deposit some of the remaining test CAW. Approve the exact amount if prompted, then review and confirm the deposit. Wallet funds stay separate until deposited.
2. Stake part of the available credit. Read the profile to see how much is spendable and how much is staked. The two lifetime earnings figures show amounts already credited, including amounts since spent or withdrawn. Adding them to the available balance would count them twice.
3. Publish, reply, like, reCAW or follow. Review the signer, name, fee and destination before confirming. Each social action spends available credit. Staked names owned by other wallets share the staking portion. The [funded ledger](lifecycle/README.md) now distributes by weight through a tree with no fixed 32-name pool. The local reader still limits a deployment to 64 profiles. See [post images](post-media.md) for how a photo is linked to a signed publication.
4. Use **Pass on a username** with the receiving wallet. Compare the credit, stake and earnings on both sides. Refresh a handoff if these change after review. The handoff checks a snapshot, without locking the balance during mining. The name retains its actual ledger state at transfer. The old wallet keeps its own undeposited funds. The new owner controls the name's credit and can unstake and withdraw it.
5. The original signer stays on historical publications. Later payments on those publications accrue to the same name under its new owner. This is a local policy for review. The public website, signed contract-wallet trial and proposed Sepolia deployment are separate.

Run `python3 test-funded-browser.py --separate-relay` here to start fresh desktop and touch-phone deployments. The test checks the transfer against the mined parent and receipt blocks, then checks later fees, the buyer's withdrawal and the remaining backing. Run `node test-funded-actions.mjs` for receipt checks and `python3 lifecycle/test-persistent.py` for saved-chain restarts.

## Explore the app

Run `python3 test-live-boards.py --separate-relay` from this directory on a fresh legacy portal. It registers two users, exercises paid actions and private messages, and visits all 29 destinations at desktop and touch phone widths. Start each browser suite on its own fresh chain.

Start the [combined disposable deployment](OPERATOR.md#use-one-wallet-across-the-runtime-deployment) and visit [Hunter’s Journal](http://127.0.0.1:34736/). Reading it requires no account. Choose **Wallet** to connect a disposable signer, obtain test funds and register a name. Return to the feed. A name points to the current NFT owner. The wallet balance in the header and the balance credited to a username in its profile are separate.

- New visitors start in **The Moonlit Vale**. Its twelve landscapes cover the Journal, wallet, tools and Boards without character insets. Under **Customize colors → Illustrations**, select **A Hunter’s Dream** to use the original portraits. Returning visitors keep their saved collection and unlocked artwork. **Reset green** restores the Vale and its neon green accent.
- Pick an accent or type a six-digit hex color to tint the landscapes, digital crows and glass panels. Unlocked illustrations keep their painted colors. Dark accents are lightened for text and actions. The browser stores preferences for this local address independently of the wallet and NFT.
- Choose **By page** for the Journal at standard height, alternating between ¾ and 1.2× on other views. Compact, Classic and Tall lock the whole site to ½, ¾ or 1.2×. Three small circuit crows cross the Journal once after the banner loads. Each writes an arc and one part of the CAW emblem. The mark drifts away as smoke and the canvas clears at 9.7 seconds. Tap the sky or focus the skywriting control and press Enter to stop or replay. Reduced motion disables autoplay.
- **Latest** shows posts, public replies and reCAWs. **Following** filters activity by the names followed by the selected username. Open the author of any card to see their activity and connections. A username can change hands. An author label alone cannot establish who wrote a historical message.
- Write up to 420 Unicode characters. Choose **Review** to read the payment and recipients. Approve only the needed allowance when prompted, then review the refreshed action and sign separately. Cancelling leaves the draft in that tab. **Wallet** retains transaction hashes and supports receipt rechecks. If a transaction times out, check its status before sending again.
- **Reply** adds an ordinary public post with a [69-character parent reference](THREADS.md). That leaves 351 characters. **Threads** reconstructs conversations from these publications after reload. This encoding is a frontend convention. Text and references are public.
- **Message** on a profile starts a separate one-to-one flow. Both people must open the other name in the same local deployment, choose **Start chat** and sign their own invitation. No CAW, gas, token approval or on-chain transaction is needed for chat. Closing either side ends the live conversation. **Saved messages** opens [history attached to the username NFT](DIRECT_HISTORY.md). **Wallet → Pass on a username** can transfer a snapshot to the recipient while chat partners are offline. A new owner can also ask a participant to recover an individual conversation.

## Manifesto and limits

The [manifesto](../../../sources/primary/manifesto-pinned.md) and [R2](../../../sources/primary/r2-message.txt) guide this prototype. The runtime uses these local amounts from the numerical schedule. [Open questions](../../../sources/SPEC_CONFLICTS.md) include disagreements between the prose and suggested percentages.

| Public action | Test CAW paid | Recipient | Stakers |
| --- | ---: | ---: | ---: |
| CAW or reply | 5,000 | 0 | 5,000 |
| Like | 2,000 | 1,600 to the author's name | 400 |
| reCAW | 4,000 | 2,000 to the author's name | 2,000 |
| Follow | 30,000 | 24,000 to the followed name | 6,000 |

The table describes the funded portal. Its reader replays up to 512 ledger actions. The older wallet-paid fixture below pays direct shares to wallets.

The portal checks transactions, receipt logs and contract state on the test chain. It uses local gas and explicit wallet prompts. Registration sends CAW to a sink and leaves supply unchanged. The captured token prevents a literal zero-address burn. The [separate V4 custody experiment](quantum/README.md) has its own authorization and browser coverage.

The social reader bounds work to the local fixture, with up to 64 names, 64 combined posts and reCAWs, and 256 events each for username transfers, likes and follows. The reader checks ownership at the event and at the selected head. It rejects inconsistent data and discarded branches. A configured operator checkpoint stays pinned. Without it, the selected local node supplies the head. A check of a local snapshot cannot establish independent finality, complete long-term storage or public acceptance.

Each participant has a non-extractable key stored in their own browser. The archive holds ciphertext and signed envelopes. A new owner needs either a signed transfer from the previous owner’s browser or a conversation share. The [handoff guide](DIRECT_HISTORY.md) explains how to keep the relay separate from the client and why earlier copies cannot be recalled. Read-only operator mode remains live-only. Use disposable data.

## Repeat the check

For the legacy checks below use a clean instance of `npm run social:legacy` on port 34736, Node 24, Anvil, Python Playwright and Chromium. Follow the linked operator setup first. In another terminal, from the repository root, run the reader check before creating any new test accounts.

```sh
cd integration/local-console/registration
node test-payment-evidence.mjs
node test-threads.mjs
node test-direct.mjs
node test-dm-crypto.mjs
node test-dm-store.mjs
node test-dm-access.mjs
node test-succession-proof.mjs
node test-succession-protocol.mjs
node test-succession-store.mjs
node test-succession-confirm.mjs
node test-confirm-store.mjs
node test-social-reader.mjs
python3 test-panorama-browser.py  # 12 landscapes, 29 topics, original Dream, six unlocks and skywriting
python3 test-social-browser.py --separate-relay
```

The test opens three independent browser contexts. Each creates its own throwaway key, signs raw transactions and uses the loopback chain. It checks registration, a pre-connection draft, posting, following, liking, reCAWing, a reply and a nested reply, incoming payments, both chat directions, chat closure and read-only recovery. The expected external balances are 117,600 and 59,000 test CAW. The third account receives the username NFT without funding. The test checks receipt and epoch, saved messages on both sides of the handoff, revocation and an independent server opening the same storage.

The flag opens the browser on a separate locally served client with an empty data directory. Omit the flag to test the combined app on a fresh chain. The test also checks the custom palette, mobile layout and retention after reload.

To test [interrupted reads](DIRECT_HISTORY.md#interrupted-reads), restart on a fresh fixture and run `python3 test-social-browser.py --separate-relay --interrupt-polls`. The test simulates one timeout for each participant’s first forwarded poll after the recovery chat connects. It requires both polls to resume at their original cursors, both participants to stay connected and exactly five distinct grants to reach the relay.

For the wallet handoff, restart the portal on a **fresh** fixture and run the following from the same registration directory.

```sh
python3 test-succession-browser.py --separate-relay
```

This check deposits 10 test CAW against a name, sends two messages and closes the other participant’s browser. The owner transfers the NFT to an unfunded wallet. The test interrupts delivery after mining, reloads, retries the same package, checks both owners’ access and compares the saved ciphertext. The new owner can optionally sign for both messages once the browser opens the snapshot. The sender verifies the signature after reload without sending another transaction. The test then checks that the previous wallet cannot review a withdrawal. After testing the new owner’s inbox with no gas, it funds the new wallet and checks the exact 10 test CAW withdrawal against both sides of the mined block. The first delivery deliberately produces a failed browser request.

Set `CAW_PORTAL_SHOTS` to an existing local directory for desktop and mobile screenshots. Restart the fixture before repeating the browser check or the older wallet suite. Names and local funds are finite. Use separate clean fixtures for `--watch-following` and `--recaw-rollback`.
