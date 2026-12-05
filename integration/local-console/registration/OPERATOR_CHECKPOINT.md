# Exchange a signed green-portal checkpoint

Two operators can use this optional handoff to check that they see the same block. The observer reads their own node and signs a short file. The receiver checks its signature against a key they already trust, then checks the file against their own node. The file binds the disposable chain ID, genesis hash, height and block hash.

Use the PR checkout, the installed local-console dependencies and OpenSSH with `ssh-keygen -Y` support. Run the commands below from `integration/local-console/registration`. Each operator sets `RPC` to their own loopback HTTP endpoint. Agree on a height later than the activities under review, within the portal's supported range. Both operators must select that same height explicitly.

## Observer

In a new evidence directory, use an existing signing identity or a dedicated SSH signing key. The private key stays with the observer. For example, from the registration directory:

```sh
out=$(mktemp -d)
height=0x28
node operator-checkpoint.mjs capture "$RPC" "$height" > "$out/checkpoint.json" &&
  ssh-keygen -Y sign -f "$SIGNING_KEY" -n caw-feed-checkpoint-v1 "$out/checkpoint.json"
```

Send the receiver the JSON and its detached `.sig` file. Record who ran the node, how it acquired the chain, where its initial head came from and when the checkpoint was captured. A signature alone cannot establish those facts.

## Receiver

Authenticate the observer's public-key fingerprint through a channel you already trust. Create a local OpenSSH allowed-signers file with the chosen identity and its authenticated public key. For example, its single line can start with `observer namespaces="caw-feed-checkpoint-v1" ssh-ed25519` followed by the public key data. Keep this trust file separate from the received evidence.

```sh
height=0x28
node operator-checkpoint.mjs verify "$RPC" "$height" "$incoming/checkpoint.json" "$trusted/allowed_signers" observer
```

On success the command prints the agreed checkpoint. In the green portal's following feed, enter its `height` and `hash` under the checkpoint options before selecting **Watch feed**. On failure the command exits with an error and emits no checkpoint. Record any disagreement before choosing a different block. The signed file identifies a particular view at a height and can become stale after a branch replacement.

## Reproduce the local controls

With Anvil, Node.js and OpenSSH available, run `bash test-operator-checkpoint.sh` from the registration directory. This disposable local test covers the signing and verification workflow. Independent operator control, external checkpoint selection and public finality still require separate evidence.

## Verify a block acquired from a peer

Use Linux, Python 3, Node 20, OpenSSH with signature support and Geth 1.13.15 (commit `c5ba367e`) on PATH. This version supports the disposable Clique test chain. From the repository root run

```sh
npm ci --prefix integration/local-console
python3 integration/local-console/registration/test-checkpoint-peer-sync.py
```

The observer seals block 3 and signs its checkpoint. A fresh, non-sealing receiver starts with the same genesis in a different data directory. Before connecting, it must reject the signed height and print no checkpoint. It then syncs over Geth's peer protocol. The test stops the observer and requires the receiver's verification output to match the signed statement byte for byte. Keys and genesis are generated for each run, so the printed hashes vary.

Both processes and the disposable signer run on one machine. An independent operator can report this control separately from checking an actual handoff. For the latter, use the Receiver procedure above on your separately synced node, with an independently authenticated signer key. Record the source commit, client version, how the node obtained its chain, chain ID, genesis, selected height and hash, and the verification outcome. A successful control does not establish the ancestry or payouts of an earlier portal run.

## Verify a paid post after the source shuts down

Follow [Repeat the peer sync](../../../docs/POST_PEER_CHECKPOINT.md#repeat-the-peer-sync) with OpenSSH available. The replay signs the source checkpoint before peer sync, stops the source, and verifies the signature and selected block against the receiver's local RPC. The resulting hash is the input to offline post verification after both clients stop. A different checkpoint must reject the captured packet without printing payouts.

For the published input, the post at height 35 charges 5,000 test CAW. The re-mined receipt credits 2,000 and 3,000 to two stakers. The earlier archive of the same transaction credits 5,000 to one staker. The receiver checks the receipt on the branch covered by the signed checkpoint.

The output includes the statement, detached signature, disposable public trust file, receiver packet and result. The test creates the key locally. For a real operator handoff, obtain the observer's public key independently. One operator running both clients and choosing the sync tip cannot establish independent operator agreement.

## Open the signed receiver feed

Start the portal on the receiver's machine with the expected height and signer identity, a locally trusted allowed-signers file, and the received statement. Put its detached signature next to the statement as `checkpoint.json.sig`. Use the receiver's loopback RPC.

```sh
b=integration/local-console/registration
CAW_CHECKPOINT_HEIGHT="$height" CAW_CHECKPOINT_SIGNER="$identity" \
CAW_CHECKPOINT_SIGNERS="$trusted/allowed_signers" CAW_CHECKPOINT_FILE="$incoming/checkpoint.json" \
node "$b/checkpoint-portal.mjs" "$RPC"
```

Open `http://127.0.0.1:34742/checkpoint/following`, enter the registered reader name and choose **Watch feed**. Leave the manual height and hash empty. The status shows **signed receiver checkpoint** with the verified height and hash. The receiver checks the signature, chain ID, genesis and selected header before returning the feed and again on each head poll. Invalid signatures, missing settings and conflicting manual pins withhold the feed. A failed poll clears previously displayed payouts.

To reproduce the source outage and signature failure in Chromium, run the [two-node browser workflow](../../../docs/POST_PEER_CHECKPOINT.md) with `--following-browser`. It uses a disposable signer and a peer-synced receiver on the same host. After the source stops, the browser checks both payout rows, observes their removal when the signature is corrupted, and recovers them when the signature is restored.

For a clean-checkout comparison against your own receiver, follow the [signed paid-post handoff](samples/signed-receiver-feed/HANDOFF.md).
