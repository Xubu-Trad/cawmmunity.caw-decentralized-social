# A second reading of a retained archive

This is optional software review on the existing #116 branch. [The common notice](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) still governs any real session. No gathering date, new task for a volunteer, public roll call, connection to a node or change to the frozen reader. The new tests use two opt-in build tags. The normal Go observer, original JavaScript, [old comparison](COMPARISON.md), its examples and the participation worksheet are unchanged.

## Why check the counter?

[An outside reviewer](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8149226410) reconstructed **368** values from the events in two invented histories before looking at our ledgers. They correctly left ten wallet counters out. At [the earlier revision](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/1107c2b03c78d9e24c62cd3b94064a1419dff847/release/sepolia/replay/geth/outside/accounts_lab_test.go#L242-L246) the Go test expected 1 or 4 based on the height.

The new check takes the wallet program's storage word zero from the proof under **each block's state root**. It never derives that number from a financial event, a height or the Ethereum account nonce. An empty storage trie can prove zero. A missing key response cannot. A check of the stored value does not explain which calls advanced it. There is no additional claim about the outside reviewer's 368.

## Reproduce on the public invented data

Use the source revision containing this file. On an ordinary Linux test account with Node 24, the Go version in [go.mod](../../../geth/go.mod) and the pinned modules already cached, disconnect external networking. Inside a local network namespace with loopback only, run from the repository root

```sh
cd release/sepolia/replay/block-range/logbook/return-lab
bash held-compare.sh
```

The script has no parameters. It requires an unprivileged process, verifies the cached modules with fetching disabled, compiles the optional test binary and supplies only published examples. It needs an executable scratch area. No browser, wallet, live service or name input. The JavaScript fixture maker writes invented responses and pins to a pipe. Go creates temporary owner-only copies and exercises the actual command on those copies. Go does **not** receive a ledger, claimed positions, an expected wallet counter table, a post list, a funding decision or a rendering to compare with its own reconstruction.

| Invented input | Blocks | Receipts | Slots checked, including counters | Block ends | Funded writer transfers |
| --- | ---: | ---: | ---: | --- | ---: |
| Return Lab A | 17 | 24 | 189 | 11, 12, 15, 16, 17 | 2 |
| Return Lab B | 17 | 24 | 189 | 11, 12, 15, 16, 17 | 2 |
| A ending at 15 | 15 | 22 | 111 | 11, 12, 15 | 1 |
| A ending at the first transfer | 12 | 18 | 72 | 11, 12 | 1 |
| [Older practice](../example/) | 12 | 17 | 72 | 11, 12 | 1 |

These overlapping cases are not five independent trials. In the earlier practice the wallet storage root is the empty trie. Two archives with twelve blocks and the same number of checked slots can have different receipt histories. In A and B the monetary amounts match while one final holder differs. Only the ten counter observations in A and B explain the difference between **378 paths** and **368 independently reconstructed values** in that comparison. Nobody else is credited with rerunning this new code.

In the two full histories the test also substitutes the other branch's ordinary ledger digest and, separately, the other branch's handover digest after recomputing the related test checksums. Each substitution fails. Other controls cover a missing stop, false counter, repeated key, changed text, mismatched receipt, missing or wrong pin, non-private or linked input and unsafe disclosure on a failed run. A separate arithmetic test moves seats and allocates indivisible units among 42 positions with two names held by the payer. This is an arithmetic check, separate from archive coverage and any choice of economic rules.

## What the Go reader does

1. Opens an outside observation, an ordinary receipt and a supplement receipt against three separately supplied retained digests. Checks domain, distinct rounds, both heights, role order, scope, lengths, file inventory and bytes. A seal supplied alongside a replacement archive is no evidence of origin.
2. Computes the header hashes, ancestry from the supplied origin, both stops, all receipt trie roots, gas, blooms, log positions and empty sets. Checks the ordered address and code commitments against the four program proofs. Receipt labels such as an RPC sender do not establish an author.
3. Replays ledger events using integer atomic units. Tracks the holder and period at publication and at payment separately from the final holder. Tracks test token issuance, deposits, surplus, withdrawals, pool liabilities, direct amounts, fees, participant exclusion, stake changes, carried remainders and pending balances. These are the current trial rules. Fee and eligibility questions stay open to the community.
4. Locates funded writer handovers from events. Requires both surrounding block ends and the terminal stop with no substitute or additional heights. A later transfer cannot erase a writer. A second change within a block that prevents isolating its five amounts, publication set or holder stops the check.
5. Verifies all supplied account and storage paths with Geth, including absence. Independently selects expected keys, compares balances, ownership, writer periods, post identifiers, reward tree paths, stake and issuance, and rejects extras. Compares the complete range result and the combined handover record against both existing commitments. The Go code uses the original Go observer's parser, proof routines, Geth and small encoding helpers, and the same documented contracts. It does not use the old two-seat accounting model.

## Scope and privacy

The reader checks a local Cancun trial profile. It does not acquire a starting checkpoint or verify public finality, a live transaction sender, the execution of bytecode or signing authority. A shared fixture error or shared interpretation could still mislead both implementations. A different operator has to obtain and keep the ordinary responses and the extra proofs before an outage and obtain pins independently. Neither separate custody, custody time nor an actual builder outage follows from a matching hash, two copies, two languages or two machines.

### What the opt-in executable accepts

Developers inspecting their **own invented test data** may review `TestHeldArchive` in [the private reader](../../../geth/outside/retained_private_test.go). This is separate from the public example command. It accepts the [existing eight transfer inputs](../transfer-station.mjs) in the same order. A private locator is a JSON array of eight absolute paths, in order CARD, OUTSIDE, ORDINARY, SEAL, PRIOR, PROOFS, INVENTORY, INVENTORY_PIN. Supply the already retained pins independently. Do not derive replacement pins from the copy being checked. No selection, endpoint or output file is accepted.

In an isolated scratch environment **using public invented material only**, build in the Geth module and invoke the exact test directly. The locator stays on disk in a private directory. Do not paste it into a command, issue or shared log.

```sh
# From release/sepolia/replay/geth with the verified modules cached
set -eu
umask 077
: "${PRIVATE:?Set PRIVATE to a new directory with the prepared locations file}"
test -d "$PRIVATE" && test -f "$PRIVATE/locations.json" || exit 2
test ! -e "$PRIVATE/check" && test ! -L "$PRIVATE/check" || exit 2
unset GOFLAGS NODE_OPTIONS
export GOPROXY=off GOTOOLCHAIN=local GOWORK=off GOENV=off CGO_ENABLED=0
go mod verify
go test -mod=readonly -trimpath -tags=return_lab,held_proofs -c -o "$PRIVATE/check" ./outside
GOTRACEBACK=none "$PRIVATE/check" -test.run='^TestHeldArchive$' < "$PRIVATE/locations.json"
```

Prepare `locations.json` in a fresh private directory that you control. Use its absolute path as `PRIVATE` and work offline. The eight sources must be separate, owner-only, fully local and stable. Keep the locator outside the input folders. The reader requires a regular locator on stdin and checks the network interfaces, ownership, fixed file names, file counts, limits, duplicate or hard-linked inputs and symlinks in source paths. Do not pipe a locator, redirect a named pipe or enable verbose diagnostics on private data. A missing proof, permission problem, mismatched pin or unsupported format stops the comparison. Accept only exit zero **and** the exact `HELD_LOCAL_ONLY` marker from this test followed by `PASS`. A general test framework can print PASS even if no test matched a filter.

The test does not contact a provider. Neither an interface check nor a separate namespace proves the machine is private, physically offline or free from observation. A host, shared mount, test runner or log collector could observe paths and contents. It cannot make an unsafe environment safe. These developer checks are not a station appointment, a request for another operator's materials or permission to conduct an outage.

Never publish a locator, local path, file, nonce, name, screenshot, contact, challenge, answer, boot record or linkable digest from a private run here. The public examples can be discussed by their example numbers and source revision. No one needs to send us a result to preserve their place. A refusal, incomplete or disagreement record is valid evidence when the parties have approved the exact words for sharing.
