# What a trial source needs to provide

[Volunteer record](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) · [Frozen holder steps](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/8a90899caae23809bcbf53d13bddfd853a092549/release/sepolia/replay/block-range/logbook/TRANSFER-VISIT.md) · [Optional read-only check on a copy](../../block-range/logbook/TRANSFER-DIAGNOSIS.md)

**Start here for setup only.** One person can now try the four reviewed programs, collect both sides of two transfers and switch off a disposable source without installing an Ethereum node, generating keys or signing. The first reader still runs at `8a90899caae23809bcbf53d13bddfd853a092549`. Use a different checkout for this optional helper. Never replace a holder's agreed checkout or previous records.

This exercise uses Go Ethereum v1.17.11 as a library. Its local, unsigned messages execute the reviewed bytecode. A new in-memory database retains all the trie roots. The simulated sender identities, parent, times, block bodies and gas settings are artificial. The four initial messages execute constructor code in memory. No contracts are published. These headers cannot authenticate an Ethereum network, prove a payer, establish a new checkpoint or count toward independent custody. This practice source will not start on a machine with an external interface. Do not forward it to other participants.

## One-person setup

On an isolated Linux test guest, inspect both revisions before running anything. Use Node 24.20.0, Go 1.27.5, Linux network namespaces, iproute2 and Bash. Set HELPER to the absolute path of the independently reviewed checkout containing this file. Run as an ordinary user. Keep repository paths, the verifier and the new practice directory separate from real records. No change to other services, VPS settings or public endpoints is needed.

The following steps fetch the same public dependencies as the [pinned build](../../../funded-build.mjs). Check the sources and module hashes first. Skip downloads for a matching prepared environment. With an already pinned verifier checkout, use its path for VERIFIER. No commands from an archive are needed.

~~~bash
set -euo pipefail
umask 077
test "$(node -v)" = v24.20.0
test "$(go env GOVERSION)" = go1.27.5
ROOT=$(mktemp -d)
READER="$ROOT/reviewed"
VERIFIER="$ROOT/inputs"
REV=8a90899caae23809bcbf53d13bddfd853a092549
git -C "$HELPER" worktree add --detach "$READER" "$REV"
test "$(git -C "$READER" rev-parse HEAD)" = "$REV"
git clone --quiet https://github.com/skalenetwork/mldsa-solidity.git "$VERIFIER"
git -C "$VERIFIER" checkout --detach 088fee22dcacfc788fbf79bcc1b62daf4f26a5cf
npm ci --prefix "$READER/integration/local-console" --ignore-scripts --no-audit --no-fund
npm ci --prefix "$READER/integration/local-console/registration" --ignore-scripts --no-audit --no-fund
MOD=release/sepolia/replay/geth
BOOK="$READER/release/sepolia/replay/block-range/logbook"
CHECK="$HELPER/$MOD/sourcecheck"
export GOWORK=off CGO_ENABLED=0 GOTOOLCHAIN=local
(cd "$READER/$MOD" && go mod download && go mod verify)
cmp "$HELPER/$MOD/go.mod" "$READER/$MOD/go.mod"
cmp "$HELPER/$MOD/go.sum" "$READER/$MOD/go.sum"
~~~

Disconnect for all remaining steps. Validate actual network isolation. A separately isolated guest with only loopback is also suitable where user namespaces are restricted. Keep the existing security policy. Do not enable a public listener or run the site's funded rehearsal.

~~~bash
export GOPROXY=off GOSUMDB=off
(cd "$READER/$MOD" && unshare -rn go build -mod=readonly -trimpath -o "$ROOT/outside" ./outside)
(
  cd "$HELPER/$MOD"
  unshare -rn go test -mod=readonly -trimpath -count=1 ./sourcecheck
  unshare -rn go vet -mod=readonly -trimpath ./sourcecheck
  unshare -rn go build -mod=readonly -trimpath -o "$ROOT/sourcecheck" ./sourcecheck
)
unshare -rn node "$CHECK/compile-practice.mjs" "$READER" "$VERIFIER" "$ROOT/programs"
for pass in one two; do
  unshare -rn bash -ec 'ip link set lo up; exec bash "$@"' _ \
    "$CHECK/practice.sh" "$BOOK" "$ROOT/sourcecheck" "$ROOT/outside" "$ROOT/programs" "$ROOT/$pass"
done
~~~

If isolation fails, pause. In a dedicated already disconnected, loopback-only Linux guest, commands can be run inside that boundary without the unshare prefix. Leave the read checks enabled. When a run stops, keep it as a failed attempt and start a new private directory next time. The sole service started here has a random loopback port. Only its own process is stopped. It accepts four limited JSON-RPC reads and cannot forward requests. It refuses full bodies, arbitrary programs, writes and arbitrary block tags. Practice files include simulated identities and holder records. Keep the entire directory private.

## Recipe for a fresh source

These are the steps tested in [history.go](history.go). Use the existing [compiler profile](../../../../../integration/local-console/registration/lifecycle/compile.mjs). The registration profile is essential. The unmodified main-token constructor expects a different runtime. A disposable source operator can use this order as a checklist for their own independently prepared ordinary history. Each row in a range means one operation per block in the given order. All amounts below are **invented test units** with 18 decimals. They illustrate the current trial rules. Monetary decisions remain open.

| Height | Operation |
| --- | --- |
| 1–4 | TestCaw, CawUsernameRegistration(token), FundedNames(registry), FundedWallet(inert 1952-byte public input, nonzero trial domain, ledger). Record the ordered addresses and actual runtime hashes. There are no wallet operations. |
| 5–10 and 11–16 | Once for each of two different fictional owners. Claim a test grant, approve 1,000,000 for the registry, register a distinct lowercase name of 16 characters, approve 200,000 for the ledger, deposit 200,000, stake 10,000. Ownership period 1. |
| 17–19 | First writer publishes, second writer publishes, second likes the first post. Record the earlier point by height and hash. |
| 20–21 | Transfer the first name to a third person in its own block. Second writer reCAWs the old post, targeting period 2. |
| 22–23 | New holder publishes from that name. Second writer follows it in period 2. |
| 24–26 | Transfer the first name to a fourth person. Confirm the former holder's period-2 withdrawal of one unit fails. Last holder likes the second writer's post in period 3. Agree the final point. |

Preserve every block and receipt from the beginning. Keep `eth_getProof` for the four programs and all required storage branches identified from the **entire** history. The practice fixture needs heights 19, 20, 23, 24 and 26. Derive these heights again for an actual history. Make an earlier observation before the first eligible transfer and authenticate the later one separately. Freeze activity at that end. Never trim a deficient archive to a different name or substitute a new pin after a refusal.

## 27 December · local result only

Two fresh runs with different origins. Each reopened two local copies after the only server had exited and its listener refused connections. The Node reader and outside Go reader agreed at 19 and 26. Each copy retained 26 receipts, one failed action, two names, three posts, two eligible transfers and 37, 37, 40, 40, 40 storage entries in height order. Both reconstructed answers matched before a fictional name was selected locally. The two pages then matched. A missing prior height, substituting the next proof for it, and the wrong card digest each caused refusal on each run.

| Heights | Holder period | Credit | Stake | Direct earned | Staking earned | Pending |
| --- | --- | --- | --- | --- | --- | --- |
| 19 → 20 | 1 → 2 | 192,000 | 10,000 | 1,600 | 5,400 | 5,400 |
| 23 → 24 | 2 → 3 | 221,000 | 10,000 | 27,600 | 13,400 | 6,000 |
| 26 | 3 | 219,000 | 10,000 | 27,600 | 13,400 | 0 |

Earnings are lifetime figures. Pending is already included. Do not add them to credit. The original writer received the first like, the next holder received the reCAW of that writer's post and the follow, and the last holder kept the name. [Assertions](check-practice.mjs) check these identities and values after disconnection.

## Going beyond this practice

* **Actual archive.** A previous [external single-operator report](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8092416884) used Geth 1.14.13 in Cancun archive mode. No specific binary or genesis for that run has been independently attested here. On a fresh, isolated local chain only, hash-state archival storage uses `--state.scheme=hash --gcmode=archive --syncmode=full` ([Geth archive reference](https://geth.ethereum.org/docs/fundamentals/archive)). These are storage settings, never a command to launch a node. Require a private local genesis with no peering, increasing timestamps, no later forks, the four reviewed creations and historical proofs by canonical block hash. The local chain number 11155111 confers no trust. No public network calls, production services, real assets, wallets or secret material belong in this exercise.
* **Connections.** Agree a separately authenticated private route for each collector. Terminate each on its own local loopback port. A source must expose only restricted block-number reads with hash-only bodies, block receipts, chain ID and scoped proof reads. Never expose or tunnel an unrestricted node API. No admin, engine, peer, account or signing interfaces. See [Geth security](https://geth.ethereum.org/docs/fundamentals/security). A common source is a shared dependency to disclose. The observer must be able to authenticate the parent, program identities, earlier tip and agreed end outside that route and outside the archives. If that cannot be established, record a practice result.
* **Real observation.** Follow [the two-holder procedure](../../block-range/logbook/TRANSFER-VISIT.md) at the agreed frozen revision. The builder cannot provide the history, pins or observation. The independent observer must see both commitments before either cold restart, verify both reopens, and witness loss of the agreed disposable source, builder and fallbacks before issuing a new private challenge. Never interrupt public infrastructure. Keep the old #73 records separate.
* **Report.** Please report [in #103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) only the agreed revisions, operator roles, shared dependencies, observed UTC sequence and time uncertainty, counts, fields checked, missing evidence, disagreements, first refusal and any objections. Keep pins, identities, endpoints, raw records, names, keys, screenshots and answers private. A software rerun cannot attest different operators or the original source disappearing.
