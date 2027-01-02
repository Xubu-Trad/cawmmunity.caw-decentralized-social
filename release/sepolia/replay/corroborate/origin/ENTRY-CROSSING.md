# Check a retained starting point through a committee change

[Input reader](entry-crossing.mjs) · [Offline example](entry-crossing.example.mjs) · [Expected result](entry-crossing/retained.json) · [Tests](entry-crossing.test.mjs) · [Independent observation request](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8125297536)

**The starting point still needs outside authentication.** Two operators can now check whether a replacement archive agrees with records they kept before the archive comparison. They can carry that decision past a change of sync committee and reject a conflicting return. The reader cannot identify an operator, prove a timestamp or tell who actually controlled a node. Even a timely result supplies zero additional independent confirmations. Keep deployment blocked.

## 28 December · return through a second change

The [extended offline example](entry-crossing/continued.mjs) retains the first result and checks the next leg without switching its starting history. At slot 11,887,936 the reader already holds a root and a bootstrap for the same execution block. It must validate that link before advancing. The return crosses into period 1452, from slot 11,894,624 to **11,894,784**. The retained path and both downloaded histories agree on execution block **12,430,684**, the block hash and the state root. The latter two histories traverse seven committee changes in total. The return update has 480 participants.

The [file commitment](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8154489853) preceded the boundary. The [return report](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115#issuecomment-8155391564) appeared before expiry. The [public record check](entry-crossing/public-order.md) explains what can be reproduced and why GitHub time, the clock allowance and a fictional two-station example do not authenticate a fresh starting point.

| UTC on 28 December | Observed result on this machine |
|---|---|
| 15:35:27 | The [recorded comparison](entry-crossing/comparison.json) passed with 546 seconds remaining under the stricter deadline. |
| 15:44:38–39 | The retained and combined commands both exited 2 after their 15:44:33 cutoff. The later downloads alone would have had until 15:46:33. |
| 15:46:40–41 | All three current-use commands exited 2. Historical replay reproduced the same root and execution result without a current-use claim. |

The times above report the original run. Run the offline example with the actual clock. Do not turn it back to reproduce a successful current-use result. An offline reader can compare all the retained bytes, commitments, expiry arithmetic and refusal cases. The reader cannot prove when this machine ran.

The [packet reconstruction](entry-crossing/retained-change.mjs) reuses unchanged steps. The two providers returned the same execution fields in different JSON orders. Preserve both encodings and check each reconstructed download against its own published SHA-256. Treat an ordering change as a byte mismatch even when the fields still agree.

The complete comparison suite passed **289 tests in 51 files** on Node 24.20.0 with only loopback available. A first run from a partial checkout failed to load dependencies and historical input files. The repeat used the pinned files, lockfile-matched JavaScript packages and offline Go dependencies. From `release/sepolia/replay/corroborate`, run `node --test --test-concurrency=1 *.test.mjs origin/*.test.mjs origin/entry-crossing/*.test.mjs`. These checks repeat public history. They add zero independent observations.

## What the example demonstrates

The example reads original public Sepolia proofs. It invents two operator records, their control labels and the time a witness received a checksum. Both labels reuse one execution proof. The example uses no funded account, name or wallet.

| Check | Result on the retained bytes |
| --- | --- |
| First comparison | Finalized slot **11,880,512**, execution block **12,417,300**. Both consensus readers verify the signed update at slot 11,880,578. |
| Time | The proof was observed 902 seconds after its finalized slot. The recorded signature precedes observation by 110 seconds. The example puts a receipt halfway through the 120-second gap before the matching archive record. With 15 seconds of uncertainty at each end that leaves 30 seconds on each side. |
| Common stop | The first matched archive entry contains the **same** signed update. It provides no new vote. The next retained stop at 11,880,544 is required. |
| Continuity | Five changes in the retained path, then signed heads at 11,884,512 and 11,884,544. The latter is the exact parent reference checked again before the change. |
| Sixth change | The outgoing observation at 11,886,496 and the two full downloads agree at **11,886,592**, execution block **12,423,025**. The reader compares the beacon root and slot, execution block hash, height and state root. |
| Scope | Historical only. The public comparison from 27 December expired. Its file hashes and the fictional operator declarations cannot start a current run. |

## Reproduce offline

Start from a fresh, reviewed checkout. Prepare the locked JavaScript and Go dependencies in [the review instructions](../REVIEW.md). Use a Linux guest, Node 24 and the documented Go toolchain. Keep ordinary evidence separate. This example creates only uniquely named temporary copies of the **public** test data and removes its own copies on exit. Run it in a private scratch environment.

~~~bash
set -euo pipefail
umask 077
cd release/sepolia/replay/corroborate
unshare -rn bash -ec '
  ip link set lo up
  export GOTOOLCHAIN=local GOWORK=off GOPROXY=off CGO_ENABLED=0 GOFLAGS=""
  node origin/entry-crossing.example.mjs
  node origin/entry-crossing/continued.mjs
  node origin/entry-crossing/order.mjs
  node --test --test-concurrency=1 origin/entry-proof.test.mjs origin/crossing.test.mjs origin/entry-crossing.test.mjs origin/entry-crossing/*.test.mjs
'
~~~

The [new tests](entry-crossing.test.mjs) compare the recomputed report to the [retained result](entry-crossing/retained.json). The verifier itself uses only the original records and separate inputs. The three files together ran 30 checks. The complete set under `../*.test.mjs` and `*.test.mjs` ran 273 checks, including these 30. The [earlier 266 checks reproduced by WD-27](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116#issuecomment-8125073494) cover `3a0e9a96`, before the seven new cases. Independent reproduction of this change is still open. Count these as software checks only.

## What each person holds before a real comparison

1. **Operators A and B** choose their own recognized origins and independently operated local execution and consensus nodes. Follow [Local entry](LOCAL-ENTRY.md) for the control record, the two raw observations, the reservation and the later signed proof. Confirm the identities and bootstrap sources privately before collecting. Disclose shared infrastructure, services, bootstrap history and administration. Reject shared control, including the original builder or the source of the replacement history. Opaque labels are declarations. Inventing a second label supplies no independence.
2. **A separate recipient** keeps the checksum of those five files, the fixed clock error, the order of receipt and a time under their own control. They authenticate who supplied it outside the archive. They must see the receipt before the matching archive observation. The code checks the supplied timing, not the recipient's honesty. Keep private paths, records and their checksums off public threads.
3. **A returning holder** retains the earlier peer selection, the history and proofs for each stop, and expectations for the last stop. Use the [retained comparison](HELD-CONTINUITY.md) and [rotation example](rotation-example.sh) for the order. There must be at least one checked, storage-backed successor to the earlier match. Preserve any declared gaps. This does not demonstrate the availability of every block.
4. **Before each rotation**, keep one prior signed observation or an ordered pair linking the preceding end to a later point in the same period. Retain the independent record of its announcement, the prior bootstrap, the first sample and period proof before the change. Use the [crossing procedure](CROSSING.md) to select the first slot of the next period and retain the two full responses after the separate selection. A missed first slot ends this attempt. Do not choose a later slot to make it pass.
5. **For a current result**, A and B must repeat the outside observation under the same control policy for the final target. Renew both station records, reservation and proof. The separate recipient holds a second checksum before the target observation. Check the entire return before the earliest applicable expiry. If the observation window is too short, record that and stop. A now-expired proof cannot become fresh by processing it again.

## Reader arguments

Use Bash arrays with absolute paths of your own choosing. Never load an argument list or shell file from an archive. The offline command reads only caller-selected files. It has no discovery or repair step. Use a dedicated offline machine and keep command arguments, logs and history private. The command does not submit an account query.

Each of `early` and `fresh` is the ten-value `files` array from [Local entry](LOCAL-ENTRY.md), alternating file paths and independently held SHA-256 values in this order. Policy, A, B, reservation, signed proof. Set `E` in advance to the maximum clock uncertainty in whole seconds from 1 through 60. Never reduce it to rescue a sample.

~~~bash
# Run from release/sepolia/replay/corroborate/origin after disconnecting.
unshare -rn node entry-crossing.mjs mark "$E" "${early[@]}"
# At the later observation repeat with the five return files.
unshare -rn node entry-crossing.mjs mark "$E" "${fresh[@]}"
~~~

Each mark is computed from the ordered file hashes, network, schema and error bound after checking both raw operator histories and signed evidence. The recipient must supply the earlier and later marks and UTC receipt seconds from their own records. Merely reading receipt times from a file obtained during recovery cannot establish when it existed. The time check on both sides of each receipt is strict. A proof at second 1000 with error 15 needs a receipt no earlier than 1031. A receipt at 1031 needs the matched observation at 1062 or later.

~~~bash
# The earlier array starts with the peer path. The later array contains
# triples of directory, checkpoint hash and storage hash or declared gap.
trace=(earlier "${earlier[@]}" later "${later[@]}" until "$HELD_SLOT" "$HELD_ROOT")

# Use choice, receipts and files from CROSSING.md. files[1] is the
# retained sample reached from BASE_BOOTSTRAP. MID_SHA256 pins that file.
# MID_PUBLICATION is the recipient's time for the first announced sample.
case "${MID_KIND:?choose single or pair}" in
  single)
    leg=(single "$MID_PUBLICATION" "$BASE_BOOTSTRAP" "$MID_SHA256"
         "${choice[@]}" "${receipts[@]}" "${files[@]}") ;;
  pair)
    # FIRST_MID precedes files[1]. Both must precede the crossing.
    leg=(pair "$MID_PUBLICATION" "$BASE_BOOTSTRAP" "$MID_SHA256"
         "$FIRST_MID" "$FIRST_MID_BOOTSTRAP" "$FIRST_MID_SHA256"
         "${choice[@]}" "${receipts[@]}" "${files[@]}") ;;
  *) echo "Unrecognized intermediate observation" >&2; exit 2 ;;
esac

# For a retained path the earlier receipt and trace are sufficient.
unshare -rn node entry-crossing.mjs historical "$E" "$EARLY_MARK" "$EARLY_TIME" \
  "${early[@]}" -- "${trace[@]}" -- "${leg[@]}"
~~~

For a current check, use the second outside receipt and the original policy and four new files. Both operators must still be within the time limit when the full check finishes.

~~~bash
unshare -rn node entry-crossing.mjs current "$E" "$EARLY_MARK" "$EARLY_TIME" \
  "${early[@]}" "$RETURN_MARK" "$RETURN_TIME" "${fresh[@]}" -- "${trace[@]}" -- "${leg[@]}"
~~~

Use one `--` before the retained trace and one before each following group. Supply one to four adjacent groups in order, within the existing limit of eight total committee changes. All groups retain the original external choice through `KNOWN_AT`. Each requires its own next period and its own prior, first and two downloaded file hashes. A timely return still requires a fresh local pair. A historical check omits the second receipt entirely.

A rejected command exits 2. Record the first missing fact, timing conflict, unavailable proof, overlap or disagreement. Report the reader revision, mode, uncertainty, declared sources and shared dependencies, age, linked periods and result. Keep an objection even if another reader succeeds. An independent operator must still establish the origin, actual custody and chronology. No signing, financial operation, public chain deployment or release follows from this comparison.
