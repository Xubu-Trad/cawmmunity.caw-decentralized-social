# What can a separately held execution hash check?

**Research only. Deployment blocked. Outside execution custody NOT RUN.** An execution operator can reject a bad starting root without accepting the archive's claimed starting committee. This is an additional check alongside [two local beacon observations](OBSERVERS.md), [earlier peer evidence](PEER.md), a previous receipt and full signed continuity. No registration, transaction, signing or wallet is involved.

## Trust comes first

Select a finalized Sepolia execution hash before opening the new archive. Use a separately administered fully synced execution and consensus pair with a documented [initial trust basis](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/). Confirm the network, finality, lack of optimistic sync and the hash through a pre-existing authenticated channel. Agree who holds the earlier acceptance record, the operator notes, the beacon captures and the archive. Disclose common bootstrap, node, service, administrative and clock dependencies privately.

A bare block, two matching RPC replies, a GitHub post or a hash printed by the archive cannot supply that trust. An isolated execution client cannot decide proof-of-stake finality alone. The holder's label, clock and independence are external facts. A dishonest operator can supply compatible files. Missing evidence leaves the check incomplete.

## Prepare before the archive

Use the existing Linux and Node environment, in this directory. Have the operator save a standard [finalized execution block](https://ethereum.org/en/developers/docs/apis/json-rpc/#eth_getblockbynumber) with transaction hashes only. The header reader accepts the bounded object or its successful JSON-RPC envelope. No remote address is supplied to this command. Keep private files off public GitHub. Set the following variables from independently retained material.

- `BLOCK` is the absolute path to the private block file. Keep its exact bytes.
- `FINALIZED_HASH` is the full expected 0x execution hash obtained separately. Do not extract it from `BLOCK` or a CAW archive.
- `CUSTODY` is the lower-case SHA-256 digest of your own private operator record. Include client provenance, authenticated channels, establishment of sync, clock bounds, dependencies and the finalized hash. Do not publish this note or its digest.
- `PRIOR` is the earlier independently saved acceptance digest. `CLOCK_ERROR` is an honest upper bound of 1 to 60 whole seconds. `HOLD` is an unused absolute path in a private directory.

~~~bash
set -euo pipefail
set +x
umask 077
node execution-first.mjs hold "$BLOCK" "$FINALIZED_HASH" "$CUSTODY" "$PRIOR" "$CLOCK_ERROR" "$HOLD"
~~~

Keep the returned `pin` as `HOLD_PIN` on separate media before starting the new acquisition. A hold alone makes no finality claim. Obtain the two distinct observer snapshots and the new origin as in the [peer procedure](PEER.md#using-a-fresh-peer-reference). Their tips must still match. The execution hold must be strictly after the previous acceptance and before acquisition with non-overlapping clock ranges. Start acquisition within 120 seconds of the hold. If the boundary changes or the clocks cannot establish the order, retain the failure. Do not backdate a replacement.

## Reopen offline

Use the Bash variables and arrays from the peer procedure. Supply the complete joined command arguments, including the previous observer policy when required. Use only the current scope with both observers. Keep the outside execution block, note fingerprint and hold digest separate. The executable takes no pre-computed success report.

~~~bash
node execution-first.mjs verify "$BLOCK" "$FINALIZED_HASH" "$CUSTODY" "$HOLD" "$HOLD_PIN" -- \
  joined "${sourceArgs[@]}" "$OUTSIDE" "$HELD" --current-inputs "${observation[@]}" \
  -- "$EXTENDED" "$LATER" "${CHAIN[@]}"
~~~

The reader reconstructs the execution header hash, requires the tested 23-field Sepolia layout and an occupied epoch boundary, and checks two routes from that execution block.

1. The execution header commits to the parent beacon root. Under the tested layout an execution block at slot N−1 is committed by the finalized beacon header at N. Verify that relationship against the two external consensus captures. Starting with the execution header's own parent beacon root, recompute the SSZ roots and follow each real parent back to N−64. Intermediate empty slots do not introduce extra edges.
2. Open the [EIP-4788](https://eips.ethereum.org/EIPS/eip-4788) account under that same execution state root. Check the contract code hash, exact successor timestamp and stored root. This profile requires the checkpoint and its next slot to be occupied. Reject a missing or overwritten ring entry or any disagreement.

The verifier then recomputes the full peer comparison, earlier committee path, signed update, required committee transitions, ancestry, later acceptance and earlier continuity. It checks the time again on completion. Equality at the one-hour limit with uncertainty applied is too late. The output remains relative to the caller's pins. Never replace a failed live run with the following historical test.

## Reproducible historical checks

~~~bash
node --test execution-paths.test.mjs
~~~

| Retained sample | Execution block | Finalized slot | Recovered starting slot | Links from execution parent | Skipped slots |
| --- | ---: | ---: | ---: | ---: | ---: |
| Renewal | 12,379,341 | 11,839,680 | 11,839,616 | 60 | 2 |
| Corroboration | 12,379,974 | 11,840,352 | 11,840,288 | 57 | 5 |
| Peer cycle | 12,381,342 | 11,841,824 | 11,841,760 | 61 | 1 |

[Local evidence](execution-paths.local.json) uses the same retained public files as earlier tests. This checks the two derivations against each other and the recorded bootstrap. None of those three captures had an independently held execution source for this gate. The original peer-cycle result with zero observer inputs fails. A changed in-memory observer count exists only to exercise the comparison code and cannot be supplied to the command. No new live checkpoint, external custody or trusted clock is claimed.
