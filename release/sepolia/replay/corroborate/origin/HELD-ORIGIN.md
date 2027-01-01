# Can a returning reader challenge a checkpoint privately?

**1 January 2027 UTC · Software review only.** [The recovery hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) and the frozen reader are unchanged. No sign-up, private contact, observation or upload is requested. This optional experiment only concerns public Sepolia headers.

A reader who kept two earlier authenticated roots can check a recent proposal even if the party offering the proposal no longer serves the earlier data. The reader still needs the two old bootstraps, a fresh independent reading, and ordinary public proofs. A newcomer without trustworthy earlier records must [establish trust separately](FIRST-USE.md). If a trustworthy source is missing or two sources disagree, stop. Never discard a local conflict and start again as a newcomer.

## What happened on the public example

The [first](direct-example/reference.json) and [second](rejoin/reference.json) local readings at 11,918,048 and 11,918,368 preceded the [later public observations](first-evidence/RANGE.md) at 11,918,944. The [historical comparison](held-public.mjs) takes no proposed new root. From each of the old points, JavaScript and Go with Geth followed both signatures to the same finalized root. Positions 28 and 18 in each fixed lookback also contained those two occupied roots. The check needs neither the intervening reading at 11,918,816 nor a builder's account database.

Two unrelated lookups are missing. The short-window check **still fails** and the entire history is unproved. This supports only the narrow statement that these two previously recorded points are included under that signed state. All observations came from one operator. **No outside reading under separate custody was available.**

After [offline preparation](../REVIEW.md), run from the corroborate directory

```sh
node origin/held-public.mjs
node --test --test-concurrency=1 origin/held-origin.test.mjs
```

Expect `PUBLIC_HELD_HISTORY_ONLY`, `outsideNoteCompared: false`, six passing tests and zero external confirmations. The tests invent the new outside reading, local grouping labels and clock. They check expiry at the exact limit, rollback, competing roots, both independent reader implementations, changed sources, permissions, the absence of an output file and refusal of a missing bridge. They also check that two further old states (11,918,816 and 11,918,944) commit to the [same successor](period-1455/README.md) before a turn. They do not demonstrate an independently held live turn.

## What the private interface can reject

The [no-argument comparison](held-origin.mjs) has no historical option, time parameter, trust database, signing capability or automatic recovery fallback. Its inputs are owner-only regular files in a trusted isolated Linux environment. Use private file handles opened read-only by the caller and a private empty working folder. A symbol below names an input type, never a participant. Each file is one exact compact UTF-8 JSON value followed by LF. Never send these files, even after a failure.

| Descriptor | Locally held value |
| --- | --- |
| 0 | `caw/sepolia/held-origins/1`, chain 11155111, with exactly two earlier `points` in increasing order. Each has slot, root, digest of the compact bootstrap bytes and observedAt in Unix seconds. Both origins must have been authenticated and retained outside the proposed archive. Include the latest held position. |
| 3 | Independently authenticated recent `caw/sepolia/outside-recent/1` reading with chain, slot, root and observedAt. It must precede both proof downloads by more than 30 seconds. |
| 4 | Local [control exclusions](common-private.mjs) for the old history, fresh observation and excluded dependencies including builder, proposed archive and public proof sources. Reuse a local label for any common influence, so known overlap stops the check. Never use names or stable identifiers. |
| 5 and 6 | Original bootstraps in the order of the earlier points. |
| 7 | JSON `null` in the same committee period. For one change only, require the occupied bootstrap two epochs before the new point, within the new period. Both old states must commit to its keys and both histories must include that exact point. |
| 8 and 9 | Two public [fixed-range packets](history-range-download.mjs) in PublicNode and Lodestar order. Both use the same 32 predetermined lookups. No earlier or chosen point is sent in their requests. |

The compiler, caches and source code are trusted local prerequisites. Keep the working directory empty, restrict networking separately and keep diagnostic logs private. A public service can observe the public downloader. Separation of the private comparison from the downloader matters. The status line contains no root, time, name, position or control label. A failed process, missing line, changed file or nonzero exit is inconclusive. A match writes no new checkpoint.

This deliberately narrow comparison requires both held points in one period within the last 32 epochs. It accepts at most one committee change. The new period must contain both the bridge and the latest point. Every selected position must have its exact timestamp, full bootstrap and parent root. Missing proofs, stale selected rows or a different history on either route stop the check. The reader derives the signed state before comparing the claimed answer. It assumes clocks accurate to 15 seconds, a joint proof interval no longer than 90 seconds, a live check shorter than 90 seconds and a finish before 1,785 seconds after the new point.

A private grouping cannot prove separate control. A local clock cannot establish possession time. Replacement of the entire trusted history, an omitted later refusal, or a compromised host remains outside this check. No independent operator, recovery witness, full block replay or release decision is established by these results.
