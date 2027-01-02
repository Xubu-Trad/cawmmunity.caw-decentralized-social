# Prepare a new unsigned trial without a builder archive

**Draft for review · 27 December 2026. No collection date.** [Shared hold in #103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) · [Recovery review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116) · [Already have an ordinary archive?](../../release/sepolia/replay/block-range/logbook/STORED-SOURCE.md)

The proposed source [did not hold the required history](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103#issuecomment-8114656069). The [previous local Geth source is gone](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8113853071). The 28 and 29 December windows [remain on hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8119715669). Collection never began, so there were no balances or disagreements to compare.

This proposal lets two people prepare a **new fictional history** before any future test. Nobody needs to have preserved a particular old machine. The source and a separate observer each choose actions and fresh contributions on separately controlled computers. They independently build the four reviewed programs and compute the first 20 blocks. The observer checks the entire header chain and four program account proofs with the JavaScript and Go readers **before either party makes the next choice**. The last ten blocks depend on both new choices and the agreed earlier history.

This is useful for testing who can keep and recover ordinary responses during loss of access. It cannot replace a trial against a separately custodied pre-existing node history. Report them separately. No public chain, real funds, signed transactions, wallet, live signing key, trusted server, new protocol privilege or fee decision. Do not switch an agreed exercise to this profile without everyone’s explicit acceptance.

## Choose your role

| Role | What you do | What you cannot supply |
| --- | --- | --- |
| One-person practice | Run the local check below, including both simulated holders. | Independent custody, a real restart, an origin or evidence for a later outage. Never share the resulting files or serve the practice run. |
| Source | Prepare and privately retain the five ordinary files and six earlier proof sets. Check both tips with the observer. | Your archive cannot authenticate itself. Never give others an unrestricted node, your machine, or a pre-filled holder directory. |
| Observer | Independently compile and calculate, check both stops, and protect your record of both before collection. Observe both holders, their returns and service loss. | The source cannot act as observer. A second implementation reading the same files cannot show separate custody. |
| Holders A and B | Independently acquire the full range from a limited route. Keep proofs and commitments on separately controlled, persistent storage before any loss. | No sharing a missing file, no name to the source, no challenge before loss, no declaration of agreement on behalf of another holder. |

The builder must be absent from the four real roles. A human observer must establish distinct control, authenticated channels, independent clock bounds and what actually went offline. Shared hosts, hypervisors, dependencies, routes and private channels belong in the limitations. No reply or availability offer counts as participation.

## One-person check on an isolated test guest

**Priority 1 independent recovery remains on hold.** This optional check uses a fictional history on one machine. No registration, network contact or report is needed.

**Before downloading or preparing anything**, use the unprivileged account you plan to use on the disposable Linux guest. Run just this command.

~~~bash
unshare -rn true
~~~

**Stop on any error.** A refusal can be a normal security policy on a fresh system. Leave the security settings in place. Skip the check or use a disposable guest where it already works. Do not use elevated privileges to get past a refusal. Do not share the terminal output.

A successful exit tests only the first prerequisite. [The return script](local-return-check.sh) also requires a single-user ID mapping and creates further isolated environments. Network isolation by itself is insufficient for that script. A later failure remains a stop. The [Ubuntu report](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8306691896) records a refusal on the original settings and a separate one-boot run with changed settings. Neither establishes independent custody.

Use an unprivileged Linux account with Node 24.20.0, pnpm 11.25.0, Go 1.27.5, Bash, iproute2, coreutils and working unprivileged namespaces. Use the existing [pinned source inputs](../../release/sepolia/replay/geth/sourcecheck/README.md#one-person-setup). Set HELPER to the absolute, clean path of this proposed revision. Follow the first preparation block there to create ROOT, READER, VERIFIER, MOD and CHECK. Confirm all roles and versions before going offline. Keep this work away from personal accounts, existing nodes and any VPS. Do not upload any records.

~~~bash
set -euo pipefail
umask 077
REV=8a90899caae23809bcbf53d13bddfd853a092549
ENGINE="$HELPER/experiments/execution-engine"
test "$(git -C "$READER" rev-parse HEAD)" = "$REV"
test -z "$(git -C "$READER" status --porcelain --untracked-files=no)"
cmp "$ENGINE/package.json" "$READER/experiments/execution-engine/package.json"
cmp "$ENGINE/pnpm-lock.yaml" "$READER/experiments/execution-engine/pnpm-lock.yaml"
# Only if dependencies have not already been prepared.
pnpm --dir "$ENGINE" install --frozen-lockfile --ignore-scripts
~~~

Disconnect the lab. Use a fresh private ROOT for each build. If using the observer and compiler files from the previous documented build at the same exact revision, keep the originals and skip their build commands. No developer node, simulator account, identity or service credentials are needed.

~~~bash
export GOWORK=off GOPROXY=off GOSUMDB=off GOTOOLCHAIN=local CGO_ENABLED=0
(cd "$READER/$MOD" && unshare -rn go build -mod=readonly -trimpath -o "$ROOT/outside" ./outside)
unshare -rn node "$CHECK/compile-practice.mjs" "$READER" "$VERIFIER" "$ROOT/programs"
BUILD="$ROOT/programs"
OUTSIDE="$ROOT/outside"
BOOK="$READER/release/sepolia/replay/block-range/logbook"
SOURCE_BOOK="$HELPER/release/sepolia/replay/block-range/logbook"
unshare -rn node "$ENGINE/local-rehearsal-check.mjs" "$BUILD"
(cd "$SOURCE_BOOK" && unshare -rn bash -ec 'ip link set lo up; exec node --test --test-concurrency=1 source-window.test.mjs stored-source.test.mjs')
unshare -rn bash -ec 'ip link set lo up; exec bash "$@"' _ \
  "$ENGINE/local-return-check.sh" "$READER" "$OUTSIDE" "$BUILD"
~~~

The last command creates one disposable practice in a new private directory in Linux shared memory. It needs nested unprivileged namespaces, mount from util-linux and enough free memory. It uses an internal loopback bridge to its own new Unix socket. The bridge accepts no target or endpoint argument. If the platform refuses namespace or memory operations, report that step and stop. Keep host security policy intact. A temporary directory does not qualify for real custody.

Stop after the local check. Report only revisions, platform, stages reached, counts, first refusal and role overlap. No real accounts, endpoints, log dumps, selectors, addresses, private digests, screenshots or data files on GitHub. Preserve the first failure in the report, even if a later attempt works.

## Two separate people preparing a future trial

**For review only.** The profile still needs consent, a separate source, an observer, both holders, private channels and an agreed time. These steps use fresh materials. Nobody should reuse the one-person check. Never start a public chain or bring an existing service down.

On the two computers separately, repeat the reviewed build above through the compiler step. Agree the full helper, reader and dependency revisions over independently recognized channels. All paths below must be absolute and disjoint, with private Linux directories (0700), files (0600), one writer, no links and no shared disks. Set HOME_DIR to a fresh permanent directory on local storage, away from the source checkout. Use each machine’s own BUILD, compiler and observer binary. Make sure the parent of BUILD is private. Set ROLE to source or observer. The observer sets REF1, REF2, SEAL1 and SEAL2 to new, separate, privately protected file paths outside ONE and TWO. Use new files for each command. Each chooses like or recaw for each round.

~~~bash
set -euo pipefail
set -C
umask 077
localrun(){ unshare -rn node "$ENGINE/local-session.mjs" "$@"; }
S1="$HOME_DIR/first-source"
O1="$HOME_DIR/first-observer"
S2="$HOME_DIR/next-source"
O2="$HOME_DIR/next-observer"
ONE="$HOME_DIR/opening"
TWO="$HOME_DIR/closing"
AGREED="$HOME_DIR/confirmed-opening"
# Run only your own line with your own choice.
if [[ "$ROLE" = source ]];then localrun draw source like "$S1"
elif [[ "$ROLE" = observer ]];then localrun draw observer recaw "$O1"
else exit 2
fi
~~~

Privately exchange only the two opening contributions and independently authenticate their exact bytes. Each party must supply their own contribution. Each records the agreed order, environment and circumstances separately. Contributions are random trial inputs, never wallet material. No participant inputs a username or transaction.

~~~bash
localrun first "$ROLE" "$BUILD" "$S1" "$O1" "$ONE"
~~~

Compare the two opening agreement files in private. Check parent, programs, early tip and agreement. On each side, keep the **other** authenticated agreement separately at AGREED. Never generate it by copying your local value. Only the observer runs the next block. Use separate, independently protected REF1 and SEAL1 paths. Protect the seal before proceeding.

~~~bash
outside_check(){
  local stop=$1 h=$2 dest=$3
  unshare -rn "$OUTSIDE" reference range "$stop/round" "$stop/roles" \
    "$stop/watch/headers.ndjson" "$stop/watch/programs.ndjson" "$dest" "$stop/parent" "$h"
}
outside_check "$ONE" 20 "$REF1"
test ! -e "$SEAL1" && test ! -L "$SEAL1" || exit 2
cat "$ONE/watch/watch.pin" > "$SEAL1"
early=(20 "$ONE/tip" "$ONE/round" "$ONE/watch" "$REF1" "$SEAL1")
unshare -rn node "$BOOK/watch.mjs" check "$ONE/parent" "$ONE/roles" "${early[@]}"
~~~

Both participants must independently verify that the observer succeeded, then agree to extend this exact history. Record when the first stop was protected, and only then draw new inputs. The software checks the binding to the first agreement. It cannot establish authorship, real timing or who retained it.

~~~bash
cmp -s "$ONE/agreement" "$AGREED"
if [[ "$ROLE" = source ]];then localrun draw source recaw "$S2"
elif [[ "$ROLE" = observer ]];then localrun draw observer like "$O2"
else exit 2
fi
~~~

Exchange and authenticate both new contributions. If an earlier choice, program, pin, path or operator changed, pause. Start again with new inputs, retaining the prior failure. Do not adjust a stop to make the comparison pass.

~~~bash
args=("$ROLE" "$BUILD" "$S1" "$O1" "$TWO" "$ONE" "$AGREED" "$S2" "$O2")
if [[ "$ROLE" = source ]];then
  localrun last "${args[@]}"
  trial=("$TWO/ordinary" "$TWO/earlier" "$TWO/parent" "$TWO/roles" 20 "$ONE/tip" 30 "$TWO/tip")
  # Ordinary unprivileged account on a disconnected machine. This opens no listener.
  node "$SOURCE_BOOK/source-socket.mjs" trial-check "${trial[@]}"
elif [[ "$ROLE" = observer ]];then
  localrun last "${args[@]}" "$REF1" "$SEAL1"
  outside_check "$TWO" 30 "$REF2"
  test ! -e "$SEAL2" && test ! -L "$SEAL2" || exit 2
  cat "$TWO/watch/watch.pin" > "$SEAL2"
  late=(30 "$TWO/tip" "$TWO/round" "$TWO/watch" "$REF2" "$SEAL2")
  unshare -rn node "$BOOK/watch.mjs" check "$TWO/parent" "$TWO/roles" "${late[@]}" "${early[@]}"
else exit 2
fi
~~~

Compare the two final agreements, parent, program identities and both tips over the agreed channel. Record the comparison and any shared dependencies. Peers can disagree or withhold an input, preventing this run. No authority can override a disagreement. Each party can withdraw and a new group may prepare a new trial.

**Stop here until all parties approve the source, route, witness, scope and schedule.** The first stop is immutable only relative to each person’s separately kept evidence. Both calculations use the same execution software and test profile. The [Go comparison](../../release/sepolia/replay/geth/outside/README.md) checks the header and program evidence. It does not independently execute transactions or prove a real chain origin. A single person can make both inputs.

### If the parties subsequently accept this separate unsigned exercise

1. Only the observer produces CARD with the frozen reader and retains CARD_PIN separately. Privately agree both observations, the exact end and the program identities with each holder. Protect the two fictional labels as an unopened list. Nobody chooses or sends a single name to a provider.
2. The source can offer one fresh, tightly restricted channel per holder using the [finite source rules](../../release/sepolia/replay/block-range/logbook/SOURCE-WINDOW.md). The explicit command is `node "$SOURCE_BOOK/source-socket.mjs" trial-serve "${trial[@]}" "$EMPTY_SOCKET_DIR"`. Only use a private, already approved limited transport. The existing saved-check and saved-serve modes must refuse this profile. Never forward an old practice source, the compiler helper or a general node. If a private route is missing, record a block.
3. Each holder independently uses [block-mode intake](../../release/sepolia/replay/block-range/logbook/range.md), [the earlier and later proof steps](../../release/sepolia/replay/block-range/logbook/TRANSFER-BOUNDARIES.md) and [the agreed visit procedure](../../release/sepolia/replay/block-range/logbook/TRANSFER-VISIT.md) from the frozen revision. Use the observer’s parent, roles, final round and final reference. The holder paths are entirely local. The initial commands for observer and holder are below. Complete the earlier proof set on **each** machine before proceeding.
4. Independently witness both pre-outage commitments, two cold returns from persistent disks and both successful reopens before any coordinated cutoff. Agree the loss of access under observation. Only a disposable trial can be stopped. Keep all public services up. Record the builder, source, relay and fallback checks. Use a fresh challenge after cutoff. Fix both answers before local selection. Resolve no discrepancy by giving one holder another’s files.
5. Record what each holder could recover, any missing items, first disagreement, operator overlap, separate reference and observations, reboot and outage limitations, and objections. Label every report **unsigned local exercise** even if the two holders actually control different systems. Use practice mode for any single operator, simulated stop or missing observation. A successful outside rehearsal would establish only its own scope. It cannot settle the separate real-archive or public checkpoint requirements.

~~~bash
# Observer, only after final agreement
unshare -rn node "$BOOK/transfer-station.mjs" witness "$TWO/parent" "$TWO/roles" \
  "${early[@]}" "${late[@]}" "$CARD"
# Each holder independently on their own machine
node "$BOOK/range-capture.mjs" start block 30 "$PARENT" "$ROLES" "$WORK" "$PORT"
unshare -rn node "$BOOK/range-reader.mjs" seal 30 "$PARENT" "$ROLES" "$ROUND2" \
  "$REF2" "$WORK/ordinary" "$ORIGINAL"
~~~

Set ARCHIVE to `"$WORK/ordinary"`. Use a new collection directory for the earlier proof supplement. Keep the original and inventory commitments separate from those files. Use the frozen reader, never the multi-role practice script, for real holders. The frozen reader predates this profile. Its generic display cannot distinguish a simulation on its own. Always carry the trial label with results.

## What the local check covered on 27 December

* **Build.** Windows and Linux produced matching compiler data for all four pinned creation hashes. The SHA-256 of the compiler file was `c637a1ac16f10e15c7229429ed534ab3c9e026d15cb2ecf40e3cafbe5e1fe177`. The two builds share a compiler profile and reviewed sources. Linux used Node 24.20.0, the pinned EthereumJS 10.1.3 packages and Go 1.27.5 with Geth 1.17.11. Rebuilding the frozen outside reader gave the same binary. Its tests and vet passed.
* **Input checks.** 32 source checks and 7 rehearsal checks passed. A discovery during the first Linux file test led to passing the progress callback into the archive reread. An initial restricted run stopped because Node’s permission mode disabled fsync. Writers still flush their files. Each holder command now runs with a private mount view and an empty network namespace. A separate read-only process denied probes of the other three stations’ files and reproduced the same summary without writes.
* **Observation.** Separate local processes agreed at 20 and 30. At each stop the Go reader used only the separately calculated headers and four program proofs. A simulated source exposed 107 distinct allowed reads over a private test socket. The plain saved-source mode refused this synthetic history.
* **Held before disconnection.** Two fresh local collections checked 30 receipts, 2 fictional names, 4 posts and 3 transfers of funded writers. Two transfers had all five balance fields positive. At heights 20, 21, 23, 24, 27, 28 and 30 the reader checked 37, 37, 40, 40, 40, 40 and 43 storage locations respectively. Available credit, stake, direct earnings, rewards and pending earnings stayed with each name across the transfer. The former holder’s withdrawal failed. One reaction had three different people for the original writer, the recipient at that action and the last holder.
* **Return.** The local source and its forwarding process exited. The socket was gone and loopback refused a connection. Only then did the practice issue a new challenge. Both answers matched before local selection. Two distinct local pages matched across the copies byte for byte. No individual selector went to the provider. The witness summary leaves selected-name comparison false because the page check happens privately afterwards. A missing prior proof, a proof from the next height, a wrong reference digest and a wrong final digest each stopped the check.
* **Limits.** The single boot marker, shared kernel and temporary storage are explicit. No separate human custody, independent origin, cold restart, actual builder outage, signed payer, network fee, media availability, authenticated public checkpoint or approval was demonstrated. There is no public CAW deployment in this test. The user-visible balances are fictional. The lab uses local Cancun calls, logical timestamps, a synthetic parent, unsigned call envelopes and the existing test chain number. It cannot show who authorized a real payment. A marker indicates the profile only.

[Choice and cost inputs](local-choices.mjs) · [Local execution](local-history.mjs) · [Capture](local-points.mjs) · [Station commands](local-session.mjs) · [Input tests](local-rehearsal-check.mjs) · [Practice only](local-return-check.sh)
