# Recheck the two reviewer checkpoints from a third observation

**Historical Sepolia only.** This comparison adds no authority, signing path, deployment or release decision. The [funded pilot](../../pilot/) and all older fixtures are unchanged. The scripts reconstruct evidence relative to stated pins. Neither an archive directory nor a comment can select a new trusted initial root.

[WD-27](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7733948123) reported slot 11,800,064. [ahdmesh](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7735233613) reported slot 11,800,224 and described a history proof that stopped early. I used their public points and the **fixed #82 terminal pair** of slot 11,771,904 and execution height 12,315,964. Their private inputs and independent choices of terminal pairs are outside this comparison. The first collection attempt for 11,800,064 stopped without a usable file. The next attempt with the same service succeeded. The reason for the first failure is unknown. A separate later candidate at 11,801,151 did not satisfy the slot boundary and was discarded.

## Evidence and interpretation

| Observation | Execution ancestor path, ending at the same child |
| --- | --- |
| 11,800,064 | 12,342,546 → 12,334,355 → 12,326,164 → 12,317,973 → 12,315,964 |
| 11,800,224 | 12,342,693 → 12,334,502 → 12,326,311 → 12,318,120 → 12,315,964 |
| 11,801,184 | 12,343,612 → 12,335,421 → 12,327,230 → 12,319,039 → 12,315,964 |

Each [history walk](../independent/anchor.mjs) checks the bootstrap and recomputes the execution header hashes, including the link to the next state. Each checks [EIP-2935](https://eips.ethereum.org/EIPS/eip-2935) storage paths for blocks 12,332,195 and 12,333,044. The later walk additionally proves both reviewers' execution parents. All walks end at the same child, which commits to `0xcb039f9f97e8da8b189d6640c936936c81e97c5d69f0adff6a3045664c646990`.

At execution block 12,343,612, each of two separately acquired [EIP-4788](https://eips.ethereum.org/EIPS/eip-4788) proofs independently checks four words under the same recomputed state root. Each earlier point has a child at exactly the next slot. Compare the child timestamp and the parent beacon root. A different timestamp using the same circular storage index fails. Both proof replies are required to reproduce **this comparison**. Their agreement grants no protocol authority. The endpoint files may encode identical underlying trie nodes.

The full check starts with the [locked Geth trust assumption](../onboard/history.mjs) at 9,032,384. Reconstruct all 338 rotations through signature slot 11,801,249, then require the finalized root at 11,801,184. Minimum observed participation was 365 of 512, with 499 in the final update. This establishes continuity relative to that historical root. An independently authenticated recent starting checkpoint, freshness, continuity during downtime, archive custody and a genuinely separate operator remain necessary for onboarding. The inputs are public chain data. No private keys, passwords or wallet connection are used.

## Repeat offline

Use a clean LF checkout, Node 24.20.0 and Go 1.27.5. Prepare the locked caches as in the [parent procedure](../onboard/README.md#repeat-the-public-controls). The small JSON inputs are public chain data. Their checksums fix this acquisition only. Executing the tests or the links command does **not** exercise the full BLS chain.

~~~sh
set -eu
umask 077
r=release/sepolia/replay
c=$r/checkpoint-cases
(cd "$c/fixtures" && sha256sum -c SHA256SUMS)
node --test "$c/verify.test.mjs"
node "$c/verify.mjs" links
~~~

The negative cases cover repeats of the same storage index, swapped roots, a repeated observation, a changed header, a missing response, partial storage proofs, a different address, damaged paths, a substituted bootstrap and missing committee history. All three paths must rehash. Refuse incomplete results.

For the signed check use a separately obtained directory of committee batches. The original comparison contains `base.json` and 34 numbered responses. To compare exact bytes use the following commands. `periods` is an absolute directory, `stateless` contains the two .ssz inputs, and `scratch` is an unused path in a private workspace.

~~~sh
sums="$PWD/$c/periods.sha256"
(cd "$periods" && sha256sum -c "$sums")
node "$c/verify.mjs" signed "$periods"
node "$c/rehearse.mjs" "$periods" "$stateless" "$scratch"
~~~

The last command is a separate replay exercise using the two digest-checked stateless inputs from [the existing publication](../independent/README.md#reproduce-from-a-separate-publication). It regenerates the older finality examples, enrolls the two observations in read-only mode, rebuilds four local archives, tries an absent copy first, and then checks the fresh local reconstruction. Comparing the two routes gives two unique blocks with 105 and 117 receipts. Four and three reverted, respectively. On 12,333,044 the historical sender and signing-hash lookups at indices 0 and 76 must find success and revert respectively. No transaction is re-sent. These historical examples do not demonstrate independent sponsor recovery or the existence of a funded CAW account on Sepolia.

## Optional fresh acquisition

The original beacon data came from the ChainSafe Lodestar Sepolia service. The historical execution walks used Thirdweb's public Sepolia endpoint. The two additional state responses came from ethPandaOps and Tenderly. None of these names proves separate operator control. Do not give a service private material. It can observe the caller's IP address, requested blocks and timings.

A new path must use an operator-chosen, authenticated recent beacon and execution pair. For a historical comparison only, use the [pinned examples](verify.mjs) with the [collector](../independent/anchor.mjs). This optional command fetches the committee evidence for the exact later example into a new directory.

~~~sh
node "$r/onboard/history.mjs" --online "$periods" "$c/fixtures/selection.json" \
  "$c/fixtures/11801184.json" https://lodestar-sepolia.chainsafe.io
~~~

The server can replace an update with a better one or lose earlier history. Keep a mismatch as a separate acquisition. Record the discrepancy and verify the consensus transitions before interpreting it. Never change the historical checksum list to fit a new provider response. For the raw state response use `eth_getProof` for the EIP-4788 contract at the latest **example block hash** with `requireCanonical` and exactly the four keys derived in [verify.mjs](verify.mjs). Use a separately operated node to check the same claims and report any missing data, including failed lookups.
