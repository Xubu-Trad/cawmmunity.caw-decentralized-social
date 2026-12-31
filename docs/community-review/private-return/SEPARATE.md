# Which history did I hold?

**Optional offline software review · 31 December 2026 · Fictional inputs only**

Two histories can agree on the first stop and every balance yet assign the name to different people. Saving an observation outside both archives gives a returning reader a way to reject the other history, even if it arrives with a complete, consistent set of replacement receipts. Whether the observation itself is authentic is a separate question.

**[The hold in #103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) stays in place.** No one needs to announce a role, install a tool, repeat a step, share a record or send a private message. The [agreed instructions](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/d41d2e45282447b8243b7864f6cde68ff22af8af/release/sepolia/replay/block-range/logbook/WITNESS-DAY.md), reader and source preparation remain pinned. The code below is outside that procedure. No live archive was collected and no outage took place.

[Can the readers finish without network connections?](PRIVACY-TEST.md) The optional software check uses only invented records. It leaves the ordinary commands unchanged.

## What can be checked alone?

The [local reader](check_separate.py) takes the observation through its own read-only directory handle. It never creates a replacement observation. The holder's earlier references stay apart from later witness material. A failed witness check cannot automatically turn into a successful archive-only result.

| Required input | Archive only | With the witness record |
| --- | --- | --- |
| Current private directory | Five ordinary files, six earlier proof files and the three original records | Same archive plus the holder and witness records |
| Prior holder references · descriptor 3 | Two receipts binding the original response files and the proof inventory | The six earlier references, complete before the first witness step in the fixture |
| Separately retained observation · descriptor 4 | Exactly the outside observation digest for heights 20 and 30 | Same digest, also checked against the earlier holder copy |
| Later records · descriptor 5 | No witness input | The issued challenge and final record digests |
| What a match means | The retained bytes and proofs reconstructed the same history locally | The local comparison also matched the recorded witness sequence and the holder's own answer |

No participant supplies a username to a provider. Both paths check all accounts, all eleven files, seven proof heights, three funded writer transfers, ownership periods, credit, stake, earnings, recipients and publication order. The [frozen verifier](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/8a90899caae23809bcbf53d13bddfd853a092549/release/sepolia/replay/block-range/logbook/transfer-boundaries.mjs) checks the historical paths first. The [local accounting comparison](SECOND-LEDGER.md) requires the Python and JavaScript ledgers to agree and the Go reader to derive all four post IDs. Inputs are read again before success. The child processes receive bounded data through pipes and no inherited reference folders. There is no upload, selected name, public sign-up, approval key or new trusted service.

The comparison deliberately says the original save is unconfirmed, even when everything matches. [A contributor showed why that matters](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8258417760). An interrupted operation can leave the same files as a successful one. A missing result, nonzero exit or disagreement is inconclusive. Preserve original records privately and stop. Do not fill gaps from another person's copy.

## Reproduce on disposable inputs

Use the [clean reader instructions](README.md#reproduce-without-joining-a-trial) and the [offline Go prerequisites](SECOND-LEDGER.md). Work from a private copy of this directory on offline Linux with only loopback visible and temporary memory at `/dev/shm`. The module cache must already contain the independently checked Go dependencies. Review the checkout first. The examples construct their own data and directory handles. Never point them at a participant folder or use a prebuilt binary from an archive.

```sh
set -eu
umask 077
ulimit -c 0
test "$(git -C "$FROZEN" rev-parse HEAD)" = 8a90899caae23809bcbf53d13bddfd853a092549
test -z "$(git -C "$FROZEN" status --porcelain --untracked-files=all)"
test ! -e postid/postid
test ! -L postid/postid
export GOWORK=off GOFLAGS= GOENV=off GOTOOLCHAIN=local GOPROXY=off GOTELEMETRY=off CGO_ENABLED=0
(
  cd postid
  go mod verify
  go test -mod=readonly -count=1 ./...
  go build -mod=readonly -trimpath -buildvcs=false -o postid .
)
node separate_example.mjs "$FROZEN"
node replay_interop.mjs "$FROZEN" --witness-record
```

The reader emits one status line without the underlying values. The test harness can print file locations on a test failure. Keep terminal logs private.

## What the examples measure

* The [archive example](separate_example.mjs) uses two encodings of one history. Different line endings in a receipt file are accepted with that copy's own earlier receipts and the same outside observation. Replacing the holder's receipts with the other copy's receipts is rejected. No normalizing or rewriting takes place during verification.
* A different history has equal credit, stake, direct earnings, staking earnings and pending income at all seven heights. Both histories pass against their own inputs. Exchanging only the outside observation stops the check. Post writers remain distinguishable from current holders and earlier recipients.
* The [witness example](replay_interop.mjs) repeats the history with the same six earlier values and a different challenge. The two distinct later records work with their own observation sequences. Swapping them fails. A missing outside record, using the same folder twice or choosing the wrong mode also fails.
* Both modes check fourteen histories whose altered bytes have matching file receipts. Header, receipt, program, terminal storage, historical storage, earlier reference and accounting checks prevent a file-only match from deciding the result.

## Local run

[File digests, controls and limits](separate-results.json) · [Archive fixture](separate_example.mjs) · [Witness fixture](replay_interop.mjs)

The Linux test used only loopback and disposable storage in memory. It checked 55 source and fixture files against the frozen revision and 24 files against [the preceding local tool](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/712c705400c60fbd548823d31c8c1abc1d7e18b4/docs/community-review/private-return) before applying this change. Node 24.20.0, Python 3.10.12 and Go 1.27.5 were used. One operator produced both sides of every example. Counts overlap the earlier regression tests.

| Fixture | Matches | Expected stops |
| --- | ---: | ---: |
| Archive only | 4 | 66 |
| Witness records with separate earlier, outside and later references | 6 | 30 |

The 66 stops cover eight missing inputs or invalid mode choices, 17 omitted files, 21 different inputs, six file or folder safety cases and 14 internally consistent file receipts with failed history checks. The witness cases include the 19 existing replay refusals, six observation or mode checks and five checks for later evidence. Both examples end by rechecking untouched inputs. An early test left an extra directory inside its fictional archive after the nesting case. The final positive control correctly stopped. The fixture now moves that directory back out before continuing.

The earlier two receipt perspectives, swapped-answer checks, nine byte comparisons with 64 refusals, the two existing Python suites, Go ID tests, ledger controls and all three earlier history checks passed again. The public result contains no original usernames, records, observations or device details.

## Limits

All material comes from one local process. A matching outside digest can itself be stale or supplied by the same person. Directory checks reject aliases and nesting but cannot establish independent sources or secure a compromised operating system. Replacing every input including the separate observation can still pass. The fixed example uses local chain ID 11155111 and no live Sepolia data. Neither mode authenticates a recent checkpoint, establishes custody before an outage, proves a witness saw the source offline, proves successful durable saving, or authorizes a release.

The open test still needs two separately held complete histories, a genuinely independent reference and witness, an agreed private route and an observed recovery with the builder and fallbacks offline. Any public result should distinguish recovered material, missing material and disagreement without identifying participants.
