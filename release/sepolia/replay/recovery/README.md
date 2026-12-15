# Find a receipt without the sponsor's transaction hash

**PREPARATION · Historical Ethereum Sepolia evidence · Public CAW transactions NOT_RUN**

A lost response leaves two questions. Did the network include the signed call? If so, what did it do? This command looks up a candidate locally and reruns the [light client and Geth replay](../FINALIZED.md) before reporting the result. It can use another complete archive if the first is missing or invalid. No wallet, sponsor journal, hosted index or saved verification report is required.

| What you have | What the reader can establish |
| --- | --- |
| The original Ethereum signing hash and sender | The exact signed transaction, its position, sender, nonce, status and gas used in a supplied finalized block. A failed receipt can still consume gas. |
| A funded authorization digest, a separately pinned deployment and the required account proofs | Additional checks of the signed action, gas payer, username, ownership epoch, fee and account changes. This path has local component tests only. |
| A missing receipt, untrusted root, pruned witness or unsupported call | **INCOMPLETE**. No account result. Do not automatically resend or sign a replacement. |

The search accepts one to four single-block captures in preference order. Each must stand on its own. The first verifiable match wins. For example, agreement between two copies cannot substitute for finality. This is a historical lookup, not a scan of every intervening block. The observer still needs a trusted starting beacon root. Neither the archive nor the capture clock establishes that trust or present-day freshness.

[Source manifest](manifest.json) · [Earlier local reader](../../continuity/README.md) · [Public control](sepolia.json) · [Optional Journal preview](../../../../sites/lantern/) · [Release requirements](../../review/stages.md)

## Check the review package

Use Linux with LF line endings, Node 24.20.0, Go 1.27.5 and the pinned Go module. Compare the reported revision and digest with the review request. Do not regenerate the inventories.

~~~sh
git rev-parse HEAD
r=release/sepolia/replay
a=$r/recovery
sha256sum "$a/manifest.json"
node "$a/package.mjs"
~~~

Follow [the funded candidate setup](../../README.md#reproduce-the-funded-candidate) for the three npm lockfiles and external verifier. Keep the checkout free of generated code changes. Go uses only the local module cache during verification.

~~~sh
export CGO_ENABLED=0 GOTOOLCHAIN=local GOWORK=off
(cd "$r/geth" && go mod download && go mod verify)
out=$(mktemp -d)
root=0xcb039f9f97e8da8b189d6640c936936c81e97c5d69f0adff6a3045664c646990
~~~

## Reproduce block 12,333,044

The example root is a historical assumption for this exercise. Verify a starting root separately before relying on any result. **acquire** requests the body and receipts from PublicNode and a witness from ethPandaOps. Providers can see the requested block and the connecting IP. No search selector is sent. If a provider has pruned the data, substitute a complete archived directory and run only **verify**.

~~~sh
node "$a/sample.mjs" acquire "$root" "$out/block"
node "$a/sample.mjs" verify "$root" "$out/block"
~~~

The saved bootstrap and two committee changes lead to slot 11,790,144 with 495 of 512 participants. Both lookups replay 117 transactions, 114 successful and 3 reverted. The control inputs were reconstructed from mined public transactions. They simulate retained pre-signing data. They do not establish an actual user's consent.

| Index | Locally computed receipt | Logs |
| --- | --- | --- |
| 0 | [Success](https://sepolia.etherscan.io/tx/0x4f701995e03b5762019b05662ce07846619d25a9938595c2488c545e9fc22d36) | 3 |
| 76 | [Reverted](https://sepolia.etherscan.io/tx/0x538f51362f656c282d32a89dfcc39a0e7febb61b3ef22d8142a97a1af3cf65c7) | 0 |

The original capture's file checksums document transport bytes. A second acquisition returned the same header proof, body and receipts, with 18 fewer state entries, two fewer code entries and no auxiliary keys array in its witness. Both replays reproduced the same execution and receipt roots. A different file hash requires rechecking. A matching file hash alone proves no chain claim.

## Search your own copies offline

Use a directory captured by [the finalized driver](../FINALIZED.md#use-a-fresh-checkpoint), containing `finality.json`, `block.json`, `receipts.json` and `witness.json`. Supply the saved selector through standard input. The Ethereum signing hash covers the unsigned transaction, including its fee fields and nonce. It is distinct from the hash after signing. The complete sender address is also mandatory.

~~~sh
node "$a/recover.mjs" "$root" "$out/block" <<'JSON'
{"kind":"transaction","sender":"0x09dcabb2c479312fa55dac128774c26ddafbae20","signingHash":"0xc59ab5d298866aaac86e0d7bc5cda0ebee76fc6c6e07564c6d48d12e34f087ac"}
JSON
~~~

To try a second copy, append its directory. The reader snapshots only the required files in a private temporary folder and discards it after the attempt. It derives the sender, unsigned signing hash and signed bytes using Geth, verifies Keccak, then requires a successful replay of the **whole block**, including unrelated receipts. It checks the selected transaction's index, block, sender and nonce again. Results preserve prior incomplete attempts. They never report a verified balance for a failed lookup.

For a future reviewed deployment, use `node "$a/recover.mjs" "$root" --deployment "$record" "$archive" < "$lookup"`. The lookup must contain only `kind` equal to `funded`, the saved authorization `digest` and the lowercase hex `deploymentSha256` of the independent record. Obtain that record through a separate review channel. A hash supplied by the archive operator is insufficient. Never import secret keys, recovery codes or unmined signed packets.

The additional `funded-reads.json` is a JSON array of ordered `{"request":[method,params],"response":result}` entries for the verifier's exact code, storage proof and username reads. It cannot instruct the reader to make network requests. A public producer and a real CAW deployment are still outstanding. The funded verifier requires a direct, successful type 0, 1 or 2 wallet call, exact event sequence and unambiguous account changes. Multiple relevant actions, receiver callbacks with extra events or explicit zero storage leaves are refused. A wrong wallet or changed recipient cannot be resolved by substituting a signed-looking report.

## Regression tests

Use Anvil 1.5.1 for the disposable funded test and the setup above. The original sample capture needs network access once. To reuse it offline, set `CAW_CAPTURE` to the existing block 12,332,195 directory including `storage.json` and omit the example command.

~~~sh
export CAW_CAPTURE="$out/original" CAW_STORAGE_FIXTURE=1
ok=0x8fb2d522842ac266882d5c2928ef05fafe9679f21158c8cfc27a9f588309b430
node "$r/replay-finalized.mjs" example "$CAW_CAPTURE" "$root" "$ok" --beacon
export CAW_RECOVERY_DATA="$out/data"
node release/sepolia/browser/adapter/artifacts.mjs "$verifier_dir" "$out/four.json"
node release/sepolia/browser/continuity/exercise.mjs "$out/four.json" "$CAW_RECOVERY_DATA"
node --test --test-concurrency=1 "$a"/*.test.mjs
node --test "$r/replay-finalized.test.mjs"
(cd "$r/geth" && go test -count=1 -mod=readonly .)
~~~

Report any skips. The funded tests use real disposable signed calls and **synthetic** canonical state tries. The unmodified Anvil transfer is a required rejection on the strict public path. No local exception is enabled. Those tests cannot demonstrate a public CAW transaction.

## Limits

The [parent limits](../FINALIZED.md#evidence-and-limits) still apply, including two committee changes, Amsterdam blocks and 4,096 transactions. Per archive the reader allows 1 MiB finality, 12 MiB body, 20 MiB receipts, 64 MiB witness and 1 MiB of optional funded reads (512 entries). The deployment record is capped at 32 KiB, funded signed bytes at 128 KiB, input at 1 KiB. Archive contents, signatures and lookup history can identify a person. Keep local copies private. These results grant no spending or deployment authority. Independent operators, public approval, full history and multi-action account attribution remain open.
