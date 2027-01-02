# What survived the Sepolia committee change?

**27 December 2026 UTC · Historical evidence only.** The first finalized checkpoint of period 1451 retained the point published before the boundary. Two fresh downloads also carried the committees from period 1445 to that same end. Both routes agreed on the beacon root, execution hash, height and state root. The [combined offline check](crossing.mjs) required the two paths and the earlier commitment to agree. [Recorded result](crossing/at-observation.json) · [Replay](crossing/replay.mjs) · [Tests](crossing.test.mjs).

**Open requirement.** One maintainer controlled every new capture and the local clock. The public services overlap. [WD-27’s two December observations](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7900929267) are older comparison inputs. They arrived too late to authenticate a fresh starting point. A separate operator still has to establish one using an already trusted, synchronized client, retain the observation and explain its origin. Anyone with their own observation from the interval can [report a disagreement in #115](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115). Do not recreate or backdate a reading.

This exercise used public Sepolia data only. No protocol deployment, public payments, signing, key access, account lookup or state change. The [first recovery requirement](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) remains open. An Ethereum checkpoint cannot tell us whether another person held a funded username archive.

## What was observed

All times below are UTC on 27 December. The maximum clock uncertainty was fixed at 15 seconds before the comparison. This is the allowance used by the check. The software cannot independently certify the clock. A GitHub timestamp confirms when GitHub recorded the comment. It cannot authenticate an Ethereum root or establish the time a signer acted.

| Time | Observation | What it constrains |
| --- | --- | --- |
| 05:22:25 | The [previous sample](OUTSIDE-RETURN.md) retained finalized slot 11884544 and execution block 12421117. | A historical reference. Its own current window ended at 05:38:33. |
| 11:52:50 | The first fresh capture completed at 11886496 and 12422933. Its age was 818 seconds. The first attempt near the window left no observation. | The signed state retained the earlier execution hash and the timestamped beacon root. |
| 11:53:42 | The period proof finished. The occupied first slot of period 1450 was 11878400. | Both history proofs under 11886496 bind that older point. The outgoing roster also matched the previous and fresh bootstraps. |
| 11:53:45 | [First SHA-256 commitment](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8119670816) posted. | 264 seconds before the next finalized slot after the clock allowance. The later attested and reported signing slots were respectively 1,032 and 1,044 seconds ahead after that allowance. |
| 11:58:24 | Slot 11886592, first slot of period 1451. | The later finality proof had to cover this occupied boundary. |
| 12:09:02 | A fresh start from the first input stopped five seconds after its 12:08:57 cutoff. | The previously collected proof can be used only under the separate return policy. |
| 12:12:04 | A separate read from ethPandaOps recorded the expected finalized slot and root at age 820 seconds. | This public control still needs independent authentication. It preceded the history reads by 43 seconds, longer than the two 15-second allowances. |
| 12:12:47–12:12:51 | The proof-backed return and both new downloads began at 12:12:47. They completed at ages 867, 864 and 866 seconds respectively. | 485 committee participants in the new signed update. Both full-period downloads and the separate finality update reached the selected end. |
| 12:13:04, 12:13:56 | The return check and the two-download comparison finished. | The old roster authenticated the new one with 487 participants. |
| 12:14:40 | A separate offline process compared the paths. | It finished 809 seconds before the exclusive cutoff. |
| 12:15:24 | [Published download and return checksums](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8120070822). | The file checksums were recorded before expiry. |
| 12:22:52 | The check was tightened to require the announcement and the whole period proof before the actual committee boundary, even if a later slot is finalized. A new process read the original files again. | The same values passed with 317 seconds left. |
| 12:28:14 | The first direct retry after the 12:28:09 cutoff rejected the original files in current mode. | The combined, two-download and short return checks each stopped with exit 2. An offline historical comparison still agreed. |

The return compares ethPandaOps, ChainSafe and PublicNode observations with the Lodestar light-client update and Tenderly execution proofs. The longer check used PublicNode for both layers on one path and Lodestar with Tenderly on the other. These are overlapping public services under one observer. A service name, HTTPS pin, clock reading or checksum alone cannot prove independence. Neither path proves every transaction or every intervening block.

### Exact end

| Field | Observed value |
| --- | --- |
| Finalized slot | 11886592 |
| Root | `0x3df26074b531ee86c51669061b09acb2615fa4dee082bf504eccf4630f30eee6` |
| Execution block | 12423025 |
| Execution hash | `0x44b1379bbcb05dab0386044362592fd38c00bd4e429690de1c887ce23778142a` |
| State root | `0xab74635f613393f3cead76681bf9078119e70b9af2f9c7fd8be2dcad9a340963` |
| Next committee root committed by this state | `0x4b6a0b5fa1f2e014423fb17114a1e8c71bc323b22945e70314dc8c392b529eac` |

The committee for period 1452 is committed. No period 1452 signature was tested. These checks depend on the supported [Gloas light client](https://ethereum.github.io/consensus-specs/specs/gloas/light-client/sync-protocol/) and the [two earlier roster proofs](PUBLIC-COMMITTEE.md). A separate [weak subjectivity](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/) decision remains necessary.

### Rotations confirmed on both downloads

| From | To | Finalized slot | Signature slot | Participants |
| --- | --- | --- | --- | --- |
| 1445 | 1446 | 11837440 | 11837505 | 485 |
| 1446 | 1447 | 11845632 | 11845697 | 478 |
| 1447 | 1448 | 11854400 | 11854466 | 478 |
| 1448 | 1449 | 11862016 | 11862085 | 480 |
| 1449 | 1450 | 11870208 | 11870273 | 481 |
| 1450 | 1451 | 11878400 | 11878467 | 487 |

The earlier WD-27 slots were 11840320 and 11840384. The first available transition predates those stops. Both retained states independently commit to its roster values. The [existing comparison](PUBLIC-COMMITTEE.md) checks those commitments and all subsequent changes. The combined check then requires the outgoing **and** incoming rosters on both paths to match the shorter signed history. The boundary update under the old roster and a reopened proof under the new one must meet at the same signed state. This does not revive an expired starting point.

## Reproduce without a network

Use an inspected checkout, Node 24.20.0 or the tested 24.22.3 and the pinned [review dependencies](../REVIEW.md). Prepare them before disconnecting. From the repository root use a private directory and a clean, offline environment.

~~~sh
node --permission --allow-fs-read=. --no-warnings release/sepolia/replay/corroborate/origin/crossing/replay.mjs
node --permission --allow-fs-read=. --no-warnings --test --test-isolation=none --test-reporter=spec release/sepolia/replay/corroborate/origin/outside-return.test.mjs release/sepolia/replay/corroborate/origin/public-committee.test.mjs release/sepolia/replay/corroborate/origin/crossing.test.mjs
~~~

On 27 December, all 46 offline checks passed on Windows with Node 24.22.3. The 17 new checks cover the combined return, including a changed starting receipt, a late declaration, unrelated proof paths, incomplete history and inconsistent end roots. The three live commands were run again after expiry without changing the inputs or the clock. Each refused the stale record. The historical check reproduced every comparable field.

The replay should print `HISTORICAL_ONLY`, with null current times and no release authority. It compares every other field with the recorded result. The [replay file](crossing/replay.mjs) reconstructs the two saved JSON packets from repeated public values already in this checkout, the [new tip and update](crossing/turn-committee.json) and each service's field order and times. Both SHA-256 values must exactly match the checksums published before expiry, including the final newline. If either check fails, stop. Reconstructing archived bytes offline is a reproducibility aid. Never use it as evidence of two new downloads.

| Record | SHA-256 |
| --- | --- |
| [turn-committee.json](crossing/turn-committee.json) | `a33ea712d6f3c757319bdbcb63f2022aa2b49126051d894fd2db49869eba1c97` |
| [turn-first-start.json](crossing/turn-first-start.json) | `feac553db14322c08e7662eceb441f250b0b8901a923776f351f0106f1a11343` |
| [turn-first-step.json](crossing/turn-first-step.json) | `afa82fa972729497dbb4a5af7036fbd35de2b9af14ab9a151da391f8d45aae5c` |
| [turn-first.json](crossing/turn-first.json) | `2e02dc51d410d23c1de0f86f853153968c564ccce1c0d086df963fe8d6db1a18` |
| [turn-later.json](crossing/turn-later.json) | `8964fb5147988ba356de738a54db706367336d16fada3303a29d2388ba111b98` |
| PublicNode · 610537 bytes | `1b818bf13a47412ff5e7d7a664b120b6b4276c03f342073fc12c0e62623156aa` |
| Lodestar with Tenderly · 610535 bytes | `70e9fe459c8f03a67d86b4b522e87f5340ccc406ffafa7e8790344bce62cff41` |

## Independent return at another period change

1. Decide which earlier roots you already recognize and how you know them. Use your own synchronized consensus and execution clients, time source and custody. Agree on a conservative clock allowance before any reads. Keep the older pair, hash, time, prior bootstrap and signed sample separately from the archives. Do not use this report as your source of trust.
2. Follow the [observation instructions](OUTSIDE-RETURN.md) in the outgoing period. Keep the earlier sample under its actual clock policy. Stage the occupied period proof and record the first file checksum through a separately verifiable channel before the next period begins. Allow enough time for both uncertainty intervals. Preserve a gap or refused observation without filling it from a later source.
3. Choose full-period mode in advance. Observe the new finalized point independently outside the two downloads. Record the client, origin, time, clock uncertainty, synchronization status and common dependencies. Keep the exact occupied slot and root. Reject ambiguous, optimistic, skipped or conflicting observations. Never move to another slot or shrink the margin to pass a failed attempt.
4. After the observation and both clock allowances, collect the [return](OUTSIDE-RETURN.md) and the [two public packets](PUBLIC-COMMITTEE.md). Record the digests of both files separately. Use a trusted copy of the checker. No network access or secrets are needed by the offline verifier. The full period comparison covers two through eight committee changes, including one change in the shorter path.
5. Supply the independent values in this exact order. The first ten arguments are the same as for the public committee reader. Heights and times are unsigned decimal values, with times in seconds. Roots and execution hashes have a 0x prefix. The three SHA-256 checksums are lowercase hex without a prefix. All paths are chosen by the operator.

~~~bash
set -euo pipefail
umask 077
origin=release/sepolia/replay/corroborate/origin
choice=("$ERROR" "$OLD_SLOT" "$OLD_ROOT" "$SECOND_SLOT" "$SECOND_ROOT" "$SECOND_EXECUTION_HASH"
        "$KNOWN_AT" "$NEW_SLOT" "$NEW_ROOT" "$SEEN_AT")
receipts=("$PRIOR_ROOT" "$PRIOR_HEIGHT" "$FIRST_SHA256" "$ANNOUNCED_AT" "$PUBLICNODE_SHA256" "$LODESTAR_SHA256")
files=("$PRIOR_BOOTSTRAP" "$PRIOR_SIGNED_SAMPLE" "$FIRST" "$FIRST_BOOTSTRAP"
       "$PERIOD_PROOF" "$RETURN" "$PUBLICNODE" "$LODESTAR")
node --permission --allow-fs-read=. --no-warnings "$origin/crossing.mjs" current \
  "${choice[@]}" "${receipts[@]}" "${files[@]}"
~~~

Allow read access only to the checkout and your own private observation directory. The command above assumes both are inside the current working directory. Do not add private observations to a public checkout. A timely result only verifies the supplied history relative to those inputs. Use `historical` after expiry. An incomplete result exits 2. Report the first failure or missing input, origin and time assumptions, any dissent and the exact revision. Keep private records and service details private.
