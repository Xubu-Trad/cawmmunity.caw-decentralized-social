# Can an operator offer an archive without a running node?

[Coordinate in #103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) · [Holder instructions at the proposed revision](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/8a90899caae23809bcbf53d13bddfd853a092549/release/sepolia/replay/block-range/logbook/TRANSFER-VISIT.md) · [Source limits](SOURCE-WINDOW.md)

**Yes, if you already hold the trial responses and the historical proofs.** The source operator can now test those files offline. There is no need to reinstall Geth, recreate a lost genesis, use a wallet, sign, expose a node or download anything from the builder. If you have only the final state, the check stops. A missing historical proof cannot be generated from a final balance.

On 27 December the [source check stopped before collection](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103#issuecomment-8114656069). The [earlier Geth trial](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8113853071) had a different purpose and its source is gone. Neither its surviving reports nor the [practice generator](../../geth/sourcecheck/README.md) qualify for this exercise. [Both dates are on hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8119715669).

## What to check privately

The operator should already control a complete, isolated, disposable **local** trial. Use a read-only working copy of your own records. Do not request a holder's private files, use a builder fixture, recreate earlier evidence, borrow the witness’s records or stop any public service. An earlier outage cannot be witnessed retroactively.

* Use absolute local paths on a private Linux system. Use an unprivileged account, trusted private directories (0700), regular files (0600), no links or concurrent writers. Use separate directories for the five ordinary files, the earlier proofs, the outside reference material and any socket.
* ORDINARY holds exactly `chain-id.json` (the string `"0xaa36a7"`), `blocks.ndjson` (one hash-only header per block), `receipts.ndjson` (one group per nonempty block, including failures), `proofs.ndjson` (four terminal program account proofs) and `slots.ndjson` (terminal account and storage responses). A local chain number authenticates nothing. Use the same Cancun trial profile, role order and data definitions as [the reader](range.md).
* EARLIER holds only `slots-HEIGHT.ndjson` for each required lower height. HEIGHT is decimal without leading zeros. Include the block before and the block of **every** funded writer change. Deduplicate matching heights and use the terminal file for the last height. Maximum seven earlier stops, 8 MiB each and 32 MiB combined. Keep the last stop and every participant. Never choose a smaller history by name.
* One proof response per line. An explicit JSON-RPC result wrapper is accepted for proofs. Different grouping and key order are allowed only within identical account evidence at the same block. A repeated, omitted, substituted or extra slot fails the check. Hash-only records cannot authenticate transaction labels.
* Supply the separately checked first parent, earlier height and hash, agreed end and hash, and ordered program identities from [the source instructions](SOURCE-WINDOW.md#operator-check-before-offering-a-route). The earlier observation must precede the first eligible transfer. Use a new source check when the end changes. The witness must still recognize the history outside these files.

### Check before offering to help

From this directory in a reviewed checkout with Node 24.20.0 and dependencies prepared offline, set the variables above privately. The check reads your saved data. It opens no listener and needs no operator credentials or account selection.

~~~bash
set -euo pipefail
umask 077
saved=("$ORDINARY" "$EARLIER" "$PARENT" "$ROLES" "$EARLY" "$EARLY_HASH" "$END" "$END_HASH")
node --permission '--allow-fs-read=*' source-socket.mjs saved-check "${saved[@]}"
~~~

The [adapter](stored-source.mjs) uses the existing [finite read checks](source-window.mjs). It reconstructs all required requests from the entire history and verifies receipts, program identities and storage against their blocks. Input files and proof wrappers are never served directly. A missing input stops the check. The source has no fallback to a live node. The output describes local capacity only. It does not certify custody, authenticate the supplied reference, establish that a person was offline or decide whether an exercise counts. Both independent holders still check the actual transfer boundaries with the agreed reader.

**Report only** the checked revision, platform, whether all stages completed, counts, dependencies and the first failure or disagreement. Keep records, hashes, names, amounts, addresses, paths and endpoints private. If the operator independently recognizes an eligible source, volunteer in #103 and wait for agreement on the origin, reference route, holders, outside witness and scope.

### After agreement only

The optional `saved-serve` operation receives the same arguments plus a new empty, owner-only socket directory. Follow the [private access restrictions](SOURCE-WINDOW.md). It reconstructs the limited responses again before opening the same local Unix socket for at most 15 minutes. It has no provider port or fallback. Never expose the socket publicly or share a general-purpose tunnel. Arrange two independently controlled restricted read paths. Record that both paths depend on this same source.

~~~bash
node source-socket.mjs saved-serve "${saved[@]}" "$EMPTY_PRIVATE_DIR"
~~~

The witness checks that each holder collected its own copy and kept independent references before either reboot. Both copies must reopen after cold restart before a simulated cutoff. Confirm loss of access to the builder, source and fallback copies, including any remaining socket. Keep the originals intact at their owners. Only then issue a fresh challenge. Compare the full answers before selecting a name offline. No user query goes to a provider. One person operating two reader processes still counts as one operator.

## Reproduce the controls

~~~sh
node --permission '--allow-fs-read=*' --test --test-isolation=none --test-reporter=spec source-window.test.mjs stored-source.test.mjs
~~~

On 27 December 2026, Windows Node 24.22.3 passed all 31 checks with network access disabled and read permission limited to the checkout (13 existing and 18 new). The [new tests](stored-source.test.mjs) used invented records. The adapter prepared 68 exact reads from 17 blocks. Two local collections reopened with 36, 36, 39, 39 and 39 checked slots at heights 11, 12, 15, 16 and 17. Both reconstructed three posts and two funded transfers. Removing one copy’s proof at 12 stopped its return and left the other readable. Reordered and regrouped proof paths worked. Wrong chain, parent or end, malformed replies, missing, duplicate, substituted or extra evidence all stopped preparation.

The Windows tests covered the in-memory path. [On 28 December](return-lab/README.md) we also ran the Linux file and Unix socket commands with invented responses. After the test source stopped, both folders reopened locally. Removing a proof stopped only the damaged copy. The private route between people, reference origin, physical custody and outage still need separate review. No operator or endpoint identity is inferred from these results.
