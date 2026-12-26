# Collect a funded name history before the builder goes offline

[Before losing access to the source, keep your own backup digest](custody-witness.md#one-surviving-reader). For an observed round, use the [witness procedure](custody-witness.md#two-holders-and-a-separate-witness) in place of generating a challenge by hand. These checks cannot authenticate a person or prove a time.

[Working arrangements and volunteers](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7898892904) · [Outside reference](custody-reference.md) · [Private inventory](custody-inventory.md) · [Witness checklist](custody-checklist.md)

**The outside run is open.** [WD-27 accepted A for readiness](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7900929574) subject to an independent source. [ahdmesh accepted B for 22 December at 16:00 UTC](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7901815497). [A reopened the practice data after a Linux guest restart](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7906395513). [B reported a cold restart on ARM64 Linux](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7912706095). Both readiness replies cover the 12-block practice only. The 15 minute check covers readiness only. Written updates in advance are fine. The fallback is 23 December at 01:00 UTC. The [separate source and independent witness](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) remain open. No cutoff is scheduled. The two original funded histories remain **NOT RUN** for independent custody.

A separate [archive operator can export six response files](custody-source.md) for disconnected intake. Each holder can also collect ordinary block, receipt and storage proof replies before a new outage. The receiver needs neither the builder's table dump nor an account summary. It reads all names first. No provider receives a request that identifies the user's **selection**. This is bounded to two local histories of known shape, a 12-block public control and a 170-block funded local exercise. No signing, real funds, real account keys or public transaction endpoints.

## Assign people and inputs

* **A and B** control separate persistent storage and choose how to access the same trial history. Each needs independent evidence of the four programs in the [prescribed order](custody-reference.md#before-a-real-cutoff-in-a-fresh-local-experiment). Authentication of each program and the trial genesis remains a human review step. A second port or a copy from the builder cannot establish independent custody.
* **Reference observer** obtains their own connected headers and terminal account paths and provides the same fingerprint to each holder over a channel each has independently authenticated. A proposed root inside an archive does not count. Neither holder should learn the reference from the builder.
* **Outage witness** independently sees both holders' prior readiness, observes shutdown including fallbacks, then issues a new random challenge. The observer may cover this role if independent of both holders and the builder. Record shared infrastructure and uncertainty. The builder does not run either restore.
* **Source operator** must be able to keep a frozen local archive available to each holder during collection. For a new funded trial, arrange this outside the builder's control **before** generating the history. Preserve both early and terminal states. The public example and any rerun of private captures here cannot fill that role.

## Start in private

Use Bash and Node 24.20 on a trusted Linux host. Start in `release/sepolia/replay/block-range/logbook` at the agreed commit. Save the revision, runtime, procedure and required inputs locally before the outage. Use private, absolute, canonical locations on persistent storage with no other writers. Each holder creates their own empty `STORE` and separate `NOTES` directories (mode 0700), outside this checkout. Do not use shell tracing, a shared process account, command history or public paste services. The inputs on the command line are visible to local process observers. Keep the reference, card hash and agreed values independently of the evidence folder.

Use this setup in each private shell. Keep all variables from this setup except the helper functions in your own separate operator notes as they become available. Do not run shell code received from anyone else.

```bash
set -euo pipefail
umask 077
set -C
new_value() { node -p "require('node:crypto').randomBytes(32).toString('hex')"; }
field() { node -p "JSON.parse(require('node:fs').readFileSync(0,'utf8')).$1"; }
```

### Option 1. Practice with no private data or Go install

An observer chooses a round and reads the public headers and terminal proofs. Send the two values to each holder privately. This uses the **same published fixture** on every computer. It tests the work sequence only.

```bash
ROUND=$(new_value)
FP=$(node custody-sample.mjs observer "$ROUND" | field fingerprint)
```

### Option 2. Fresh local funded history

The observer generates `ROUND` with `new_value`, then runs [the trial observer](custody-reference.md#before-a-real-cutoff-in-a-fresh-local-experiment) with their own `ROLES_JSON` and header source. Transfer the resulting `fingerprint` as `FP` and the original `ROUND` separately from the archive. The observer needs no receipts or name. Do not start until all parties confirm the source and custody conditions above.

Each holder supplies their own `ROLES_JSON` and an explicit `PORT` (1024 through 65535) on 127.0.0.1. It must serve a local test history with chain ID 11155111, the expected Cancun headers at 1 through 170, `eth_getBlockByNumber` with `false`, `eth_getBlockReceipts` by number, `eth_getProof` by number for the four terminal programs and [canonical block hash](https://eips.ethereum.org/EIPS/eip-1898) [storage queries](https://eips.ethereum.org/EIPS/eip-1186) at 97 and 170. `eth_chainId` is also checked. If this service cannot provide the data, report the missing capability and stop. Do not give the holder access to an unlocked node or an administration interface.

## Collect before the cutoff

If the operator supplies ordinary response files, follow the [disconnected procedure](custody-disk.md) in place of the port-based start and resume steps. Rejoin at the agreement after a complete import. Keep your own copy and a separate pin before the outage.

Set `KIND=example-paths` for practice or `KIND=trial-paths` for ordinary funded proofs. Choose `SIDE=a` or `SIDE=b` and set `STORE`, `NOTES`, `ROUND` and `FP` as above. A uses record streams and B a retained directory in these instructions. Do not switch formats after collection starts.

```bash
: "${STORE:?private storage parent}" "${NOTES:?separate private notes folder}"
case "$SIDE" in a) MODE=records ;; b) MODE=held ;; *) exit 2 ;; esac
ROOT="$STORE/history"
CARD="$NOTES/record.json"
action() {
  local verb=$1
  shift
  node custody-holder.mjs "$verb" "$SIDE" "$KIND" "$MODE" "$ROUND" "$FP" "$ROOT" "$@"
}
```

Run **one** of the following. In practice the sample starts and closes its own loopback fixture.

```bash
# Option 1 only
node custody-sample.mjs holder "$ROUND" "$MODE" "$FP" "$ROOT" > "$NOTES/intake.json"
```


```bash
# Option 2 only
node custody-intake.mjs start "$KIND" "$MODE" "$ROUND" "$FP" "$ROLES_JSON" "$ROOT" "$PORT" > "$NOTES/intake.json"
```

If the real source is interrupted, keep the partial copy. After independently reconfirming the source, repeat the same command with `resume` and a fresh output file. Retained replies and verified proof batches can be reused. Stream collection re-reads the three streams. A changed existing record, different profile or changed reference stops the run. A completed directory refuses resume. Never overwrite, copy a completion marker or promote a partial result. If interrupted before the first enrollment marker, start a fresh directory. Record all refusals.

The old 170-block captures have nonstandard zero entries in their local state tries. Their separate diagnostic profile is `trial-legacy-zero`. It requires agreement **in advance**, produces different offers and can never count as ordinary EIP-1186 evidence. There is no automatic fallback.

## Make the pre-outage agreement

Read the local intake report. Both sites must have the chosen scope, checked heights and all counts. After collection, disconnect both readers from their providers. The remaining commands have no port argument.

```bash
action offer > "$NOTES/offer.json"
MY_OFFER=$(field offer < "$NOTES/offer.json")
```

Exchange just the offers over the agreed private channel. Put A's value in `A`, B's in `B` on both sides. Each independently computes this value.

```bash
SEAL=$(action confirm "$A" "$B" | field seal)
```

Confirm the same seal on both sides and with the witness before recording. Each holder runs

```bash
action record "$CARD" "$A" "$B" "$SEAL" > "$NOTES/record-result.json"
PIN=$(field privateCardSHA256 < "$NOTES/record-result.json")
```

Retain the entire evidence folder, the inventory card, the card digest and the agreement separately as described in [the inventory instructions](custody-inventory.md). Check the actual location, sizes and backups. A warning about temporary storage blocks the real exercise. A lack of warning cannot guarantee persistence.

Restart each recovery host. Reload the values from your own trusted notes without opening a network source. Recreate the shell helpers above and run

```bash
evidence=("$CARD" "$PIN" "$A" "$B" "$SEAL")
action reopen "${evidence[@]}" > "$NOTES/reopened.json"
```

Both holders must confirm a matching earlier card and agreement to the witness. Keep every failure and any repair in the timeline. A script cannot determine whether an actual restart or handoff occurred.

## Witness the outage and recover

Only after the witness confirms both readiness reports and observes the builder and fallbacks offline, the **witness** generates `Q=$(new_value)` and sends the same fresh challenge to each holder. Keep a record of the last possible readiness time, earliest and latest possible outage time, earliest challenge time and response times in UTC, including clock error. Overlapping intervals mean the required order is unestablished.

Each holder runs

```bash
MY_REPLY=$(action answer "${evidence[@]}" "$Q" | field response)
```

Exchange only replies. Each supplies the other party's value as `PEER_REPLY`. Keep results offline and private.

```bash
action check "${evidence[@]}" "$Q" "$PEER_REPLY" > "$NOTES/comparison.json"
action restore "${evidence[@]}" "$Q" "$PEER_REPLY" > "$NOTES/transfer.json"
```

For a specific name on the recovery machine, type it locally and end input with Ctrl-D. No name is an argument to an archive, witness or command.

```bash
action read-name "${evidence[@]}" "$Q" "$PEER_REPLY" > "$NOTES/selected.json"
```

The holder may also pipe a single local line into this command. Only ASCII lowercase letters and digits, length 1 to 64, are accepted by this bounded reader. Inspect the owner and epoch change, original writer, public posts, activity, spendable credit, stake and direct, accrued and pending earnings. A challenge response verifies agreement with reconstructed records. It does not establish time, identity, retention or exclusive custody.

## What to return

Report on [#73](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73) with the revision, exercise and evidence policy, role, independent origins and shared dependencies in general terms, relative timing with uncertainty, restart and outage observations, counts, account and writer continuity, balance comparison, rejections and the first disagreement. Mark each step PASS, FAILED, INCOMPLETE or NOT RUN. Keep names, balances, posts, identifiers, private pins, cards, endpoint details, command lines and raw records out of GitHub.

## Reproduce the local evidence

[The targeted tests](custody-paths.test.mjs) use only the public example. The optional second command uses the repository's pinned Go Ethereum and Bubblewrap to rebuild the storage replies. Use Linux with unprivileged namespaces, `ip`, Bubblewrap, Node 24.20 and Go 1.27.5 with the pinned modules already available. Build only from the reviewed tree. No network is required except in the isolated loopback namespace.

```bash
node --test custody-paths.test.mjs
work=$(mktemp -d)
( cd ../../geth && GOPROXY=off GOWORK=off go build -mod=readonly -o "$work/ordinary" ../block-range/state/testdata/ordinary.go )
isolated() {
  unshare --user --map-root-user --net -- bash -c \
    'set -eu; ip link set lo up; exec node custody-exercise.mjs "$@"' "" "$@"
}
isolated example "$work/ordinary" | cmp - custody-exercise.example.json
# Only for holders with the complete private source histories and tables
# isolated local "$work/ordinary" "$RECORDS_PARENT" "$FRAMES_PARENT" | cmp - custody-exercise.local.json
```

The Go fixture runs on the archive side. It needs state tables to **generate** responses. Neither reader sees those tables, the original directories or the other reader's files. Use two distinct local source histories named `first` and `second` under the records parent, and the corresponding `first-97.json`, `first-170.json`, `second-97.json` and `second-170.json` under the private frame parent for the optional local command. No such private material is distributed here.

| Measurement per history | [Public invented example](custody-exercise.example.json) | [Each original local trial](custody-exercise.local.json) |
| --- | ---: | ---: |
| Blocks / replayed account views | 12 / 8 | 170 / 166 |
| Receipts / failed receipts | 17 / 1 | 29 / 2 |
| Names / public posts | 2 / 2 | 2 / 3 |
| Changes to the transferred account | 6 | 12 |
| Storage slots checked at first and second point | 36 + 36 | 40 + 33 |
| Retained-zero entries at those points | 0 + 0 | 2 + 8 |
| Evidence files in record and held formats | 8 and 33 | 8 and 209 |

The Node-only walkthrough produced **127,287 bytes** in A's eight evidence files and **127,352 bytes** in B's 33. Different producers can serialize differently. These figures exclude inventories, checkouts, runtimes, notes and backups.

In each isolated exercise we interrupted one collection at a storage request and another at a transfer receipt, resumed both, terminated the sources and re-opened separate read-only copies. Changed reference, withheld evidence, swapped card hashes, reflected answer and wrong challenge were refused. [The proof tests](custody-paths.test.mjs) also move the tip before the last check and confirm that even a directory with both proof sets cannot be promoted after an interrupted final check.

**Limits.** A holder's full slot requests can reveal which public accounts are in the book and invite guesses of short names. Use a private local source. Only the final choice stays local. The proof reader checks selected slots for all names, aggregate backing, supply, observed token holders, staking and publications at **two heights**. It replays the intervening receipts. It does not verify every storage key, transaction origin, wallet nonce, program semantics or arbitrary chains. No signing power, private messages, balances on another network or ownership of real assets are recovered. Separate human custody and an observed outage remain open.
