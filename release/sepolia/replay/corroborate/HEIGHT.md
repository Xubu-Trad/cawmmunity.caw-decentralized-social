# From recent finality to the historical accounts

[Issue raised in the capacity review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/87#issuecomment-7776858899). Can a reader still find the historical state when they know a block **number**, without copying that block's hash or the earlier study's account file?

[The reader](by-height.mjs) takes a recent [separately selected checkpoint policy](README.md), a witness, a fingerprint held separately and an execution height. It first repeats the ancestry and two signature checks. Only the resulting execution parent can start the walk. Each step checks the complete header against its expected hash, then verifies the history contract, slot and Merkle proof under that state root. It advances at most four windows of 8,191 blocks. The final hash selects the four account proofs. The public payer comes from the pilot source. The proven nonce determines the other addresses, with no answer supplied by the archive. Both the JavaScript reader and Geth must agree on each account or absence.

## Result on December 16

The [paired result](reference-height/match.json) took the path from finalized slot **11,808,672** to execution parent **12,350,530** and then **12,342,872**. Both history services returned the same committed header under their different response encodings. The historical payer had 2.5 test ETH, nonce zero and empty code. All three projected accounts were absent. That is historical state only. No creation was run.

| Input | Observation |
| --- | --- |
| Bootstrap | WD-27's previously reported root at 11,800,064, still a caller trust assumption |
| Signature check | 470 participants and matching independent implementations, including 339 transitions from the client root |
| Header and history proof | One run through PublicNode, one through Tenderly |
| Four historical account proofs | ethPandaOps in both runs |
| Public results | 0 transactions, no wallet, no approved spend, no funded public deployment |

An earlier run at 11,808,608 worked through ethPandaOps. Using the earlier checkpoint later, PublicNode replied to the history proof request with RPC error 4444 and Tenderly did not return a usable proof. With a new checkpoint both history requests succeeded. This is evidence of availability at the tested times. We cannot tell from those errors alone what caused the failures. In the separate by-hash test both services also failed to provide the old account proof. Sharing the same account source leaves custody independence open. Neither a live TLS observation nor an independent starting point can be proven anew from a repository.

## Verify the retained pair offline

Use the [original environment and verified period inputs](README.md) and set `periods` to the resulting historical period directory. No original observer, application database, private endpoint or contract key is needed. The three digests here reproduce a historical example. The same repository supplying bytes and fingerprints cannot independently authenticate its own currency or origin.

~~~sh
a=release/sepolia/replay/corroborate
f="$a/reference-height"
pin=f337a9fdf51ee43f36d8bd2ac0af4902000daa113055a22677d74e159cac42e6
first=a7f937649f85fc9a52697c140892db202c5d72b2ef64c38cd3fd285e1ef44da7
second=710f3b559fb6d02583efc14ef46be90c7a33f8bef7b42e2a5e7c8f047ffb673c
out=$(mktemp -d)
node "$a/pair.mjs" "$a/source.json" "$periods" "$f" "$pin" 12342872 "$f/publicnode.json" "$first" "$f/tenderly.json" "$second" > "$out/pair.json"
cmp "$out/pair.json" "$f/match.json"
node "$a/height-cases.mjs" "$a/source.json" "$periods" "$f" "$pin" 12342872 "$f/publicnode.json" "$first" > "$out/refusals.json"
cmp "$out/refusals.json" "$f/negative.json"
~~~

The original passed before and after all 25 changed inputs. Cases include reordered, extra and omitted data, a changed block answer, state root, projection and supplied authorization flag. Two different encodings alone cannot prove the existence of two independent operators.

## Collect a new sample

Choose and authenticate `policy` yourself. Use the live command in the parent guide to obtain a **fresh** observation in `tip` and retain its fingerprint as `newpin`. Only a fresh observation can be used for acquisition. Run the history reader promptly, as providers can stop serving older state. Select a height within the covered Amsterdam range. The two provider arguments are the header/history service and the account service respectively.

~~~sh
node "$a/by-height.mjs" --online "$policy" "$periods" "$tip" "$newpin" 12342872 "$out/fresh.json" publicnode panda
# Save the returned packetSha256 separately as packet. Disconnect before the next step.
node "$a/by-height.mjs" verify "$policy" "$periods" "$tip" "$newpin" 12342872 "$out/fresh.json" "$packet"
~~~

No automatic fallback substitutes stored proofs for unavailable ones. If two verified representations are byte-identical, verify each individually. The pair command specifically tests two distinct encodings. This work derives an execution hash independently of the historical study. It establishes neither current spending capacity nor funded username recovery on Sepolia. The [local funded trial](../block-range) has a separate genesis and separate trust assumptions.
