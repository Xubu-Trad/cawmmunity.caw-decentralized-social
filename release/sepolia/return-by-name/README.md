# Return with a name, without a transaction reference

**PASS_WITHIN_SCOPE · local Anvil only. F02 and independent reproduction remain open.** Part of the review of [#82](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82), pinned to `33f64c8aff428106cf64d8d8c50bf042dec5d27e`. All code in this directory is separate from the pilot. No public contract, owner credential, hosted account, browser cache, sponsor log, transaction reference or saved authorization digest is used as a lookup input.

## Three different measurements

[ahdmesh identified](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/88#issuecomment-7760307042) that the old summary reported the stored file digest after comparing the actual output. The runner now computes the observed digest **before** decoding the expectation.

| Field | Input |
| --- | --- |
| `fixtureSha256` | The original UTF-8 file including its indentation and final newline. The pinned file starts with digest `b194500b`. |
| `measuredNormalizedSha256` | The newly returned stable observation from `compare`, normalized without consulting the file. |
| `expectedNormalizedSha256` | The parsed file passed separately through the same normalizer. |

For these JSON data types, sort object keys using JavaScript's default UTF-16 order. Keep array order, JSON string escaping and safe integer values. Use compact UTF-8 JSON with a single final LF. The two normalized digests must agree and the original strict structural comparison still has to pass. Each run's tip, archive and per-reader report values remain in `runs`. They are outside this stable digest.

[ahdmesh's follow-up](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/88#issuecomment-7791919378) showed that the measured digest was lost on a failed comparison. Once a valid aggregate has been measured, a bad expectation now yields `REFERENCE_INVALID` and a failed comparison yields `MEASUREMENT_MISMATCH`. Both terminate unsuccessfully with a JSON diagnostic on standard error containing only the reason, `INCOMPLETE` and `measuredNormalizedSha256`. Neither path emits a successful report or a data diff. A failure before measuring a valid aggregate does not acquire a digest. Only compare aggregate digests between operators. A digest of a small or predictable value can be guessed. Do not pass private messages or other raw observations to this function.

The reviewer could reproduce 18 of 19 fields from constants or the reference alone. A matching digest cannot prove an execution occurred. Document the independently obtained inputs and the actual run separately. The [offline storage exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/f6e929527863a12f23825d9def4224fd06d57e0f/release/sepolia/replay/block-range/state) includes an invented, downloadable two-name example with no raw trial data.

Run `node --test release/sepolia/return-by-name/measure.test.mjs` for format and mismatch controls without starting a chain. A computed digest of the example file alone cannot stand in for a new run. No fresh funded trial is claimed by this reporting change.

## Reproduce

Use a clean temporary checkout and the [pilot prerequisites](../pilot/RUN.md) including the three locked JavaScript installs, Node 24.20.0, Anvil 1.5.1 and the pinned offline Geth module (Go 1.27.5, Geth 1.17.11). Rebuild `four.json` from the frozen package. The output used for this check had SHA-256 `7b4032920e82582ff5d5e5cf5957e4f9ead8396e96101a94d823b900efd59bb7`. The runner also checks the four individual compiler outputs and original harness pin independently.

```sh
node release/sepolia/return-by-name/rehearse.mjs /local/rebuild/four.json
```

Run again from another checkout or machine. The aggregate [expected observations](expected.json) must be identical. End hashes, addresses, random keys and archive hashes should vary between fresh trials. Report versions, source and output digests, actual counts, changed results and failures. Share no signing materials. Do not substitute a report for an authenticated header.

## What the reader needs

1. The exact registered name. The fixture uses `nightjar`. Search the verified original name even if the display name differs.
2. A network profile, reviewed build, independently chosen end height and hash. Here the fixture runner supplies that pair out of band. It checks the test genesis and reproduces four CREATE addresses from the transactions. It cannot establish public consensus or the freshness of the anchor.
3. A readable copy of the public execution history and state proofs for the required interval. One local node has no signers. It receives the initial transactions by replay. A private temporary directory holds only the resulting public read transcripts. They are scoped to the question and deliberately contain no index of matching answers. A query for a different name can require a different set of proofs.
4. A separate still-valid authorization method to **act**. A public read restores no key, permission, private message or entitlement. The original synthetic wallet authority remains with the test participant. No administrator or developer can grant control from the public data.

The isolated CLI `reader.mjs FOUR_JSON READS_JSON NAME HEIGHT HASH` consumes files. A second implementation, `independent.go NAME HEIGHT HASH`, reads the same public RPC rows from standard input when built under the pinned Geth module. The harness makes and removes both read transcripts within one run. It offers no URL, secrets, live credentials, submit or resend switch. Neither reader requires an online service. A stand-alone reader that is operated by the builder remains a builder test.

## Where to look

- [Fixture](fixture.mjs) creates a temporary instrumented copy of the pinned original local runner. The four constructor checks, all signed transaction replays, both receipt tries and existing balance assertions stay in place. It inserts 72 empty blocks before a new payer helps the retained wallet exit, then 69 after peer settlement. It also stops the originating node before recording the second transcript. All listeners are local. The isolated token requires chain ID 11155111, which alone never identifies public Sepolia.
- [Walk](walk.mjs) follows parent hashes back from the separately specified end, in pages of 32, with a hard total limit of 192. Each nonempty block is looked up by number too. It checks every raw transaction and consensus receipt commitment and the actual empty roots. The trial accepts only the known genesis, timestamps, zero or one transaction per block, direct CREATE sequence and single funded-wallet profile. No claims about arbitrary chains or mixed blocks.
- [Name lookup](return.mjs) follows ownership events from issuance, checks their account proofs, recomputes post IDs and keeps authorship at the historical epoch. It uses the original bounded reader at each authenticated matching block to verify the mined ML-DSA authorization, nonce, receipt and account change. A name or a log alone cannot establish the match. Comparing proven state before and after each wallet action separates lifetime earnings, pending rewards, stake, available credit and withdrawn tokens.
- [Archive](archive.mjs) allows a bounded set of read methods only. The [fresh CLI](reader.mjs) reopens the files after both nodes and the instrumented runner have exited. The new process receives only a limited environment and no private participant state. Missing or unrecognized data leads to `INCOMPLETE`. There is no automatic retry of an authorization.
- [Geth reader](independent.go) derives headers, transaction senders and four addresses from the public data. It reconstructs both tries per nonempty block. It opens account and storage paths with Geth, decodes the registry and vault layout, reproduces carried reward division and checks wallet custody and nonce. It ignores RPC contract getters and the JavaScript report. [Check](check.mjs) compares all fields at each common height. This is an independent code path for inclusion and state proofs. It does not add a second ML-DSA implementation or a second execution of contract code in Geth.

## Results in whole test CAW

| Block | Record | Available | Stake | Pending included in available | Withdrawn into the wallet |
| --- | --- | ---: | ---: | ---: | ---: |
| 7 | Registration | 0 | 0 | 0 | 0 |
| 19 | Seller, after a peer post | 109,900 | 100 | 11,000 | 0 |
| 20 | Buyer wallet, epoch 2 | 109,900 | 100 | 11,000 | 0 |
| 24 | New income | 115,900 | 100 | 13,400 | 0 |
| 25 | New owner's post | 110,900 | 100 | 0 | 0 |
| 97 | Return with no reference | 110,900 | 100 | 0 | 0 |
| 98 | Unstake via replacement payer | 111,000 | 0 | 0 | 0 |
| 99 | Withdrawal | 0 | 0 | 0 | 111,000 |
| 170 | Cold return after settlement | 0 | 0 | 0 | 111,000 |

Direct lifetime earnings 27,600 and staking earnings 13,400 persist. Neither counter is added to the withdrawable amount. The former owner's withdrawal and a stale recipient epoch reverted at blocks 21 and 22. The two posts retain distinct writers. A recovered receipt never implies that the caller is still the owner.

At both 97 and 170, the unchanged recent 64-block search finds no verified action. This proves only a bounded miss. Both cold readers cover 170 headers at the second checkpoint, including 29 transactions, 27 successes and 2 reverts. The shorter prefix shares the first six states with the longer run. Do not add these counts together.

Both readers must refuse the 18 altered histories and input choices in [the comparison](check.mjs). The first Geth run reported an RLP list error at the **empty** storage root. The fixture now checks that exact root and the single committed `0x80` encoding before treating it as empty. A changed sentinel fails. Nonempty account and storage paths always go through trie verification. An early transport check also hit EPIPE when an invalid argument made the child quit before its input arrived. The bounded input is now consumed first. A pipe error never counts as rejection evidence.

## Still required for F02

A separate participant must independently authenticate a fresh anchor and use an archive and client outside the builder's control, after absence, without a saved receipt or authorization digest. Demonstrate a new authorized action through independently operated payers or self-payment with the original service gone. Keep the public search bound explicit. Demonstrate resumable indexing of mixed activity, other wallet profiles, conflicting views, an unavailable archive and stale checkpoints. Test the public pilot only after separate approval. The new local result proves neither operational independence nor public acceptance.
