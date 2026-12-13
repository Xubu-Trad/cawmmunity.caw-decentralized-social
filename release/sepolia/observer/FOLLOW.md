# Resume a Sepolia light client

The [reader](follow.mjs) stores the original evidence, authenticated committee transitions and latest signed finality update in a local SQLite file. It never asks for a wallet or sends transactions. The website and release gate remain separate.

## Live restart on 13 December 2026

| Process | Observed result |
| --- | --- |
| Initialize, then exit | Period 1437 at the [earlier checkpoint](ROTATION.md), slot 11771904, child execution block 12315964. |
| Run once | Restored the anchor, proved both committee changes and saved [slot 11788768](resumed-tip.json), execution block 12331729, as generation 1. |
| Start a new watcher | Revalidated the stored proofs, ignored repeated finality reports, then saved [slot 11788800](advanced-tip.json), execution block 12331761, as generation 2. No committee download was needed during this step. |
| Stop and inspect in another process | Rebuilt period 1439 offline and recovered generation 2, root `0xb1d52471e3e0ce15c6724c90c60d917f72a288a60bf49ea9f0125c8016de2416`. |

The live run caught up across two historical committee boundaries. The watcher saw finality advance within period 1439. This was a process restart, not a machine power loss. The [offline tests](checkpoint-store.test.mjs) combine the two public tips with the earlier saved committee evidence. They also interrupt a database transaction, force an insert failure, reject competing writers, test corruption and refuse rollback.

## Run

Use Node 24.20.0 on Linux with the built-in SQLite module. From the repository root install the locked dependencies, then run the offline checks.

~~~sh
npm ci --prefix integration/local-console --ignore-scripts
o=release/sepolia/observer
node --test "$o/checkpoint-store.test.mjs"
node --test "$o"/*.test.mjs release/sepolia/check.test.mjs
~~~

For live use, choose a **fresh, independently trusted period-start root** as described in [checkpoint corroboration](ROTATION.md). Preserve the root outside the database. Set the slot and adjacent execution block number for that root. Use an existing private directory and a new local database filename. Do not use the historical example as a current trust decision.

~~~sh
db="$HOME/caw-sepolia.sqlite"
node "$o/follow.mjs" init "$db" "$ROOT" "$SLOT" "$CHILD"
node "$o/follow.mjs" once "$db" "$ROOT"
node "$o/follow.mjs" watch "$db" "$ROOT"
~~~

Stop with Ctrl+C. To resume, reuse the original root and path. Never initialize over the existing database.

~~~sh
node "$o/follow.mjs" inspect "$db" "$ROOT"
node "$o/follow.mjs" watch "$db" "$ROOT"
~~~

- **init** checks the selected anchor against PublicNode and ethPandaOps before retrieving the bootstrap from Lodestar. It creates a new file only. The initial anchor alone is not a new finality result.
- **inspect** reads no network data. It replays the signed committee chain from the supplied root and verifies the last update relative to its recorded time. Restored output is explicitly historical.
- **once** verifies one fresh result and exits. **watch** repeats after a 60-second pause. Both request the latest update and execution header, fetching only missing period proofs. Requests disclose the network address and public identifiers to the respective providers. Invalid data or a provider outage retains the last checkpoint. The watcher logs the error and retries. A live result requires a fresh signed update, including when the slot is unchanged.
- The two-period limit applies to each gap, not the lifetime of the database. For longer gaps, unavailable proofs or an unsupported fork, preserve the old file and establish a new independently trusted anchor in a separate file. No fallback resets the root. Run a single writer. Reopen after a concurrent writer error.

The [store](checkpoint-store.mjs) commits transitions and the latest tip together with full SQLite synchronization. Replaying the stored transitions on startup takes time proportional to the number of periods. Digests detect damaged rows. An adversary replacing the whole database with an older valid copy cannot be detected locally without an external record of the latest accepted root. Live freshness checks still apply. The original trust assumption remains. There is no independent consensus node, contract-state proof or deployment authority here.
