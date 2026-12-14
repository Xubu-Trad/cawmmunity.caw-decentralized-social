# Recovering from an external Sepolia checkpoint

[Historical observations](live/external.json) · [Bound node receipt](live/receipt.json) · [History link](live/link.json) · [Parent reader](../onboard/README.md)

## What the operator trusts

Choose two checkpoint services, a full beacon node and their expected **certificate public-key** digests before opening the archive. Get the expected keys through an authenticated channel you choose. Use the SHA-256 of DER SubjectPublicKeyInfo, as 64 lowercase hex digits. A certificate fingerprint, an account public key and a blockchain address are different values. Do not ask an untrusted recovery archive which service or key to trust.

The live reader requires three distinct SPKIs and six distinct HTTPS origins. It verifies each checkpoint and full-node connection against [Node's bundled WebPKI roots and hostname checks](https://nodejs.org/api/tls.html#tlscheckserveridentityhostname-cert) and the operator's supplied SPKI. Both checkpoint services must return the **same** finalized Sepolia epoch and root. Both can omit optional status flags. An explicit negative finality or optimistic flag fails. The full node must independently return the exact header as finalized, canonical and non-optimistic. All three must agree on the Sepolia genesis constants. The slot must be an epoch boundary within the one-hour enrollment policy. If an epoch starts with a skipped slot or the endpoints disagree during a transition, wait for a new eligible checkpoint. No silent fallback or majority vote.

The light-client bootstrap and execution proofs come from separate origins. Their headers must hash to the external root and prove the execution parent and committee. The existing [history proof reader](../independent/anchor.mjs) then checks the execution headers and state proofs back to the older starting slot. The archive origin is declared for separation and never contacted by this command. Origin checks cannot discover aliases, shared backends or collusion. Archive recovery checks the contents of local directories and cannot prove who supplied those directories.

## Reproduce the historical checks

Use the [locked Node and Go setup](../onboard/README.md#repeat-the-public-controls), from the repository root. Populate the two rebuilt Sepolia block directories as documented there. No network connection is required for verification once dependencies and inputs are present.

~~~sh
v=release/sepolia/replay/diverse
id=87fd8b88f49d184d5fbede51043d21bf87030214f05771f1f7f60ff359737e49
node "$v/checkpoint.mjs" verify "$v/live" "$id"
export CAW_EXTERNAL_ARCHIVES="$CAW_ONBOARD_ARCHIVES"
node --test "$v/checkpoint.test.mjs"
~~~

The retained fingerprint is the SHA-256 of external.json. Keep it separately from all three files. This example fingerprint only reproduces a historical observation. **It cannot be used to establish fresh trust.** The reader rechecks the fingerprint, receipt, timestamps, attested fields, full-node header hash, bootstrap and historical proofs on every reopen. A backup that can replace your fingerprint can also substitute an entirely different history.

## Collect a new checkpoint

Use a **new** private directory. Set A, B and C to the chosen HTTPS origins, without paths, credentials, ports or trailing slashes. Set A_KEY, B_KEY and C_KEY to their independently authenticated digests. Choose LIGHT for the light-client bootstrap, RPC for the history proofs and ARCHIVE for the intended replacement data provider. No service or key is selected automatically.

~~~sh
umask 077
node "$v/checkpoint.mjs" --online "$newdir" \
  "$A" "$A_KEY" "$B" "$B_KEY" "$C" "$C_KEY" \
  "$LIGHT" "$RPC" "$ARCHIVE" "$olderBeaconSlot" "$childHeight" "$firstTarget" "$secondTarget"
~~~

The last numbers are the older bootstrap slot, the exact next-slot child execution height, then one to four distinct target heights. See the [bounded history walk](../independent/README.md) for availability constraints. The example used 11771904, 12315964, 12332195, 12333044 and 12333260. These values expire as the chain advances. Collection is capped at three minutes. On success retain the printed **externalFingerprint** separately. Do not substitute the inner **fingerprint**. A failed command leaves no usable external decision. Never import a partially written folder.

For applications, call `const {file,receipt,fingerprint}=await external(directory,externalFingerprint)` from [checkpoint.mjs](checkpoint.mjs) and pass those values to the [parent recovery reader](../onboard/recover.mjs). Its internal node-mode receipt carries the independently supplied beacon root. The label does not imply that the user personally operates a node. The reader never transmits private intent, wallet data or deployment files to the checkpoint services.

## Limits of the 14 December 2026 rehearsal

The two [eth-clients listed checkpoint services](https://raw.githubusercontent.com/eth-clients/checkpoint-sync-endpoints/main/endpoints/sepolia.yaml) belonged to ethPandaOps and ChainSafe. PublicNode provided the full beacon header. Lodestar and ethPandaOps provided bootstrap and execution evidence. These last two hosts overlap the checkpoint providers by organization. The replacement archive was the public eth-act collection. The TLS pins were measured in earlier, separately authenticated HTTPS sessions. This establishes consistency with those certified endpoints. It does **not** show an independent out-of-band key handoff, independent administration or universal trust.

A separate live attempt deliberately supplied an incorrect checkpoint public-key digest. TLS verification rejected it before creating any output. The external root came from epoch 368530 at slot 11792960. Execution heights 12335737 → 12327546 → 12319355 → 12315964 linked back to the older beacon root. No checkpoint service signed a portable CAW statement. The retained TLS observations describe the collector's live checks and cannot independently prove to someone else that the HTTP responses came from those services. Another operator should repeat acquisition with their own sources. See [Ethereum weak subjectivity](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/).

Server operators can observe requests, times, IP addresses and historical interests. Logging or sharing the retained files discloses source choices. Local machine integrity, an accurate clock, trustworthy software, private retention of the external fingerprint and independent judgment about source operators remain assumptions. No public transaction, deployment, key recovery or change of custody occurs.
