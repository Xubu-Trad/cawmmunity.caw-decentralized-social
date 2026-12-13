# Sepolia light-client finality · 13 December 2026

The [verifier](finality.mjs) checks a finalized beacon header **relative to a supplied checkpoint**. It runs separately from the website's two-provider comparison. Neither can activate the release.

## Reproduce the public evidence offline

Use Node 24.20.0 with the locked console dependencies. The BLS implementation is the console lockfile's `@noble/curves` 1.2.0. No Ethereum wallet, key or transaction is involved.

~~~sh
npm ci --prefix integration/local-console --ignore-scripts
o=release/sepolia/observer
node "$o/verify-finality.mjs" --sample
node --test "$o/finality.test.mjs"
~~~

The [sample](finality.json) contains the bootstrap and update from Lodestar and the corresponding PublicNode execution header, without transaction or withdrawal lists. It uses a fixed historical clock (1797194800). Its starting point was the [PublicNode beacon header at slot 11788288](https://ethereum-sepolia-beacon-api.publicnode.com/eth/v1/beacon/headers/11788288), root `0x9f43aa96c6e04cfb51cf5292de6d0ffd82d3b0bb7728504713cbc55bbabd6210`. That source is a trust assumption for this experiment. Bundling the root with the code makes the sample reproducible. It cannot establish the root's authority.

| Checked value | Result |
| --- | --- |
| Signature slot / attested slot | 11788417 / 11788416 |
| Committee positions signing | 495 of 512 |
| Finalized beacon slot | 11788352 |
| Beacon root | `0xcedff3467358d5aa1aab8fe670c871bf1a55d6893dfacc3b01ffbe81848b66fa` |
| Parent execution block | 12331340, slot 11788351 |
| Execution hash | `0x99619a4dd3aee3773a2c047cc04038365737ebcbbeee52123399c8db4df2df9f` |

## Check a fresh update

Obtain a recent finalized Sepolia **beacon block root** from a source you independently trust, such as your own synced consensus node. It must precede the update's finalized slot within the same 8192-slot committee period. Use a new trusted root after a committee change. Do not take the first root from the server supplying the proof.

~~~sh
node release/sepolia/observer/verify-finality.mjs --live "$SEPOLIA_TRUSTED_BEACON_ROOT"
~~~

This opt-in request discloses the checkpoint to `lodestar-sepolia.chainsafe.io` and the reported execution hash to `ethereum-sepolia-rpc.publicnode.com`. Both see the network address. A server may lack a retained bootstrap. Failure returns a nonzero status. There is no fallback to an unverified head.

Following the [Gloas light-client layout](https://github.com/ethereum/consensus-specs/blob/master/specs/gloas/light-client/sync-protocol.md) and [sync committee rules](https://github.com/ethereum/consensus-specs/blob/master/specs/altair/light-client/sync-protocol.md), the reader reconstructs SSZ header and committee roots, checks the committee against the starting state, verifies participation of at least two thirds and the aggregate BLS signature over the attested header in the Sepolia domain, then checks the finalized root against that signed state. The signed bid commits to a **parent** execution hash. The reader reconstructs that execution header with RLP and Keccak. It rejects future signature slots and finalized headers over one hour old relative to the supplied clock.

This is a single-period Gloas check. It does not track committee rotation, select a weak-subjectivity anchor, run full fork choice, replay execution, prove contract state or authenticate a deployment record. Public release remains blocked.

## Independent funded-account review

[ahdmesh](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7674550856) and [WD-27](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7676567440) each reported **PASS_WITHIN_SCOPE** on `bcc12d85`. They independently ran the publisher's local experiment. Each run had one operator controlling both nodes. ahdmesh separated the original run from a repeat with supplementary observations. WD-27 also passed the 42-name turnover case and reported the optional browser check **NOT RUN**. These reports cover the funded rehearsal only. Independent review of this light-client implementation is still open.
