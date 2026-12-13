# Following a Sepolia committee change

For a long-running reader that can resume after a restart, see [persistent checkpoints](FOLLOW.md). The one-shot command below remains available for separate comparisons.

On 13 December 2026 the reader followed **1437 → 1438 → 1439** on public Sepolia. Starting at 1437 let us check the starting root of the shorter run against a signed finality proof. Neither run establishes trust from nothing. The earliest checkpoint remains an explicit assumption.

## Reproduce without network access

After installing the locked dependencies with `npm ci --prefix integration/local-console --ignore-scripts`, use Node 24.20.0 from the repository root.

~~~sh
o=release/sepolia/observer
node --test "$o/rotation.test.mjs"
node --test release/sepolia/check.test.mjs "$o"/*.test.mjs
~~~

The [one-transition capture](rotation.json) includes two external observations, a bootstrap, the outgoing committee update, a signed finality update and the execution header. The [additional period](previous-period.json) includes the earlier bootstrap, observations and transition. The two-period test combines these with the first capture to check the same target. The test uses the recorded clocks. Unchecked execution body lists are omitted.

| Public observation | Result |
| --- | --- |
| Earlier checkpoint, slot 11771904 | `0xcb039f9f97e8da8b189d6640c936936c81e97c5d69f0adff6a3045664c646990` |
| 1437 → 1438 | 476 of 512 signing positions. The proved next committee matches the shorter bootstrap. |
| Intermediate checkpoint, slot 11780096 | `0xdcc7abecc2a482371f05eb48370994a85ef8d8053f1789e6bbd676d2d7554b81` |
| 1438 → 1439 | 483 of 512. The signed state proves the intermediate checkpoint and the next committee. |
| Final signature at slot 11788705 | 495 of 512 |
| Finalized slot 11788639 | `0x440d8e4d798f16c2b4df61ed99800e25f6acdcc1fce97e1197002d11c18e8de2` |
| Parent execution block 12331609 | `0x3e4c7e1e18153f8c34a5f42645551a6ca2453676eab1a0d395db8c8c2e6a69d9` |

The live runs used execution blocks 12315964 and 12323565 as the respective starting witnesses. Both reached the target above. A subsequent two-period run advanced to execution block 12331639. The saved test reuses the first target. The 79 release and observer tests passed, including 19 rotation cases. No contract deployment or wallet action occurred.

## Run with your own checkpoint

Choose a recent finalized **beacon block root** from a source you independently trust, ideally your own synced consensus node. Record its slot and the execution block number at the immediately following slot. With the current reader, choose an earlier checkpoint in the current period or a period-start checkpoint one or two periods back. If the next slot is empty or the available transition predates your anchor, select another independently authenticated checkpoint. The program never substitutes a server's suggested root.

~~~sh
node release/sepolia/observer/rotate.mjs --live "$BEACON_ROOT" "$BEACON_SLOT" "$CHILD_EXECUTION_NUMBER"
~~~

1. [PublicNode](https://ethereum-sepolia-beacon-api.publicnode.com/eth/v1/beacon/headers/11780096) must report the selected root as canonical and finalized with execution validation complete. The [witness checker](witnesses.mjs) separately requests the child block from ethPandaOps. It recomputes that header's hash and checks the adjacent slot and its parent beacon root. A recent reported finalized execution tip must be higher. The height comparison does not prove ancestry.
2. [Lodestar](https://lodestar-sepolia.chainsafe.io/eth/v1/beacon/light_client/finality_update) supplies the bootstrap, transitions and latest update. The reader computes the required period count. Each outgoing committee must sign the attested state with a two-thirds supermajority. The reader verifies both the finalized root and the next committee against that state using the [Gloas generalized indices](https://github.com/ethereum/consensus-specs/blob/master/specs/gloas/light-client/sync-protocol.md). Only then does it switch keys. It checks the final signature and the execution hash using the [original finality rules](FINALITY.md).
3. Missing transitions, unsupported forks, conflicting roots and insufficient signatures stop the run. Updates must have finalized, attested and signature slots in the expected period. Around a boundary, wait for the new committee to finalize a header in its own period. The command handles up to two transitions per invocation. It does not persist or silently promote a new trust root.

**Trust boundary.** For the public exercise the earliest root came from PublicNode and was cross-checked against ethPandaOps before using Lodestar. The providers may share infrastructure. These checks reduce dependence on the proof server, but a coordinated false starting view is still possible. The signed path authenticates the intermediate root relative to the earlier anchor. Neither the independent administration of the providers nor the earliest root's authority was proved. Live requests expose your IP and the requested public identifiers to the services. There is no background polling.

This is a bounded light client. The public website's header comparison is unchanged. Full execution replay, authenticated deployment records and public activation remain separate. The release gate stays blocked.
