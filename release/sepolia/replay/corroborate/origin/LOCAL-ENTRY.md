# Start with two local Ethereum installations

[Setup and exact test counts](../REVIEW.md) · Install dependencies in `integration/local-console` before opening the checkpoint tests. A missing Go reader leaves the comparison incomplete.

A and B can each bring a synchronized Sepolia execution client and consensus client. On this path the first reference can be checked without consulting the builder, a hosted execution endpoint or the proposed replacement archive. Someone outside this software still has to authenticate both operators and establish the origin of their starting views. A file or GitHub comment cannot do that.

[Local commands](local-entry.mjs) · [What must agree](entry-proof.mjs) · [Example and negative tests](entry-proof.test.mjs) · [Check the older history too](HELD-CONTINUITY.md)

**Status on 26 December 2026 UTC.** Development branch. A newly acquired two-operator observation is **NOT RUN**. No verified present-day root, agreement to release, funded public account or public CAW deployment. All flags for custody, operator identity and initial trust stay false.

## Which fault does this address?

The earlier [two-observer path](OBSERVERS.md) could compare separately held consensus observations but still used outside execution and beacon services for the short proof. This optional path checks a local execution-state proof from **each** station. The same authenticated code hash, EIP-4788 timestamp and root must agree with the corresponding local beacon header. One missing path is a stop. There is no public RPC fallback.

1. Choose two people with independently synchronized clients, independently obtained starting information, a reliable clock and no dependence on the proposed history source. Establish who operates the hosts, where each client bootstrapped, whether initial sync used a checkpoint, how it was authenticated, when it was received, and who controls each fallback and backup. Retain the supporting evidence privately. Establish a separate private means to authenticate each fingerprint. If this cannot be done, stop the trial.
2. Map common dependencies **before** sampling. Each distinct controlling party or shared service gets one opaque identifier agreed by the observers. Give the same dependency the same tag everywhere. Exclude the builder, the candidate archive and their control paths. The verifier refuses an overlap. It cannot detect omissions, collusion, aliases or identifiers made up to pass the check. Common software alone does not imply common control.
3. Each operator obtains a fresh local Sepolia finalized header, EIP-4788 account and storage proof, beacon genesis, client status and beacon headers. The finalized execution block is read twice. The client must report synced, online and non-optimistic. The initial beacon root is the occupied boundary 64 slots before local finality. The client heads, lookback roots, finality targets, block hashes, heights and state roots must agree. Use a new round if a head moves.
4. Privately exchange the two bounded observation files and their **separately authenticated** hashes. Check and reserve both while disconnected. Retain that exact reservation outside the proposed archive before asking for any light-client data. A resampled record cannot replace a reserved one.
5. A local beacon node supplies a bootstrap, signed finality update and any required committee transition. The selected slot and exact execution state have to match the reservation. A newer finalized block cannot silently take the place of the selected target. Verify the same signed data offline with JavaScript and Geth. Only then consider the [independent historical path](HELD-CONTINUITY.md), which rechecks this evidence before opening the supplied history. A conflict stops both routes.

The source of initial trust is a [weak subjectivity decision](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/). The checks use [the consensus light-client model](https://ethereum.github.io/consensus-specs/specs/altair/light-client/sync-protocol/) and [EIP-4788](https://eips.ethereum.org/EIPS/eip-4788). The 1-hour starting root limit, 30-minute finality limit and maximum 60-second clock uncertainty are local trial constraints. Expiry is exclusive, with the uncertainty subtracted. Overlapping uncertainty intervals, repeated timestamps at both clients, missing committee material, disagreement between implementations, rollback to a shorter history or a stale comparison cannot authorize recovery. A verified historical answer cannot refresh itself.

## Reproduce the bounded example

Use Linux with the [locked dependencies](HOLDER.md) already cached, Node 24 and the Go toolchain used in this checkout. From release/sepolia/replay/corroborate run the following.

~~~bash
set -euo pipefail
umask 077
export GOWORK=off GOPROXY=off GOTOOLCHAIN=local CGO_ENABLED=0
unshare -rn node --test --test-concurrency=1 origin/entry-proof.test.mjs origin/peer-continuity.test.mjs
~~~

The [positive case](rotation-five/earlier/) uses the unmodified update collected 110 seconds past the signing slot. The [clock regression](ROTATION-FIVE.md#when-can-an-observer-use-a-signed-update) keeps the 14-second sample as a required refusal under a 15-second bound. It uses the [saved execution response](reopened/short/origin.json), [beacon header](reopened/short/header.json) and [signed material](reopened/short/follow.json). The retained proof occurs twice. The operator labels, local statuses, custody descriptions and sampling times are invented. The example policy is rejected in the current mode.

The initial in-memory JavaScript tests checked the two execution proof paths, local header roots, receipt order and expiry using adapted byte and assertion interfaces. The starting slot was 11,875,680. Both copies pointed to finalized slot 11,875,744, execution block 12,412,842. The earlier calculation set an expiry of **00:18:33 UTC on 26 December**. The original sample fails the lower time bound before expiry is considered. Four entry test groups included 48 expected refusals. Four history and parser groups included 45. This excludes the new command's live transport, complete Geth replay and real operator boots. The [earlier dual-reader result](reopened/held-compare.json) is superseded by the new timing rule. Independent verification of this new path is requested.

## Operator input

Keep records private. No operator names, URLs, passwords, account names, API keys or private keys belong in the files. The policy is a small JSON object. The following describes its fields rather than supplying reusable test values.

| Field | Required value |
| --- | --- |
| schema, network, purpose | `caw/sepolia/entry-policy/1`, 11155111, `local` |
| at | UTC Unix seconds when the policy was fixed, before both samples |
| excluded | One through 32 distinct control identifiers for the builder, archive and any other excluded sources |
| a, b | One object each with exactly method, received, record and controls |
| method | `genesis` or `held-checkpoint`, matching the real initialization |
| received | UTC Unix seconds when that operator obtained their initialization record, no later than policy time |
| record | SHA-256 of the privately retained provenance evidence for that operator |
| controls | One through 32 distinct agreed identifiers for the operators and dependencies above |

Use 64 lowercase hexadecimal digits for every digest and opaque identifier. Use jointly agreed random identifiers for control boundaries. Hashing private hostnames is a poor way to hide them. The two record hashes and all control tags must be disjoint. Store the **policy file hash** independently of those records. The program also commits to the parsed policy. Keep the same files and all earlier outside pins at every stage.

## A fresh operator run

Use the existing setup above. Commands alternate between machines. Set **E** to the conservative maximum clock error in whole seconds, from 1 to 60. Ports are explicit loopback ports, without a public listener. Supply separate ports for the two clients. The read methods are eth_chainId, eth_syncing, eth_getBlockByNumber, eth_getProof and local beacon reads. Never expose a port, enter a wallet, enable signing or send an account query.

~~~bash
# Each operator separately, with SIDE=a or SIDE=b, after fixing the policy.
cd origin
node local-entry.mjs observe "$E" "$POLICY" "$POLICY_PIN" "$SIDE" "$EL" "$CL" "$MY_FILE"

# Each observer has received and authenticated both exact files.
files=("$POLICY" "$POLICY_PIN" "$A" "$A_PIN" "$B" "$B_PIN")
unshare -rn node local-entry.mjs reserve "$E" "${files[@]}" "$HOLD"
# Both confirm this single reservation, then keep HOLD_PIN outside the archive.
files+=("$HOLD" "$HOLD_PIN")
# After the uncertainty margin, on an observer's local beacon node.
node local-entry.mjs collect "$E" "${files[@]}" "$CL" "$SIGNED"
# Obtain SIGNED_PIN separately, then disconnect.
files+=("$SIGNED" "$SIGNED_PIN")
unshare -rn node local-entry.mjs current "$E" "${files[@]}"
~~~

Choose one observer to write the reservation and the other to verify it. Wait more than twice E after the policy, after the last sample and after the reservation respectively. Samples must fit the existing 120-second comparison limit. If there is insufficient time or the selected head changes, keep the stop record and begin again. The private output paths must be new. **historical** instead of **current** verifies old data without a freshness claim.

To require the older holder's record too, use the [peer procedure](HELD-CONTINUITY.md#separate-operator-procedure) and replace its outside arguments only. Supply the agreed final slot and root independently. Its second signed update must be later than the local proof and refer to exactly the same block. A two-client entry alone is insufficient.

~~~bash
unshare -rn node peer-continuity.mjs current local-pair "$E" \
  "${files[@]}" earlier "${earlier[@]}" later "${later[@]}" until "$FINAL_SLOT" "$FINAL_ROOT"
~~~

Report the software revision, UTC timing and uncertainty, sources of trust, shared dependencies, which clients and readers ran, slot and finality ages, rotation count, exact stopping point and any divergent results. If a client cannot serve the required data, mark that as incomplete. Share no private files. The remaining judgment about actual independence belongs to outside operators and public review.
