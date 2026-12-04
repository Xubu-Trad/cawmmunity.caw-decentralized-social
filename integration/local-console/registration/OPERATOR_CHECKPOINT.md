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
