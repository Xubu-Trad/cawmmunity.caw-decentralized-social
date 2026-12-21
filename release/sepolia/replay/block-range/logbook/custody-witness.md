# Restore alone and compare across an observed cutoff

[Run one role with only its own files visible](custody-room.md) · Optional Linux procedure for fresh rounds.

[Open arrangements](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73) · [Separate source and witness needed](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) · [Collect ordinary replies](custody-intake.md) · [What a human must check](custody-checklist.md)

**Public deployment blocked. Independent custody of the original funded histories is NOT RUN.** No one can turn a later download into evidence of earlier possession. Arrange a new local exercise before any outage. A holder may recover privately without asking the builder, peer or witness for permission. The separate comparison below measures the result and records the proposed order of events.

All shell snippets run from this directory on private Linux machines with Node 24.20. Use reviewed code and persistent private storage with no other writers. Save the reviewed revision, runtime, reader, local notes and independent pins before disconnecting. Record the full agreed Git commit as `REV`, checking the files on disk as well. A revision string is a label, never proof of what ran. Use the [initial shell setup](custody-intake.md#start-in-private) including no overwrite, private permissions and the `field` helper. Keep shell tracing off. Exchange only the named private comparisons via authenticated channels. Do not post the files, pins, command arguments or personal data.

For a new round with A on records and B on the held directory, the [optional pre-exchange check](custody-first.md) lets the witness record two blinded results before either holder releases a reply. Agree on this before collection. It is still under review. Keep the original five witness records and any completed runs.

## One surviving reader

Each holder follows [collection](custody-intake.md#collect-before-the-cutoff). Keep the observer's independent reference and round separately. Do this next step **before** the outage. It requires no partner, no exchange of offers and no inventory supplied by the builder.

~~~bash
solo() {
  local verb=$1
  shift
  node custody-holder.mjs "$verb" solo "$KIND" "$MODE" "$ROUND" "$FP" "$ROOT" "$@"
}
BACKUP=$(solo backup-pin | field backupPin)
~~~

Store `BACKUP` in separate trusted notes along with the expected profile and format. After a restart with the source and network unavailable, restore only those variables and helpers. Never calculate a replacement pin to make damaged data pass. Redirect output to new private files. The first command rebuilds both account histories and a single publication list. The second accepts one local selection on standard input. Enter it on the offline computer and end input with Ctrl-D.

~~~bash
solo restore-alone "$BACKUP" > "$NOTES/full-private.json"
solo select-alone "$BACKUP" > "$NOTES/selected-private.json"
~~~

Each reader checks the retained header and receipt record, program paths, reference, completion marker and both sets of slot proofs before returning any account. Only then can the name be selected locally. No peer message, witness log or provider request participates. The book includes ownership and epoch changes, credit, principal, direct earnings, rewards, pending shares, transfers, post references, original writers, activity, token balances and aggregate backing. Credit already reflects pending rewards. Cumulative income must not be added a second time. Public information in these test histories is recoverable by anyone with the inputs. No key, authority to spend or confidential message is restored.

The backup pin covers the verified responses and collection context. It is format specific. It does not prove that a device survived a restart, every file in a directory is unchanged or anyone held it at a particular time. Use the separately recorded [inventory](custody-inventory.md) and the following exchange for an observed test.

## Two holders and a separate witness

If the witness can observe each test service on local loopback, [prepare the optional route test](custody-cutoff.md) before lock. It checks for a surviving fallback between arm and stopped and samples all declared routes again after the challenge.

For a private [cross-check of both reopens and all five stage commitments](custody-window.md), take the first reading before the planned restart. A process restart alone cannot pass the boot interval check.

A, B and the observer independently check the same agreed revision, four programs, archive provenance, end hash, fingerprint and scope. Obtain the reference through a channel separate from the data supplier. Disclose common providers, administrators, machines and backup paths. [Enroll and reopen both holders](custody-intake.md#make-the-pre-outage-agreement) including a real restart, before stopping anything. Stop if any required path depends on the builder, if the two people cannot operate independently, or if the reference is unavailable.

**A and B** run the following separately. Transfer only the produced arrival file privately to the witness. It binds the agreed pair to that holder's earlier inventory without sharing the card or file paths.

~~~bash
action attend "${evidence[@]}" "$REV" > "$NOTES/arrival.json"
~~~

**Witness** chooses a new empty `LOG` directory and private copies of each report in absolute paths `ARRIVAL_A` and `ARRIVAL_B`. Directories are 0700 and files 0600. Place all working data on durable private storage and use trusted paths. Choose `RUN=practice` for any demonstration. Only use `RUN=observed` for a new ordinary `trial-paths` run under actual independent observation. Neither the public example nor the old retained-zero profile qualifies. Do not change any clock to make the test pass.

At each stage supply `ERR` as a conservative upper bound on **that reading's** UTC uncertainty in whole milliseconds, including resolution and clock synchronization error. Use at least 1. If uncertain, stop. Confirm the clock independently and record how it was checked, the people and routes observed and their cutover times, in private. The witness tool uses its local time. Its order check cannot authenticate any clock or detect a fabricated report.

~~~bash
observe() {
  local stage=$1 last=$2
  shift 2
  node custody-witness.mjs "$stage" "$LOG" "$last" "$ERR" "$@"
}
LOCK=$(observe lock - "$RUN" "$REV" "$KIND" "$ROUND" "$FP" "$A" "$B" "$SEAL" \
  "$ARRIVAL_A" "$ARRIVAL_B" | field nextPin)
~~~

Keep each returned pin separately from `LOG` before advancing. The witness has to authenticate both holders and observe both prior reopens by this point. The next command opens the shutdown interval. Use the literal word `practice` as the final argument to **both** arm and stopped in a practice session. In an observed session, the exact arguments below describe the observations needed.

~~~bash
ARM=$(observe arm "$LOCK" prior-reopens-observed | field nextPin)
~~~

**Wait for successful arming.** Only then take the source and all builder dependencies offline. Independently verify service unavailability, fallback isolation and denial of access to the builder's files. Record how both holders were isolated. No external service should be interrupted for this local exercise.

~~~bash
STOP=$(observe stopped "$ARM" builder-and-fallbacks-offline | field nextPin)
~~~

Have both holders restore unassisted as described above. Only after the witness has observed shutdown, with a clock interval strictly later than the recorded upper bound, issue one challenge.

~~~bash
observe issue "$STOP" > "$NOTES/issued.json"
ISSUED=$(field nextPin < "$NOTES/issued.json")
Q=$(field challenge < "$NOTES/issued.json")
~~~

If reported uncertainty ranges touch or overlap the check fails. Leave enough time between actions. A failed or ambiguous cutoff must stay on record. Do not re-date it. A successful issue reserves the challenge. If display was interrupted, check the original file and its independently kept digest. When the original pin cannot be established, or the sequence is broken, record **INCOMPLETE** and repeat with a fresh round. A local log cannot prevent an operator privately making a fork.

**A and B** obtain the same `Q` from the witness. [Answer, exchange the replies and privately restore](custody-intake.md#witness-the-outage-and-recover) using this challenge. Each runs the following in a new process and sends just the resulting file to the witness.

~~~bash
action report "${evidence[@]}" "$REV" "$Q" "$PEER_REPLY" > "$NOTES/outcome.json"
~~~

**Witness** loads these two files as `RESULT_A` and `RESULT_B`. This compares both original inventories, both response directions, the challenge, transfer checks, counts and a round-specific comparison of the two private reconstructions. The witness never needs the book, a selected name or any balance.

~~~bash
observe review "$ISSUED" "$RESULT_A" "$RESULT_B" > "$NOTES/review.json"
FINAL=$(field finalPin < "$NOTES/review.json")
# Save FINAL separately. A new process can recheck all five records.
node custody-witness.mjs audit "$LOG" "$FINAL"
~~~

Only the final audit prints a reduced summary suitable for human review. It reports comparisons and whether independent observation was **claimed**. None of the exchanges is a signature, trusted timestamp, proof of identity, external authentication or proof of possession. A dishonest pair can invent matching reports. Compare original local results, independent observations and one withheld-evidence failure per holder. A positive comparison never enables submission or clears a release gate.

## Reproduction

Use the [local toolchain and shell setup](custody-intake.md#reproduce-the-local-evidence), including the `isolated` loopback wrapper and local Go proof fixture. With a clean checkout on Linux, compare these aggregate outputs.

~~~bash
node --test custody-witness.test.mjs custody-paths.test.mjs
rev=$(git rev-parse HEAD)
isolated --witness "$rev" example "$work/ordinary" | cmp - custody-witness.example.json
# Only an operator who already holds the original private local inputs can run this line.
# isolated --witness "$rev" local "$work/ordinary" "$RECORDS_PARENT" "$FRAMES_PARENT" | cmp - custody-witness.local.json
~~~

The [isolated process test](custody-witness-check.mjs) starts a real local service on an isolated loopback interface, checks it still answers after arming, closes the services, and requires connection refusal before requesting the fresh challenge. The two standalone readers use separate read-only formats with neither the other store nor the inventory notes mounted. The witness runs in ten fresh processes, including refusal tests and a final audit. Its mounts exclude both archives. The drill verifies only a process restart and local service shutdown. Both stores are temporary and under one operator. The revision is checked within the run and omitted from the deterministic output so a reviewer can compare a later tree. Record the actual checkout separately.

| Observed control | 12-block public example | Each of two old 170-block histories |
| --- | ---: | ---: |
| Replayed heights | 8 | 166 |
| Names / distinct publications | 2 / 2 | 2 / 3 |
| Receipts / reverted | 17 / 1 | 29 / 2 |
| Changes to transferred name | 6 | 12 |
| Verified storage heights | 11, 12 | 97, 170 |
| Ordinary proof mode | Passed | Refused |
| Required policy | example-paths | trial-legacy-zero |

The two unassisted readers agreed on their private books and their selected transfer matched the later comparison. Each recorded history had **one human operator**. Independent physical custody, external root authentication, observed loss of builder access and agreement to release remain open. The ordinary path must still be demonstrated on a new independently held funded history.
