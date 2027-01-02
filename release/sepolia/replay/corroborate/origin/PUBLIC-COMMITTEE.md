# Can I follow a reported root without the builder's archive?

**27 December 2026 · public Sepolia reads only.** The observer can obtain the two earlier light-client bootstraps, intervening committees, a new signed point and execution header through ordinary public reads. No saved builder checkpoint, contract call, private key, account search, transaction or CAW archive enters the live collector. A match is relative to the roots the observer supplied.

**What remains open.** The [two old values](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7900929267) were reported publicly by WD-27. The comment appeared 7,494 seconds after the earlier slot. It cannot authenticate a current starting root. A new observer needs a recent finalized point recognized independently, a clock bound chosen before the exercise, documented origins and custody, and an independent review. No operator independence, complete block history, outside clock or weak subjectivity is inferred here. The [independent funded return](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) remains a separate first requirement.

## What failed and what we could still verify

* A request for the older beacon history contract proofs at the execution hashes committed at slots 11840320 and 11840384 exceeded both providers' available history. Tenderly returned −32099 and PublicNode returned 4444. No historical storage or ancestry result is claimed from those requests.
* Two fresh downloads at about 06:06 UTC of the reported bootstraps and public updates from periods 1445–1450 agreed on their values. JSON field order differed. Both older roots commit to the same outgoing and incoming committees. Each path carried the keys forward through five changes and independently verified the saved signed tip at 11884544, block 12421117. The next update derived committee 1451. At this point no signature from period 1451 had been checked. This was historical comparison by one observer.
* A separate live attempt against slot 11884768 stopped at the signature time check. Follow-up samples from PublicNode were 10 and 9 seconds past their indicated signing slots. The declared error was 15 seconds. We retained the refusal. A fresh full-period comparison requires its own selection and files.
* The [earlier two-point check](OUTSIDE-RETURN.md) now also compares its announcement with the slot inside the signed attested header. The lead was 103 seconds after uncertainty. The 115-second value refers to the reported signature slot. Neither measures the actual moment a signer acted.

## Why an earlier update cannot choose the committee

The two earlier roots come from outside both downloads. For each, the reader proves the current roster and the parent execution hash against the selected beacon header. Under [Gloas light-client rules](https://ethereum.github.io/consensus-specs/specs/gloas/light-client/sync-protocol/) the current committee is at index 2945. Its second branch element is node 1473. The children of that node are the next committee at 2946 and the [latest block hash](https://ethereum.github.io/consensus-specs/specs/gloas/beacon-chain/#beaconstate) at 2947. The block body's parent execution hash has a separate proof at 2856. This comparison applies only to the supported Sepolia fork.

The reader hashes all 512 next keys in order plus the aggregate key. Together with the proved execution hash this must reproduce node 1473 at **each** retained root. The update from before the first held slot supplies only a candidate. Its occupied period boundary must independently reopen with the same current and next rosters. The old direct reader still refuses to use a transition earlier than its bootstrap. No shared origin for these observations should be counted twice.

The [offline check](public-committee.mjs) verifies every committee transition and the terminal header, execution hash, number and state root. It reopens the target bootstrap and compares its keys with the carried roster. Both routes must agree on every intermediate finalized slot and root, each successor and the same end. Distinct valid signatures for one checkpoint are recorded separately. This constrains the chain of committees and the signed endpoints. It does not verify all intervening transactions, receipts or individual parent links. For the two shorter history links use the [separate history check](OUTSIDE-RETURN.md).

## Run the controls offline

Use the pinned dependencies in [Review setup](../REVIEW.md), an inspected checkout and Node 24.20.0. From the repository root, after dependencies are present, use the following commands. The tests require no network, Go toolchain, local node or external service.

~~~sh
cd release/sepolia/replay/corroborate/origin
node --test --test-isolation=none --test-concurrency=1 outside-return.test.mjs public-committee.test.mjs
~~~

On 27 December with Windows Node 24.22.3 the two files passed **29/29** checks (14 and 15). The run used Node's permission controls with filesystem reads limited to the checkout and no network. This is a local result. The older 220 checks at a different revision are a separate review.

The [controls](public-committee.test.mjs) reuse the earlier signed updates. Only [the later reported bootstrap](public-committee/peer-later.json) and the [reopened end](public-committee/target.json) are additional data. Fixture times model the comparison window for the tests. They cannot establish a fresh reading. Look for refusals on changing either earlier root, the execution hash, the clock policy, committee order, aggregate key, finalized point, execution state or either submitted path.

## New observation without the builder's store

Do this only for public Sepolia chain data. Keep your own observations private if necessary. The [collector](collect-committee.mjs) contacts PublicNode for beacon and execution data, and Lodestar with Tenderly separately. Each service can see your connection and public query. A shared backend, operator, DNS or trust store is possible. Record those dependencies. The offline comparison cannot prove that a file came from any particular service.

1. Obtain two earlier recognized roots in one period, their slots, the execution hash committed by the second and the time you got them. Keep these values and records outside the histories being tested. The following example uses WD-27's dated **public comparison values only**. The earlier full update must finalize the first occupied slot of that period and precede both held slots. The new target must be one through eight periods later.
2. Select a clock uncertainty of 1–60 whole seconds before reading any new data. Choose either `finality` for the latest signed update or `period` for the best full update of the target period. The latter must finalize exactly your selected point and prove the following roster as well. A failed attempt does not change methods. Record it first. Never backdate a reading or shrink an error bound to pass.
3. Use an independently synchronized Sepolia consensus client to obtain the actual finalized **slot**, exact root and observation time in UTC seconds. Check its history and optimistic status yourself. Reject missing slots or disagreement. For a public control only, `node collect-committee.mjs --public-example` reads the selected checkpoint from ethPandaOps using HTTPS with a pinned server key. Record the origin as shared when applicable. A public example is not an authenticated local observation.
4. Preserve your selection, origin, uncertainty, method and receipt separately before asking for either history. The two time ranges must be disjoint. With 15 seconds of error the earliest start is 31 seconds after selection. Require completion strictly before the chosen slot's time plus 1,800 seconds minus the uncertainty. A changed head, overlapping signature time, missing proof or discrepancy stops this trial.
5. Use a private empty work directory for two new paths. Do not automatically retry a refusal with another source, a different target or new bounds. Partial files are incomplete. Keep the selected arguments and two independently retained file digests for the offline check.

~~~bash
set -euo pipefail
umask 077
old=(15 11840320 0x199adaecfb34c93cdb2dd1be2f07166cdc7e1395be0b7df13a13212ea57a4ca1
     11840384 0x64272bad7a53d0f4c8389cd60d1b95e52341de9f1fe4ca8b888b4f648bff5305
     0x6c132d9c5f347e911df11205c9f128a7b7db2f872ec0f878d4ee5e27fe82e7b7 1797824934)
# Define METHOD, SLOT, ROOT, SEEN and a private, empty OUT before the run.
args=("${old[@]}" "$SLOT" "$ROOT" "$SEEN" "$OUT/publicnode.json" "$OUT/lodestar.json")
node collect-committee.mjs --public-read-only "$METHOD" "${args[@]}"
sha256sum "$OUT/publicnode.json" "$OUT/lodestar.json"
# Disconnect. Verify your original arguments and both file hashes separately.
node public-committee.mjs current "${args[@]}"
node public-committee.mjs historical "${args[@]}"
~~~

The selection checksum protects against mixed inputs. It cannot authenticate the observer or the service. Keep the originals. A historical comparison always carries a null check time. Once expired the current check returns exit 2. Neither can enable a release.

Please report the UTC interval, revision, origins, prior trust assumptions, clock margin, committee numbers, public heights, first disagreement or missing input and any shared dependencies in [#115](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115). Leave private fingerprints, addresses, endpoints and account data out.
