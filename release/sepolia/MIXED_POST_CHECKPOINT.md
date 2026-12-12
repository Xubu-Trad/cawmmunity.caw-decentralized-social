# Recheck a mixed-block publication after the local node stops

A separate isolated Anvil social run produced the [packet](mixed-post.local.json) and [expected values](mixed-post-pins.local.json). These files belong together. The earlier `social-local.json` describes another deployment with different addresses and hashes.

The offline check recovered the post by `inkfeath` at index 1 of three transactions in block 24. It followed 109 headers back from block 132, the block that reused a staking slot. The selected receipt showed 5,000 tCAW moving from the author to the pool. Two other accounts received 1,666.666666666666666666 and 3,333.333333333333333334 tCAW according to their weights of one and two. The second recipient received the last fractional unit by cumulative rounding.

## Run the retained control

Use Node 24.20.0 from the repository root. Only the local-console dependencies are needed for offline verification. Install them once from the lockfile in a fresh checkout.

```sh
npm ci --prefix integration/local-console --ignore-scripts
r=release/sepolia
node "$r/verify-mixed-post.mjs" "$r/mixed-post.local.json" "$r/mixed-post-pins.local.json"
node --test "$r/mixed-post.test.mjs" "$r/check.test.mjs"
```

All 22 checkpoint tests and 9 existing release tests passed. A mismatched checkpoint, changed header, altered raw transaction, missing neighbor, swapped receipt, wrong contract or unexpected field withholds the result. The verifier exits 1 on a rejected packet. The separate release gate `node release/sepolia/check.mjs --require-ready` continues to exit 2.

## Capture a new run

Use a dedicated fresh Linux checkout with Node 24.20.0, Anvil 1.5.1 and the dependency setup from [Reproduce](README.md#reproduce). Set `verifier_dir` to the pinned ML-DSA checkout. The following creates an additional test file next to the original so relative imports resolve. It adds one read-only export just before the report is printed. The original harness, application, contracts and release inputs are unchanged. Run the commands from the repository root in an empty output location for the three new JSON files.

```sh
set -eu
b=integration/local-console/registration/sepolia
python3 - "$b" <<'PY'
import pathlib, sys
directory = pathlib.Path(sys.argv[1])
source = (directory / "test-social.mjs").read_text()
marker = "  console.log(JSON.stringify(report,null,2));"
assert source.count(marker) == 1
observer = """
  const {captureMixedPost} = await import("../../../../release/sepolia/capture-mixed-post.mjs");
  const {pins, packet} = await captureMixedPost(rpc, report);
  const {writeFileSync} = await import("node:fs");
  writeFileSync("sample-pins.json", JSON.stringify(pins, null, 2) + String.fromCharCode(10), {flag:"wx"});
  writeFileSync("sample-mixed.json", JSON.stringify(packet, null, 2) + String.fromCharCode(10), {flag:"wx"});
"""
with (directory / "observe-social.mjs").open("x") as output:
    output.write(source.replace(marker, observer + marker))
PY
node "$b/observe-social.mjs" "$verifier_dir" > observed-social.json
node release/sepolia/verify-mixed-post.mjs sample-mixed.json sample-pins.json
```

Compare the new addresses under `contracts.TestCaw` and `contracts.StakedNamePosts`, the publication under `transactions.mixed-1` and the later block under `transactions.reuse` with the expected values. Random keys, hashes and addresses vary. Only the selected block needs full bodies. Each later block supplies its header.

## What the evidence establishes

* The [exporter](capture-mixed-post.mjs) reads by hash, checks each header and rechecks the selected heights before returning. The [offline reader](verify-mixed-post.mjs) uses an explicit second input for chain ID, contract addresses, transaction hash, post height and hash, and checkpoint height and hash. The two retained files came from one operator. For external review, authenticate those expected values separately.
* The reader checks the parent links and heights of 2–128 Cancun headers. It allows equal timestamps between local automined blocks. It rebuilds both ordered tries for 2–32 transactions, checks raw signed transaction identities and receipt positions, and verifies cumulative gas and logs blooms. Only chain-11155111 EIP-155 legacy, type-1 and type-2 transactions are supported. The packet limit is 512 KiB.
* The selected transaction must be a direct signed publish call. The reader compares its signer, username, text and ID to the publisher event. It checks the tCAW debit and matching credits, 1–32 distinct eligible recipients, cumulative proportional amounts and the exact fee. Weights come from the settlement logs. Stake history, NFT ownership and historical contract code require separate verification.
* The reader shares the repository's trie and bloom utilities. This is an offline inclusion and accounting check relative to the supplied checkpoint. It establishes neither independent consensus nor EVM execution replay. The public client, independently chosen checkpoint, deployment approval and public Sepolia trial remain pending.
