# How can the source let holders read without exposing a node?

**Optional setup check for the operator of a disposable local archive.** Keep [the proposed holder checkout](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/8a90899caae23809bcbf53d13bddfd853a092549/release/sepolia/replay/block-range/logbook/TRANSFER-VISIT.md) at `8a90899c`. The operator uses a separate copy of the tools here. No changes to either holder's reader, private files, reference procedure or trust decision.

The [preflight](source-window.mjs) asks a local, locked archive for the **whole** agreed range. It checks the selected start and end of the range, ordered program references, receipts, the two-stage state requests for every name, and the block ends around funded writer transfers. It rereads both stops and the network number. The resulting finite list of requests and filtered answers lives in memory. The [local socket](source-socket.mjs) answers only those exact reads. It has no live forwarding path. A deadline, missing record, new request or changed block cannot make it ask the node for more.

**This cannot establish an independent route or choose the reference.** The source prepares a limited view from its own observations. Two people reading one source share a dependency. Each must collect and retain their own files and obtain the witness's card and digest separately before the outage. The witness needs a genuinely different basis for recognizing the intended chain and both stops. Replaying this view to the witness, starting two copies of it, or matching file digests proves none of that. If independent observation, private transport or host isolation is unavailable, stop at the setup check and report the gap. The [unsigned practice service](../../geth/sourcecheck/README.md) is never a source for the witnessed trial.

## Reproduce the portable checks

Use Linux with Node 24.20.0 and the reviewed checkout from [the operator instructions](../../geth/sourcecheck/README.md). Work from this directory on a disposable machine. The tests need only the repository examples, Node and its built-ins. They run the HTTP parser over in-memory streams, without opening any port or accepting external input.

~~~sh
node --test --test-isolation=none --test-reporter=spec source-window.test.mjs
~~~

**27 December 2026 UTC.** On Windows with Node 24.22.3, all 13 [tests](source-window.test.mjs) passed. The invented 17-block history has two names, three posts, 24 receipts and two funded transfers. The preflight made 71 reads for 68 distinct requests. The reader checked 36, 36, 39, 39 and 39 slots at 11, 12, 15, 16 and 17. Two fresh reads agreed with the upstream disabled. Dropping the second reader’s proof at 12 stopped that reader while the other could still reopen. A separate loopback check on the same machine used the Node fetch client, saw 71 reads and reopened after the local listener closed.

The first expanded test run passed 11 of 12. Our assertion called an unavailable reply target missing. A receipt-only source cannot prove the link to the parent transaction. We corrected the assertion to require the original text and an **unchecked** reference with no invented link. The reader was unchanged. The thirteenth check covers the first stopping stage. Image references survived without fetching images. Original writer, payment recipient at action time and later holder were checked separately.

**28 December follow-up.** [The Linux command check](return-lab/README.md) opened and closed the saved-response socket, exercised collection and resumed after two planned interruptions on one machine. A live operator node, the real private channel, custody and an observed outage still need independent checks. The saved-source check cannot establish signed-transaction association or select a chain. It involves no wallets, payments or release decision.

## Operator check before offering a route

Use a dedicated unprivileged Linux account, an isolated disposable local history, a previously reviewed Node installation and a trusted checkout. Leave unrelated services alone. Never expose an Ethereum port or a shell. Use [Geth's security guidance](https://geth.ethereum.org/docs/fundamentals/security) and review the [Unix socket behavior](https://nodejs.org/api/net.html#ipc-support). Keep the source distinct from both holders and the witness.

1. Start with your own independently understood trial records. Choose the first height at or before the block preceding the first eligible funded transfer, and the agreed last height. Use the [range conventions](range.md#agree-the-inputs-before-the-outage). PARENT, EARLY_HASH and END_HASH are distinct private files with the 64 lower-case hex digits of the respective hashes, no prefix. ROLES is the ordered four-pair program manifest. Keep each as a regular, owner-only file under a private directory. Use absolute canonical paths. Do not put any secret in these files.
2. Use an already available read-only archive on 127.0.0.1 with an unprivileged port. The data must be synthetic. This optional path uses block receipts, hash-only headers and proof queries by height or by canonical block hash. It does not support individual transaction lookups, arbitrary storage keys, another URL, or a provider token. Do not unlock an account, start an external listener or relax security to make a check pass.
3. Set the variables below privately. EARLY and END are decimal heights. NODE_PORT is the local operator's port. The only command needed to test the source is `check`. It creates no listener or output files.

~~~bash
set -euo pipefail
umask 077
source_args=("$NODE_PORT" "$PARENT" "$ROLES" "$EARLY" "$EARLY_HASH" "$END" "$END_HASH")
node source-socket.mjs check "${source_args[@]}"
~~~

A stopped check reports the first stage. Keep the cause and the first refusal locally. Verify the agreed parent and height range for a header failure. Check the availability of historical state paths for a transfer proof failure. Never delete a transfer or lower the agreed end to get a pass. The holder's check separately enforces isolation of the transfer within its block.

## Private transport boundary

Only after local review and a working **separately authenticated channel** for that holder, the source operator can use a fresh empty private directory for one read session. Choose a short absolute path owned and writable only by the operator. Use separate sessions for A and B. The command repeats the preflight, then opens only the local filesystem socket `reads.sock` in that directory. It does not set up transport, expose an IP port, use credentials or publish anything.

~~~bash
node source-socket.mjs serve "${source_args[@]}" "$EMPTY_PRIVATE_DIR"
~~~

* A holder needs their already trusted private service to present only this socket as the private 127.0.0.1 read endpoint on their isolated station. The holder uses the frozen reader in block mode. Never provide shell access, general forwarding, file shares, the Ethereum node socket, an unlocked account or a fallback. Do not use a web browser. Write down who controls the channel and its dependencies. If that transport is unavailable, record a blocker.
* The socket accepts a compact individual JSON-RPC POST from the reader. It checks the exact method and parameters against the preflight, with numeric IDs 1–96, a 4 KiB request limit and no credentials, browser origin or batch. It accepts the local chain number, selected hash-only block reads, nonempty block receipt groups, four terminal account proofs and only the derived proof groups for the checked states. Already public history can be inferred from the requests and responses. Treat even synthetic records as private. Transaction labels alone prove no link.
* The response budget is 128 MiB or three times the number of distinct requests plus 32, whichever limit is reached first. Stop after the holder finishes. The socket closes automatically after 15 minutes of process time. Check closure and revoke the associated route separately. A timeout does not certify a cutoff or terminate the actual archive. Preserve any interrupted store and use a new session only after confirming both stops again. A stale socket path is never reused.
* Agree on the rolling order in [the visit procedure](TRANSFER-VISIT.md). Preserve the two complete archives before loss. The witness must observe both commitments before either reboot, both returns before cutoff, removal of source and fallback routes, then a new private challenge. Both answers are committed before local selection. Keep the original builder out of every role.

Report only the source revision, environment, role overlap, **setup only** or witnessed status, counts, stage or first refusal and any disagreement in [#103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). Withhold all paths, endpoints, account details, credentials, digests, raw files, names, amounts and screenshots. The private channel, machine isolation, independent observation and witnessed loss must be established by the participants.
