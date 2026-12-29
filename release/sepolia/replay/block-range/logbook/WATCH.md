# A reference observer can outlast the first service

A spare copy of the holder's own reference has the same origin. This path is for someone who can **independently recognize the intended local chain and terminal block**. Keep your own hash-only blocks and four account proofs, then compare them with a separately obtained reference after disconnecting. If the first service vanishes, a second can supply only the later portion. It never has to know which name either holder will recover.

This is an optional input to the [two-holder exercise](range-pair.md). It can feed the [extension recorder](EXTEND.md). It is independent of the public Sepolia light-client work. The local chain uses the Sepolia network number. That is *not* authentication or public finality.

## Before custody

1. Agree a commit, the procedure and a new private round. Use only a disposable four-program local trial that you had a reason to recognize before receiving its archive. Obtain the parent of block 1, ordered addresses and runtime hashes, height **N**, and **TIP** (the block hash at N) through a previously trusted channel outside the archive. Keep the dated source evidence. A URL, an endpoint count or the network number is insufficient. Record how you authenticated the reference and any shared infrastructure or accounts. If all routes lead to the builder or archive, label the test practice.
2. Use the private file conventions in [the five-file procedure](range.md#agree-the-inputs-before-the-outage). N is decimal 5 through 4096. PARENT, TIP, ROUND, REF and SEAL each designate separate files of 64 lowercase hex digits without a prefix, optionally followed by a newline. ROLES is the same four-pair manifest as the other readers. Use a new round and new observation directory at each height. Keep private inputs out of that directory. A person with authority over the whole disk can replace both a file and a copy of its digest.
3. Work on a private offline-capable Linux station. Inspect your own reader before collecting. Bind a read-only source you control to an unprivileged loopback port. No proxy, remote URL, provider key, executable from a backup or wallet. The two holders collect their ordinary history on their own equipment. The witness should not need either copy.

## First observation

From the logbook directory on Node 24, set these variables to reviewed values or canonical absolute paths. The observer reads the network number, the selected terminal header twice, intervening parents and the four agreed program proofs with empty storage key lists. At no point does it ask for a receipt, a profile name, an account storage slot, a message or a picture.

~~~bash
set -euo pipefail
umask 077
node watch.mjs collect "$PARENT" "$ROLES" "$PORT" "$N" "$TIP" "$ROUND" "$OBS"
~~~

The three new files are `headers.ndjson`, `programs.ndjson` and `watch.pin`. Keep an independently controlled copy of that last value as SEAL. Check the writer's identity and delivery time by a channel already known to you. An interrupted collection cannot be resumed in that directory. A fresh one can use an earlier complete observation.

**Outside check.** A separate reader who holds a complete, independently sourced view runs [the Geth observer](../../geth/outside/README.md) with their own headers and account proofs. Use the same agreed chain, height and round. Send only the reference digest privately through an authenticated channel. A same-machine comparison can test interoperability, with no independent custody claim.

~~~bash
unshare -rn "$tools/outside" reference range "$ROUND" "$ROLES" "$OTHER_HEADERS" "$OTHER_PROOFS" "$REF" "$PARENT" "$N"
~~~

**Witness.** Authenticate the identity and source of REF, check the off-device SEAL, disconnect the source and re-open all inputs. You can also run the second reader locally on the *observer's* copy.

~~~bash
point=("$N" "$TIP" "$ROUND" "$OBS" "$REF" "$SEAL")
unshare -rn node watch.mjs check "$PARENT" "$ROLES" "${point[@]}"
unshare -rn "$tools/outside" match range "$ROUND" "$ROLES" "$OBS/headers.ndjson" "$OBS/programs.ndjson" "$REF" "$PARENT" "$N"
~~~

The outside reader need not disclose its own raw observations. Both holders obtain ROUND and REF independently before their arrivals. Keep the original evidence and reports separate from the files being checked. The Node command cannot tell which tool produced REF or authenticate its sender.

## Replacement with no older data

Keep the first point array, get **NEW_TIP** independently at a later height, choose a fresh round and use a second listener. Do not reuse the old round. The second service only needs headers after N and the four program proofs at the new height. Before calling the service the old observation must still pass its own full check.

~~~bash
node watch.mjs collect "$PARENT" "$ROLES" "$PORT_B" "$NEW_N" "$NEW_TIP" "$NEW_ROUND" "$NEW_OBS" "${point[@]}"
~~~

Again preserve the new observation seal separately before the outage. Obtain NEW_REF independently as above. Stop both sources, reopen both points, and use the corresponding references in the holders' procedure.

~~~bash
new=("$NEW_N" "$NEW_TIP" "$NEW_ROUND" "$NEW_OBS" "$NEW_REF" "$NEW_SEAL")
unshare -rn node watch.mjs check "$PARENT" "$ROLES" "${new[@]}" "${point[@]}"
unshare -rn "$tools/outside" match range "$NEW_ROUND" "$ROLES" "$NEW_OBS/headers.ndjson" "$NEW_OBS/programs.ndjson" "$NEW_REF" "$PARENT" "$NEW_N"
~~~

When a prior observation exists, always supply it. Keep the highest accepted height outside the workspace. A freshly started observer with no earlier record cannot detect its omission. A matching path at two points is a continuity check, not proof of canonicality, expiry, execution correctness, clocks, custody or a shutdown. For the witness round use a separately observed cutoff and record both sides' ordering and clock uncertainty. Do not combine the old arrival or challenge with the new one. Stop on a conflicting tip, wrong proof, shared authority, missing time evidence or unknown availability. Preserve the first disagreement privately. Publish only aggregate counts, versions, dependencies and the first failed step.

## What is reproducible here

~~~bash
node --test watch-core.test.mjs
unshare -rn bash -ec 'ip link set lo up && exec node --test watch-intake.test.mjs'
~~~

On 26 December the four core groups and the two-stage command path ran under V8 with in-memory filesystem and transport adapters. The command test reused the real request parser, validation and reported counts, with example reference values. The earlier service handled 18 requests for 11 blocks. After it was removed the substitute answered eight requests, two for the same new header, two chain checks and four program proofs. No receipt or storage reads. A complete alternate header path accepted on its own was rejected against the prior point. Other refusals included 25 individual file damage checks, mixed seals, a changed tip, missing proofs and reversed heights.

The new Linux socket and filesystem runs, Geth on these new observations, external operator custody, independent authentication and a witnessed outage remain **NOT RUN**. No holder has been asked to repurpose a retained practice copy.
