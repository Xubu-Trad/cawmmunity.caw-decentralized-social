# Recheck the two receivers

On 21 December 2026 UTC we ran the following suites in one isolated Linux network namespace with only loopback up. Node 24.20.0, the locked local console dependencies and Go 1.27.5 were installed before disconnecting. The latest result was 308 passed, zero skipped, zero failed. Local fixtures supply the inputs. This count measures regression coverage only.

```bash
c=release/sepolia/replay/corroborate
l=release/sepolia/replay/block-range/logbook
node --test --test-concurrency=2 "$c"/*.test.mjs "$c"/origin/*.test.mjs "$l"/*.test.mjs "$l"/../state/*.test.mjs
```

The [two observed heads and cold restart](README.md) and [offline restoration of the trial accounts](../../block-range/logbook/CUSTODY.md) are separate exercises. The public tests do not reproduce custody of either private trial. New acceptance evidence should record the actual source revision, runtime, pre-outage operator and pin provenance, network isolation and earliest disagreement.

The suite includes [renewal and rollback](renew.test.mjs), [client sampling](operator.test.mjs), [two observers](observers.test.mjs), [pre-cutoff receipt checks](../../block-range/logbook/custody-round.test.mjs) and [two-height state checks](../../block-range/logbook/custody-state.test.mjs). The [outside reference tests](../../block-range/logbook/custody-reference.test.mjs) include a different valid terminal header at the same height, invalid account paths and mismatched exercise identifiers. The loopback service in the client tests is a local fixture. It cannot establish independent provenance.

The [two historical replays](RENEWAL.md#reproduce-after-disconnection) require the separately held period files. The [offline comparison of receipt and storage modes](../../block-range/logbook/CUSTODY.md#reopening-the-records-before-cutoff) requires private trial holdings. None of those commands add to the 290-test count.

The first 278-test run had one failure. A local variable shadowed the byte decoder in the new same-height test fixture. Renaming the import fixed construction of the alternate header. All five observer tests and then the complete suite passed. The reader did not change for this correction.

[Five direct ancestry tests](observed.test.mjs) brought the total to 283. The [separate Python comparison](LINEAGE.md#reproduce-the-checks) and the disconnected Go replay are outside this test count.

[Seven private inventory tests](../../block-range/logbook/custody-inventory.test.mjs) brought the total to 290. The [two-history storage drill](../../block-range/logbook/custody-inventory.md#local-storage-drill) used separate filesystem and network namespaces and 32 processes. It is outside the public test count and still uses one operator.

Seven [archive intake and path checks](../../block-range/logbook/custody-paths.test.mjs) brought the count to 297. Seven [prior-checkpoint and storage history checks](continuity.test.mjs) and four [combined and peer comparison checks](joined.test.mjs) brought the total to 308. The [two full history replays and independent Python checks](CORROBORATION.md) run separately from this count.
