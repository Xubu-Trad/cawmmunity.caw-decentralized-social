# R-02 · Recover the two missing Sepolia history words

[ahdmesh’s R-02 identifiers](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7753237921) made it possible to repeat the exact lookup. **PASS_WITHIN_SCOPE for this historical dependency.** Both public endpoints supplied the two words in this run. The earlier unsuccessful requests remain part of the record. This does not complete anyone else's rehearsal.

| Item | Expected value |
|---|---|
| Later observer | Slot 11,800,224 · execution block 12,342,693 |
| Intervening block | 12,334,502 · `0x01b685aaae4fc7fb90151087a71a7029e1a896064765d2d05ed5506ef58b3954` |
| State root | `0xdd24a686197fefbf40f610315673851b670b6bdb1d3f4fc6959c48d5283e2f2a` |
| History index 4,679 | Child 12,332,134 · `0xdf4f958e02c16f725b4e93ded28ac8223f286341b9ad95af0a64a18f2057dc55` |
| History index 4,740 | Target 12,332,195 · `0xdc1cbfea6d8a45809ba775d0f6f3180018ff1d74c60212f1095e7b0caf3c0ef5` |
| Child's parent beacon root | Slot 11,789,184 · `0xf3ffa3af8a7e4df558483a663ecb48b7fc970ddb3c0f8a012dc969a902633daf` |
| Original update | Signature slot 11,789,313 · 495 of 512 participants · finalized slot 11,789,248 |

## Repeat offline

Use Node 24.20.0, Go 1.27.5 and the [parent dependency setup](../README.md). The main test accepts no live RPC data. The secondary verifier uses the existing Geth module and takes its inputs from the same files.

~~~sh
r=release/sepolia/replay
d="$r/checkpoint-cases/r02"
(cd "$d/fixtures" && sha256sum -c SHA256SUMS)
node --test "$d/proof.test.mjs"
node "$d/proof.mjs" links
(cd "$r/geth" && GOWORK=off GOPROXY=off GOTOOLCHAIN=local go run -mod=readonly ../checkpoint-cases/r02/trie.go)
~~~

The first run relies on the pinned later observer. With the separately obtained batches described in [the longer procedure](../README.md), verify the comparison back to Geth's historical starting root. The long check replays 338 rotations through the later slot of 11,801,184 and links the observer and the target. Keep the two starting assumptions distinct.

~~~sh
sums="$PWD/$r/checkpoint-cases/periods.sha256"
(cd "$periods" && sha256sum -c "$sums")
node "$d/proof.mjs" signed "$periods"
~~~

The JavaScript run checks the account, trie paths, adjacent execution headers, bootstrap committee and original BLS update. Its 17 negative cases include a missing response, an incorrect branch, substituted data, changed header, wrong observation clock and invalid signature. Go Ethereum rehashes the middle header, checks the history account code and storage root, then verifies both storage paths in each response. The Go check rejects another header, duplicate key, substituted value and shortened proof for both providers. It does not re-execute a block or select a checkpoint.

## Carry this checkpoint through execution and recovery

[The replay](recover.mjs) uses both middle-block responses as a check on that one shared path. It takes the first verified proof in the configured order to reconstruct the block. It does not vote on results or switch to a different trust rule. The replay needs the original signed update, aligned committee batches, a matching execution witness and the historical Geth assumption. [The receipt and account instructions](../../accounts/README.md) describe the tools. Build the locked Geth reader, Ethrex host and EELS 21.0.7 with CPython 3.12. Provide the absolute paths in `CAW_ETHREX`, `CAW_EELS_SOURCE` and `CAW_EELS_PYTHON`. Pin your independently built Ethrex binary and record its digest separately. The binary digest in [the recorded output](recovered.json) belongs to this particular build.

~~~sh
export CAW_ETHREX_SHA256=$(sha256sum "$CAW_ETHREX" | cut -d' ' -f1)
node --test --test-concurrency=1 "$d"/*.test.mjs "$d"/../verify.test.mjs
node "$d/recover.mjs" "$periods" "$CAW_ONBOARD_INPUTS/stateless/12332195.ssz" > "$work/r02-replayed.json"
~~~

Use a new output file. Check the return status before reading the JSON. The SSZ SHA-256 must be `12ee99a151bb96ca27ecf26e8e7959a1daa717cb1c83fb233f2576f62956ed73`. To reproduce without archived answers, [recover.mjs](recover.mjs) does the following.

1. Repeat the longer signed check above. Reuse those very same inputs to enroll the later observer in observation mode. Check its execution header. Create a new temporary directory and reconstruct block 12,332,195 there.
2. Check the execution with Geth, Ethrex and EELS. Compare the ordered bytes of **105 consensus receipts** with Geth and EELS. **101 succeeded, 4 reverted, 285 logs**. Ethrex does not provide the second receipt comparison.
3. Start recovery with an absent archive. The first result must be `INCOMPLETE`. The second source is the locally reconstructed archive. Check the observer fingerprint, execution history and transcript.
4. Verify the parent header against the authenticated child. Repeat the beacon contract reads from the witness in EELS. Compare one account proof before and one after, with four storage values in total. Only then check regression digests for this sample.

| Comparison | SHA-256 |
|---|---|
| Ordered receipts | `7999b7ba5ddf5ec2dfd6498066ae2822de094a6a8291e615b5cf9f4aeaff5af4` |
| Reconstructed reads | `b18d3d75d1eb222e8a056ac76c1651b97ff1faa91a59b2d9bb35fdbf8ed1dafd` |
| Ordered before and after answers | `eebaa76ec31aadd6c019b57541a095a0086db7b5da47e8db232617984b6a187e` |

[Regression tests](recover.test.mjs) include altered or incomplete summaries. They check reported invariants. The historical replay itself is a separate command and must be run to claim execution. A matching JSON file on its own proves no computation. This one case covers a beacon contract on historical Sepolia. The witness, batches and signed update were locally retained. The two directories are under one operator. No independent archive, new trust root, CAW contract state, asset recovery, signing or deployment is established here.

## Repeat the lookup on another archive

On 15 December 2026 in New York, queries to `https://sepolia.rpc.thirdweb.com` and `https://rpc.sepolia.ethpandaops.io` returned Ethereum Sepolia chain ID `0xaa36a7` and the two proof objects. Use a public read-only endpoint of your own choosing. Request the exact block by hash and both 32-byte keys. The query has no wallet or account credentials.

~~~json
{
  "jsonrpc": "2.0",
  "id": 1,
  "method": "eth_getProof",
  "params": [
    "0x0000f90827f1c53a10cb7a02335b175320002935",
    [
      "0x0000000000000000000000000000000000000000000000000000000000001247",
      "0x0000000000000000000000000000000000000000000000000000000000001284"
    ],
    {"blockHash":"0x01b685aaae4fc7fb90151087a71a7029e1a896064765d2d05ed5506ef58b3954","requireCanonical":true}
  ]
}
~~~

Preserve your original output separately. To check a third sample, put only the successful `result` object in a new local JSON file and supply it to the existing verifier as the second response. Leave all prior files intact. This comparison alone cannot establish endpoint independence.

~~~sh
node --input-type=module - "$d" "$sample" <<'JS'
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const [d,file]=process.argv.slice(2);
const {inputs,check}=await import(pathToFileURL(resolve(d,'proof.mjs')));
const {decode}=await import(pathToFileURL(resolve(d,'../../independent/anchor.mjs')));
const {snapshot}=await import(pathToFileURL(resolve(d,'../../independent/acquire.mjs')));
const value=inputs();
value.pairs[1]=decode(snapshot(file));
console.log(await check(value));
JS
~~~

## Provenance and limits

- The two [proof responses](fixtures/) contain the same decoded fields in different JSON field order. Each is verified separately. The block and slot equations matter even when a provider claims the block is canonical. See [EIP-2935](https://eips.ethereum.org/EIPS/eip-2935), [EIP-4788](https://eips.ethereum.org/EIPS/eip-4788) and [EIP-1186](https://eips.ethereum.org/EIPS/eip-1186).
- The two paths **share** the later bootstrap, the first proof and the two upper headers in [the original 11,800,224 sample](../fixtures/11800224.json). Fresh Lodestar and Thirdweb results matched those decoded fields. The additional child and intervening parent headers came from Thirdweb. The earlier bootstrap came from the ChainSafe Lodestar Sepolia light-client endpoint at the recovered root.
- The [target update](../../sepolia-tip.json) is evaluated at the recorded observation time. The historical header, committee and signature evidence says nothing about the current head, public CAW balances, authorization to sign, ongoing archive retention or the independence of the operators. No new deployment or trust root is introduced.

For a useful independent report, include the block hash, storage indices, result or first failed check, and how you chose the checkpoint and archive. Omit private endpoints and wallet information.
