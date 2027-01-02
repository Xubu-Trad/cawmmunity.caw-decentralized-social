# Can a reader verify a later Sepolia state with the original bootstrap missing?

**First checkpoint verified relative to the old receipt. Later observation incomplete.** One machine on 31 December 2026 UTC. Recovery of a funded username from independent archives [remains on hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). This check used no participant material and changes no procedure.

## Before the comparison

[The earlier check](../DIRECT.md) finished before its cutoff, but the second storage reader first ran later. This run asked whether the two light clients and both storage readers could finish in time without the earlier bootstrap file.

The saved [public selection](../direct-example/selection.json) supplied the earlier root, digest and local retention time. The reader rebuilt the older bootstrap in memory from the [PublicNode](boundary-publicnode.json) and [Lodestar](boundary-lodestar.json) responses, using the [receipt check](../BOUNDARY-RESTORE.md). It had no previous bootstrap file, saved chain directory or earlier comparison reports. The [process filter](../BOUNDARY-RESTORE.md#can-the-private-comparison-run-without-access-to-services) blocked service connections before either reader opened the samples. The connected machine used only the fixed public commands at [37f2ec2b](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/37f2ec2b568025833800725b5cd4e48ea8facf2d). Both stages were run by the same operator.

The local plan selected exactly 11,918,368 and 11,918,432, 15 seconds of uncertainty and a cutoff strictly before 22:23:21 UTC. The plan, first observation and local clock readings are unauthenticated. The plan was recorded locally before the first live read. We [published the plan, earlier input hashes and first result](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/4a9191c7dc2a13f1160027b7049a08d3b6b615d7) and read them back from the branch at 22:09:51 UTC, before requesting the later proofs. This commitment makes the choice inspectable. Neither its digest nor the Git timestamp proves local observation order or external custody.

| Local UTC | Event |
| --- | --- |
| 21:48:25–26 | Two public responses for 11,894,784 arrived. Only the Lodestar encoding matched the retained digest. Their response timestamps differ from [the first archival check](../BOUNDARY-RESTORE.md). |
| 22:05:20 | The [plan](timely-plan.json) fixed both slots. |
| 22:07:07–08 | A [public reference](reference.json) matched slot **11,918,368**. Its two sources overlap with the other public paths. |
| 22:07:51–22:08:08 | [PublicNode](publicnode-early.json) and [Lodestar](lodestar-early.json) supplied the direct data. Their signature slots were 11,918,439 and 11,918,435, with 441 and 454 participants respectively. |
| 22:08:12 | The [observation](observation.json) fixed the file hashes. |
| 22:08:32 | The [disconnected first check](first-check.json) verified transitions 1452 → 1453 → 1454 and execution block **12,451,551**. |
| 22:09:51 | The three earlier files read back correctly from GitHub. |
| 22:20 | The collector refused the later response at its arrival check and saved **zero** later packets. |
| 22:23:21 | The original window closed. No repeat, target change or supplement. |

## Why the later result is incomplete

The [stop record](stopped.json) is our local account of a single invocation of `common-download.mjs held-linked-window`. The command printed `INCOMPLETE. future or stale response` and exited with status 2. This happened before we could compare the storage proofs. There is **no result** for the later root, same-window Geth storage check or four history rows from this attempt.

The [original code](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/37f2ec2b568025833800725b5cd4e48ea8facf2d/release/sepolia/replay/corroborate/origin/common-download.mjs) gave the same reason for a failed slot or clock check, an invalid signature slot and a signature time after arrival. The rejected input was never saved. We cannot tell which condition failed, which service was responsible or whether any histories disagreed. Choosing an explanation from later samples would be misleading.

[Future reads](../common-download.mjs) distinguish these reasons without printing a response body, clock value or private selection. Both public routes have to pass the original arrival and age checks and agree on the finalized header and execution hash before either requests committee updates, a bootstrap, a parent, an execution block or a storage proof. The [direct collector](../direct-download.mjs) shares this check. The collectors also require canonical decimal slot strings, a signature after the finalized slot in the same period and a joint 90-second window. These changes apply to public collection. They do not give the collectors authority to approve a checkpoint.

The [offline tests](../arrival.test.mjs) cover both collectors with different valid signature slots, conflicting heads, future signatures, delayed failure, crossed clock boundaries and successful comparisons with saved responses. They verify that an invalid or missing head stops secondary requests. The 90 seconds includes any public hold. No wait makes a signature acceptable if its timestamp was in the future at arrival. These controls cannot recreate the missing response.

## What the later signed state shows

**The selected slot was skipped.** The later proof explains why a reader cannot accept a block at slot 11,918,432 on this history. It cannot recover the input that triggered the earlier error.

* At 22:27:14–15 UTC the same two public routes returned [the next header and its parent](after-cutoff.json). Both reported a direct link from 11,918,433 to 11,918,431. Service agreement and finality flags alone do not authenticate that link.
* At 22:28:41–22:29:08 UTC separate [PublicNode](publicnode-diagnostic.json) and [Lodestar](lodestar-diagnostic.json) captures supplied a later finalized update and storage proof. Starting at the reverified 11,918,368 root, JavaScript and Go agreed on finalized slot **11,918,464** and execution block **12,451,639**. Signature slots were 11,918,543 and 11,918,529, with 441 and 454 participants. Both paths used the same earlier trust decision.
* JavaScript and Geth verified four ordered [EIP-4788](https://eips.ethereum.org/EIPS/eip-4788) entries against that signed execution state on each path. Reading the entry for the child timestamp `1798754796` identifies a **parent root**. It does not tell us the parent's slot. The first entry's nominal slot label of 11,918,432 comes from subtracting one from the child's slot. Both the JavaScript reader and [Geth's beacon header implementation](parent.go) recomputed the parent root. The actual parent header hashes to `0x05ffca0f6075f086ce38a2f025599d70ab2f7c3dfa6f675afdb489a10a16dbda` and encodes **11,918,431**. The entry at index two also matches the previously verified 11,918,368 root. The API child header serves as a cross-check only.

This diagnostic [recomputes the result](gap.mjs) from the earlier receipt and public files. It cannot be used as a current check. The nominal row is unusable as an occupied boundary, and the later signed state cannot replace the preselected slot. These reads never requested a name, account, private checkpoint or participant record. Public services could see the collection machine's address and timing.

## What a reviewer can reproduce

Use the [disconnected setup](../../REVIEW.md#reproduce) with the pinned dependencies. From this directory, run

```sh
export GOPROXY=off GOTOOLCHAIN=local GOWORK=off CGO_ENABLED=0
node replay.mjs first
node --test --test-concurrency=1 ../arrival.test.mjs
```

The [first command](replay.mjs) pins the public inputs, rechecks the older receipt and verifies the two committee changes and both signed paths before comparing the result with the recorded measurement. Expect `HISTORICAL_ONLY`, a null observation time, execution block 12451551, `unconfirmedLaterSlot: 11918432` and zero outside confirmations. No files from the earlier `entry-crossing/` or `common-window/` examples are needed. These commands use public data alone. No earlier file or private origin can be established by reading this repository.

Run the following separately. Its expected result is exit 2, an empty standard output and a message that no later packets were saved.

```sh
node replay.mjs result
```

This only checks the surviving stop record. It cannot replay unsaved data, renew the deadline or turn the incomplete return into a successful one.

To examine the later history separately, run

```sh
node gap.mjs
```

Expect `POST_CUTOFF_HISTORICAL_ONLY`, `selectedSlotOccupied: false`, `parentSlot: 11918431`, `originalOutcome: INCOMPLETE` and a null original reason. This check runs separately from the main test count. On a disposable offline copy we removed each of the three diagnostic files in turn, appended one space to each original file in turn, and requested `node gap.mjs current`. All seven controls returned exit 2 with no data on standard output. The file changes test the pinned bytes only.

We also ran the following check against the two public header pairs in memory. Geth accepted the two unchanged parent links and refused all twelve individual changes. This isolates header parsing from proof verification. Only `node gap.mjs` binds the row to the signed state.

```sh
python3 -I -B - <<'PY'
from pathlib import Path
from subprocess import run
from copy import deepcopy
import json
pairs=json.loads(Path('after-cutoff.json').read_bytes())['rows']
def check(pair,modify=None):
    sample=dict(row=dict(slot=11918432,root=pair['parent']['data']['root']),child=pair['child']['data']['header']['message'],parent=pair['parent']['data']['header']['message'])
    if modify is not None:modify(sample)
    script=str(Path('parent.go').resolve())
    r=run(['go','run','-mod=readonly',script],capture_output=True,cwd='../../../onboard/chain/',input=json.dumps(sample).encode(),timeout=90)
    if modify is None:
        assert r.returncode==0 and json.loads(r.stdout)['parentSlot']==11918431
    else: assert r.returncode==1 and not r.stdout and r.stderr==b'exit status 2\n'
for pair in pairs:
    check(pair)
    for table,key,value in [('parent','slot','11918432'),('child','slot','11918434'),('row','slot',11918431),('row','root',pair['child']['data']['root']),('child','parent_root',pair['child']['data']['root']),('parent','state_root',pair['child']['data']['root'])]:
        check(deepcopy(pair),lambda s:s[table].update({key:value}))
print('Geth accepted two unchanged pairs and refused twelve changes.')
PY
```

## What stays open

The Windows public captures confirmed the original file hashes on readback. Directory durability was unavailable. A returning reader must already trust the earlier receipt. A newcomer still needs an independently authenticated starting point. No separate custodian, witness, loss of the builder or recovery of a funded username was demonstrated. Public deployment remains blocked.
