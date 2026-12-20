# Recheck the two receivers

On 20 December 2026 UTC we ran the following suites in one isolated Linux network namespace with only loopback up. Node 24.20.0, the locked local console dependencies and Go 1.27.5 were installed before disconnecting. The result was 253 passed, zero skipped, zero failed. Local fixtures supply the inputs. This count measures regression coverage only.

```bash
c=release/sepolia/replay/corroborate
l=release/sepolia/replay/block-range/logbook
node --test --test-concurrency=2 "$c"/*.test.mjs "$c"/origin/*.test.mjs "$l"/*.test.mjs "$l"/../state/*.test.mjs
```

The [two observed heads and cold restart](README.md) and [offline restoration of the trial accounts](../../block-range/logbook/CUSTODY.md) are separate exercises. The public tests do not reproduce custody of either private trial. New acceptance evidence should record the actual source revision, runtime, pre-outage operator and pin provenance, network isolation and earliest disagreement.
