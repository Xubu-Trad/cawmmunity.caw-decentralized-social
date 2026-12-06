# Verify the packaged 5,000 CAW post on your receiver

Use the exact PR revision cited in the handoff. You need Node 20, npm, OpenSSH with SSH signature verification, and a loopback HTTP RPC for a receiver that synced the disposable chain through block 40 and retains receipts and raw transactions. No wallet, signing key, source RPC or browser session is needed.

From the repository root:

```sh
b=integration/local-console/registration
s="$b/samples/signed-receiver-feed"
sha256sum --check "$s/SHA256SUMS"
npm ci --prefix integration/local-console --ignore-scripts --no-audit --no-fund
```

For the published **disposable fixture**, the allowed-signers file and the signed statement travel together. This command tests the fixture signature and compares the proof against your node. The fixture signer fingerprint is `SHA256:3P41ky3X0u62ZJwVYGRWtSyjMS5FAyl9fucjKbOy0ig`.

```sh
# Set RPC to your receiver's actual loopback HTTP URL.
node "$b/verify-signed-paid-post.mjs" "$RPC" "$s/fixture-allowed-signers" disposable-observer
```

For independently authenticated signer verification, replace the second argument with your own allowed-signers file containing the observer key you confirmed separately. Authenticate the checkout revision separately as well. The checksums detect damaged or substituted files relative to that revision.

The command verifies the checkpoint signature and genesis against the receiver, checks the archived receipt and its header path, then obtains the transaction, receipt and headers again from the receiver. It only prints payouts when the receiver's verified record matches the packaged one. A missing receipt, different branch, invalid signature or unavailable RPC exits with an error. The proof describes payouts credited by the post on that branch.

Expected checkpoint: height 40 (`0x28`), hash `0xd399688dcfc6116c289558a32766217114ef0b54139ded6632e7b0815aaed3bc`. The post is `hunter01`'s “post before branch replacement”. Expect a fee of 5,000 test CAW, with 2,000 credited to the address ending in `79C8` and 3,000 to the one ending in `b906`.

If you need to build the disposable history on your machine, use the [two-node browser replay](../../../../../docs/POST_PEER_CHECKPOINT.md#recover-the-followed-feed-after-source-shutdown). It generates a new test signing key. The packaged statement can be checked against a receiver that retained the matching branch. Record the checkout SHA, how the receiver synced, who selected its head and trusted key, checkpoint hash, post transaction hash and credit amounts. A local replay is separate from an independently witnessed historical checkpoint.

To reopen the receiver made by that workflow, wait for the replay to finish and both nodes to stop. In the same shell, with `tmp` set to the replay's output parent, start only the receiver in a separate terminal (set `run` to the full replay directory there). Use the same pinned Geth version. The command below binds HTTP RPC to loopback and disables peer discovery and peer connections. Geth can still bind its P2P TCP listener to all interfaces on an ephemeral port. Use an isolated host or network namespace if you require listener isolation.

```sh
run="$tmp/peer"
geth --datadir "$run/receiver" --config "$run/receiver.toml" --networkid 1337 \
  --nodiscover --maxpeers 0 --port 0 --nat none --http --http.addr 127.0.0.1 \
  --http.port 38211 --authrpc.port 0 --cache 64
```

In the verification shell set `RPC=http://127.0.0.1:38211` and run the verifier above. Stop the disposable receiver with Ctrl-C when finished.
