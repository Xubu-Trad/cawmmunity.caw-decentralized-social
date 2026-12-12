# Saved local CAW deployment

The portal runs an Anvil test chain and the encrypted participant relay on loopback. Use test accounts and test tokens only. The standard `--portal` fixture remains disposable for independent tests. The persistent manager has a separate, explicit first-run command.

## First use on Linux or WSL

The staking-tree contract has a different runtime hash. A funded home created with the previous ledger requires its original checkout, such as commit `3941f923`. Keep that home intact and create a different home for this version. No conversion or automatic balance movement takes place. Retain [local post media](post-media.md) with the rest of the deployment when backing it up.

Use the [local console prerequisites](SOCIAL.md#repeat-the-check) with Node 24, Python 3.10 or later and Anvil with historical state support. The tested version was Anvil 1.5.1. From this registration directory, choose a new private path on a Linux filesystem. Keep the live data outside the checkout.

```sh
HOME_CAW="$HOME/.community-caw/my-local-chain"
# Run create only for a new deployment. It refuses an existing directory.
python3 persistent-portal.py create --funded --home "$HOME_CAW"
python3 persistent-portal.py serve --home "$HOME_CAW"
```

Use `--funded` only with `create` for the [NFT account](SOCIAL.md#fund-a-username). Omit it for an older wallet-paid test fixture. Serve an existing home with its original configuration. Creating another home starts a separate deployment and does not migrate funds, names, posts or messages.

Open [Hunter’s Boards](http://127.0.0.1:34736/#/boards). The Workshop shows the local RPC address. Add only this loopback test network to a test wallet. On another terminal use the same absolute path to stop the service, or press Ctrl+C in its foreground terminal.

```sh
HOME_CAW="$HOME/.community-caw/my-local-chain"
python3 persistent-portal.py stop --home "$HOME_CAW"
python3 persistent-portal.py check --home "$HOME_CAW"
python3 persistent-portal.py serve --home "$HOME_CAW"
```

Keep the portal origin and RPC port stable. Only one manager can use a directory at a time. If a port is occupied, stop the conflicting test service. If loading fails, preserve the entire directory and inspect the error. The manager never deploys a replacement on restart.

## What stays on disk

* The manager records the deployment addresses, genesis, latest header and Anvil state including historical blocks, transactions, logs and prior state. It checks a SHA-256 digest for accidental corruption, saves through a private temporary file and atomically replaces `ledger.gz`. The browser still verifies messages against their original blocks and owners.
* The participant relay stores the encrypted history, envelopes, delivery receipts and encrypted device backups in `participants-v3/dm-history.sqlite`. A local identifier binds the database to the saved chain. A missing, malformed or unrelated archive stops startup. These checks do not protect against a person controlling the entire machine or a rollback of both files.
* On the saved RPC the manager waits for each submitted transaction to mine. It checks that the receipt belongs to the saved block, syncs the replacement snapshot, renames it and syncs the containing directory before returning the transaction hash or exposing a receipt. Readers can run together between saves. A failed commit stops the service. Free the needed space, restart the same home and check the receipt before trying another action.
* Use only the RPC address shown in the Workshop. Its supported methods are listed in `saved_rpc.py`. The internal Anvil port is temporary and bypasses persistence. This design assumes local automining, a small chain and a filesystem that honors sync. Each write copies the full local chain. The archive uses separate SQLite commits with extra synchronization. Back up the **entire directory while stopped** and restore both files together.
* Close active chats before restarting. Reconnect the wallet and unlock saved messages on the same origin. An open chat session is temporary. A new device needs a previously saved [recovery code](DIRECT_HISTORY.md#restore-on-a-new-device) for the current ownership period. No device private key or plaintext recovery code is saved by the manager.

## After an unexpected exit

Run `serve` on the same home, reload the tab and reconnect your test wallet. A request interrupted before a confirmation may or may not have committed. Check its status before resubmitting. The chain and the private inbox cannot share a single transaction.

If the username moved but the encrypted history did not arrive, reopen the pending handoff in the original sender browser and use the delivery retry. It checks the original receipt, searching the most recent 256 blocks if the wallet response was lost. Supply the transaction hash for an older receipt. This retries only the encrypted delivery. Keep that browser's site data until delivery is confirmed. Losing an undelivered parcel and its original browser can prevent recovery.

If a new-device restore was interrupted, reconnect as the current owner and retry with that ownership period's saved recovery code. A recovery code cannot recreate an absent backup or revoke copies someone already saved.

## Repeat the browser checks

Use Chromium with Playwright installed. The commands use private temporary folders and independent local deployments on ports 27440 and 26390. They leave their stopped test state in the printed folders.

```sh
bash test-persistent.sh 1440
bash test-persistent.sh 390
python3 -B test-saved-rpc.py
bash test-crash.sh 1440
bash test-crash.sh 390
```

Each run registers two names, publishes a paid post, exchanges two encrypted messages and creates a backup. It restarts the node and relay before transfer, after delivery, and after closing the recipient browser. The separate frontend remains running. On reload the app verifies the same post, transaction bodies, receipt logs, authority changes and inherited history. A new browser profile restores both messages without its predecessor’s device key. The tests also check former-owner refusal, the relay database, wrong and altered backups, and startup errors using private copies.

The crash runs instead terminate the isolated manager without a shutdown save, check that its children exited and restart the same saved deployment three times. They withhold the mined transfer response, interrupt the browser's outgoing delivery and interrupt a signed history read. They verify the original transfer count and identical encrypted packets after retry. The storage test interrupts snapshot replacement at three boundaries and simulates a write error. These are process crashes and browser interruptions on Linux with desktop and emulated touch Chromium. Physical power loss and disk failure require separate testing.
