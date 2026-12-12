# Direct messages and username transfers

The [manifesto](../../../sources/primary/manifesto-pinned.md) gives the username NFT owner access to the name's DMs. It also calls for a free handshake between the participants. The local client supports a signed handoff between owners and a separate conversation recovery flow. Buying or receiving the NFT by itself gives no decryption keys.

## Transfer through The Workshop

1. Use two independent wallet and browser profiles on the same disposable deployment. The recipient opens **Wallet → Pass on a username → Receive a name**, types the existing username and signs a code for their browser. No NFT or test funds are required to receive. The code expires in just under 20 minutes. Send it directly to the current owner.
2. The owner ends active chats, opens **Wallet → Send a name**, pastes the code and chooses **Review transfer**. Check the entire recipient address through an independent channel. Review the name, ownership epoch, vault credit, message count and receiving device. Only the name's balance goes with it. The owner pays local gas.
3. Each 50-message page requires a signature. An inbox with exactly 50, 100, 150, 200 or 250 records needs a final check for an empty page. The browser verifies the original packets, opens the message keys and encrypts them to the recipient device. The prototype stops if it encounters an unreadable record or exceeds 250 messages. Recover missing keys first. New messages and records withheld by the relay can be missing from the snapshot.
4. Consent covers **all the messages listed in this snapshot**. Sign the sealed key list and then sign the separate NFT transaction. The client saves the encrypted package locally before submission. It checks the exact registry call, transfer event, block, pre-transfer owner, new owner, epoch and unchanged vault credit before sending the encrypted package. The receiving client verifies both signatures, the transaction and the original packets before displaying the messages.
5. If delivery is interrupted, return to the original browser and wallet. Use **Verify & retry delivery**. If the wallet closed before returning its transaction ID, enter the hash from its activity. This action never submits a second transfer. After delivery, the recipient chooses the name and opens **Messages → Saved messages → Unlock history** from the receiving browser.

The code signs an intended recipient and a device key for one deployment, username, previous owner, epoch, credit and block. Expiry bounds a new review. The signed snapshot stays verifiable after expiry. The transaction is a separate ERC-721 transfer. It does not atomically enforce the credit, deadline or key delivery. Changed state at mining, a lost browser, omitted records or a failed relay can leave a completed transfer with missing history. A relay acknowledgement alone cannot prove that the recipient decrypted every message.

## Recover a thread

1. Start the [local portal](SOCIAL.md). Use disposable wallets and test messages. Choose **Messages** and select the other username. Both owners sign **Start chat**. These invitations bind the two names and their current owners, ownership epochs, live keys, device fingerprints and expiry. No CAW or gas is needed.
2. Each message is saved before the live send is acknowledged. A message can contain up to 420 Unicode characters. The maximum invitation lifetime is 15 minutes. Either person can end a chat, and each side can send up to 100 messages per session.
3. Open **Saved messages** and choose **Unlock history**. Sign to fetch one page of up to 50 records. Check **Owners when sent** to distinguish the historical sender from the current owner. Choose **Lock** to clear the display.
4. After a transfer without the snapshot, the new owner selects the acquired name in their own browser. Threads without matching keys stay locked. Open a new **Direct chat** with the other name. The participant who can still read that conversation chooses **Share history**. Check the recipient's name, wallet, epoch and device fingerprint in the wallet prompt. Sharing delivers access to those messages permanently.
5. **Share older history** continues through older inbox pages. Only the active pair's messages are eligible. If a page is interrupted, repeat it. Previously confirmed shares are kept. The new owner selects **Refresh history** and can read the thread again after reload without a second share. Repeat separately for each conversation.

The same procedure can restore a conversation if one participant can still read it. For recovery without a peer, prepare a separate code while the messages are readable.

## Restore on a new device

1. On a device that can read the messages, open **Messages → Saved messages → New device recovery**. Choose **Create backup code**. Save the new code privately offline before choosing **I saved it · Back up**. Keep the previous code until you see confirmation.
2. Approve a read for each 50-message page and a separate, one-minute authorization to replace the snapshot. Check the username and count. Only readable inboxes of 1–250 messages are supported. A snapshot omits messages sent later. Repeat after new chats. Each update creates a new code.
3. On an empty browser using the same deployment and relay, connect the same current username wallet. Open **Boards → Recovered**, paste the code and choose **Restore messages**. Sign each requested page. No test funds, gas, original device or online chat partner are required. Later visits use **Unlock history**.
4. After a transfer use the signed handoff or a participant share first. The new owner must create a new backup. A code does not move with the NFT. An old .caw file still requires its original browser. Without an existing backup, a usable device or a peer who can share the messages, NFT ownership alone cannot reconstruct lost keys.

The browser generates 32 random bytes. The code is the hex encoding of those bytes. The browser encrypts a fixed-width list of record IDs and message keys using AES-256-GCM, a fresh 12-byte IV and a 128-bit authentication tag. The additional data binds the deployment, name, wallet, ownership epoch, previous revision, count and save deadline. The wallet signs a commitment to the encrypted snapshot. The relay accepts a current-owner signature within the save window only if the previous revision matches the stored one. The deadline governs saving. It does not expire an accepted snapshot.

The first authenticated history page carries the matching signed ciphertext. The receiving browser verifies the signature, authenticates each archived packet against its historical signers and checks decryption before committing any envelopes. It wraps keys to the new device. Only these local encrypted envelopes are added to IndexedDB. Recovery never copies a device private key, changes the original records or authorizes another NFT transfer. The receiving device for a signed handoff remains the one that can confirm its delivery and open its .caw file.

The relay can withhold or roll back its own data. The code alone is sufficient to open a copied snapshot with the matching ciphertext and public metadata. Keep it away from the relay, use an independently served client, and never use a wallet seed phrase as a code. A malicious client or compromised device could see the code. No transfer can erase retained plaintext, keys or old snapshots. These are local prototype limits.

For the browser test set CAW_DM_HOME to a new private directory owned by the test user outside the checkout. Use the same environment for a fresh disposable portal and for `python3 test-recovery-browser.py --separate-relay`. The test checks the synthetic relay database directly. Do not run it on a personal inbox.

## Interrupted reads

On a recognized timeout or dropped connection, the affected portal or relay waits 120 ms and retries a live poll once at the same cursor. It checks the chain again and rechecks both owners before returning packets. A changed ownership epoch ends the chat. A persistent transport failure returns HTTP 503 with no messages.

For saved history, only the chain check and the relay's internal page verification can retry once each. The relay consumes the challenge before verification and checks ownership and expiry again before releasing the page. It enforces both the signed deadline and 60 seconds of monotonic elapsed time, so setting the clock back cannot extend access. If the read still fails, unlock again with a fresh challenge. Automatic retries never replay a signed request, message, grant, delivery or transaction.

Set `CAW_DM_DIAGNOSTICS=1` on the local processes to log retry and failure categories. Diagnostics can include the stage, attempt and module line numbers. They omit exception text, request bodies, chat tickets, addresses and signatures.

## What the relay can see

The relay stores ciphertext, public keys, signatures, encrypted message keys, participant identities, block references, lengths and timestamps. It has no decryption key. It can withhold records, change their display order or refuse service. The local chain and relay cannot establish global completeness or independent finality. Only the username transfer uses an EVM transaction. Messages and their keys stay off chain.

Use an independently reviewed client, a trusted browser profile and an independently checked wallet RPC. A party that can replace the JavaScript running in a participant's browser could read messages there. Non-extractable keys can still be used by code running in that origin. The separate-client test checks process separation on one computer. It provides no isolation from an administrator controlling the computer or its network sources.

The default combined portal serves its own client. To keep the relay out of the code-serving path, run a second copy from reviewed sources. Supply the same disposable RPC, verified registry and local action deployment JSON you used for the portal. Set a different stable UI port. For a relay on port 34736, from the repository root run

```sh
CAW_DM_RELAY_PORT=34736 CAW_RUNTIME_ACTIONS="$ACTIONS_JSON" \
  node integration/local-console/registration/wallet-server.mjs "$RPC" "$REGISTRY" 34737
```

Open the client at http://127.0.0.1:34737/ and keep using that origin. Only DM requests and bounded JSON responses cross to the other process. The client host serves the source, art and configuration and uses its own local EVM reads. Both processes use loopback. There is no public deployment.

## How the handoff works

- Each device creates a non-extractable RSA-OAEP 3072-bit private key in IndexedDB, scoped to origin, chain genesis, registry, name, owner and epoch. Changing port or clearing site data loses access from that browser. Wallet signatures authorize the matching public key and a short-lived P-256 message signer. The live connection confirms ephemeral ECDH keys and derives direction-specific keys using HKDF.
- Each saved packet uses a fresh AES-256-GCM key. The sender independently wraps it to both wallet-authenticated device keys and encrypts a copy for the live session. The signed packet binds both envelopes, ciphertext, IV, signed invitations, canonical block hash and sequence. The receiver checks that the live key matches its saved envelope. These device envelopes do not provide forward secrecy against later device compromise.
- Each page request binds a single-use, 60-second challenge to the deployment, wallet, epoch, device and cursor. For sharing, the signed page request also displays the destination. The server validates ownership before and after the read. The browser reconstructs both signers at the archived block through its wallet, verifies the signed packet and opens messages locally.
- Sharing rewraps only per-message keys for a signed recipient device in the new live chat. The original ciphertext stays unchanged. A grant signs the original record ID, new block hash, new envelope and both fresh invitations. The relay requires a current matching pair, evidence that the sharing device received the record or a prior grant, and a matching ownership epoch. The recipient independently checks both sets of historical signatures and authenticates the original ciphertext before display.
- Open views check live ownership approximately every 1.5 seconds. A transfer locks the old view and ends the chat. A suspended browser or stalled RPC can delay detection. Open history also expires within about two minutes while running. A previous owner can retain old copies and can still read any thread they separately control through its other name. New sessions use the successor's device key.

## Optional delivery confirmation

The relay can accept an encrypted delivery even when the new browser has yet to open it. After unlocking the inherited inbox, the recipient can choose to sign a confirmation. The client scans the saved records again, checks the complete signed set and opens every referenced ciphertext before asking the wallet to sign. A missing record, duplicate, unreadable ciphertext or incomplete scan stops confirmation. A snapshot covers up to 250 entries and verification examines at most 500 records. Additional conversations may need a peer share.

The signed statement binds the deployment, username transfer, ownership epochs, recipient device, snapshot and count. The recipient submits a signature to the relay with the delivery code. No decrypted text or device secret goes to the relay. The relay checks current ownership when accepting the statement and stores the receipt in the existing archive. It can delay or withhold a response. A signature attests to a wallet's statement and cannot prove that a person read anything or ran an unmodified client.

The sender's browser keeps the most recent delivered encrypted package and transaction hash for that account for later verification. That package includes metadata and encrypted key envelopes. Clearing site data or completing a later delivery can remove this local reference. In **Wallet**, open the handoff panel and use **Last delivery → Check recipient signature** to recheck the transfer and signature without requesting inbox access. Pending means the client has no signed confirmation. Neither check sends a transaction or moves CAW. Signing is optional and has no effect on ownership, access or the separately mined NFT transfer.

## Save and reopen an inherited snapshot

In **Saved messages**, unlock a delivered inbox in the browser that received the name. Choose **Save encrypted .caw file** while the relay is available. Review the wallet prompt for each page. The browser checks the entire signed snapshot, opens each matching packet and saves only the encrypted packets and signed delivery in an encrypted file. The limit is 250 inherited messages and 4 MiB. Newer messages and other conversations are outside that snapshot.

To read the snapshot if the DM relay is unavailable, load the same client on the same browser origin, connect the current wallet, select **Saved messages → Open .caw file** and sign the local request. No CAW, gas or DM relay request is needed to open it. Keep the receiving browser’s original site data. The file cannot restore a lost device key. The app still needs the local chain, including the original message blocks and transfer receipt. File access does not restore the relay database, deliver new grants or permit a transfer while the relay is offline.

The browser checks the current username, owner and epoch, the recipient’s device, both signed handoff statements, the canonical NFT transfer, ordered packet IDs and the original authorizations before displaying the conversation. Timestamps come from stored metadata. The application locks access on transfer. A former owner can retain earlier data and keys, so this cannot revoke copies they control.

To test two successive transfers on a fresh local portal, run `python3 test-succession-browser.py --separate-relay --archive` from this directory. The browser test interrupts the first delivery, retries it after reload, checks receipt confirmation, reads the file with relay calls blocked, rejects damaged bytes, withdraws the test credit, then sends the name and original conversation to a third browser. Both earlier owners and the peer are offline for the final recovery.

## Persistence and checks

Node 24 stores the archive at `~/.community-caw/local-dm/participants-v3/dm-history.sqlite`. To override the parent, use the same absolute `CAW_DM_HOME` on private storage outside the project for each relay restart. Use a Linux filesystem under WSL. Keep the deployment, canonical blocks, archive and participant browser profiles. A new disposable chain has a different archive. The earlier operator-readable archive and recovery file remain isolated, with no automatic migration or retroactive confidentiality.

Follow the [Chromium and EVM checks](SOCIAL.md#repeat-the-check). The test verifies a signed ERC-721 transfer using its receipt and current authority, denial of both an outstanding and a new request by the prior owner, a locked successor before sharing, signed grants for five unchanged packets, recovery on reload, continued access after an independent process reopens the archive, and inability of the original key to open either envelope of the sixth message. A controlled unit fixture separately covers a later transfer of the other username.
