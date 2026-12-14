# Sepolia wallet and independent relay review

**13 December 2026 · Public balance preview · Local transaction rehearsal · Independent review pending**

[Source inventory](manifest.json) · [Parent preparation package](../../review/README.md) · [Rules for this candidate](../../review/rules-v1.md) · [Public acceptance plan](../../review/acceptance.md)

What happens if a sponsor disappears after you sign a CAW post? You can switch sponsors before you hand over the signed action. Once you send it, a lost response leaves you unsure whether the post went through. Check the same sponsor for the original transaction hash. The browser then checks the signed call, receipt and account changes itself.

## What you can run

| Surface | What works | Boundary |
| --- | --- | --- |
| [Public preview](public.mjs) | Select an injected wallet, switch to Ethereum Sepolia explicitly, connect, read ETH and check an account proof at a supplied execution hash. | No CAW contract addresses, signing, transaction submission, test provider or sponsor endpoints in this build. The user supplies the trusted hash. |
| [Transaction adapter](dispatch.mjs) | Review cost, recipient, epoch, expiry, wallet nonce and gas payer. Submit a reviewed direct call or send the same signed authorization to a selected sponsor. | Wired to disposable Anvil only. A wallet that connects to the preview is not an ML-DSA signer. |
| [Relay](relay.mjs) | A separate process can check a signed request, simulate it, pay network gas and look up delivery after a restart. | Two local sponsor processes, separate ports, addresses, RPC clients and journals. Both read the same local chain. No independent operator is running a public service in this test. |

### Reproduce this revision

Use a clean Linux checkout with LF line endings. Record the exact commit and compare the wallet manifest digest with the one in the review request. Keep failures and missing checks in the report. Do not regenerate either manifest during reproduction.

~~~sh
git rev-parse HEAD
a=release/sepolia/browser/adapter
sha256sum "$a/manifest.json" release/sepolia/review/manifest.json
node "$a/package.mjs"
~~~

The addendum fixes the parent at `cbde98b0c30495f01243061870c6f570e9b15cb3`. The offline command checks the original preparation package and the new sources, including the illustration. It does not compile contracts or exercise a wallet. The previous reproductions in [issue 73](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73) cover an earlier revision.

Use Node 24.20.0, Anvil 1.5.1 and Python Playwright 1.58 with Chromium. Install all three locked projects and check out the pinned external verifier following [the funded candidate setup](../../README.md#reproduce-the-funded-candidate). Keep `verifier_dir` set to that checkout. Then run these commands from the repository root.

~~~sh
out=$(mktemp -d)
node --test "$a"/*.test.mjs
node "$a/serve.mjs" --export "$out/preview"
sha256sum "$out/preview"/*
node "$a/artifacts.mjs" "$verifier_dir" "$out/four.json"
CAW_ADAPTER_SHOTS="$out" python3 "$a/test-browser.py" "$out/four.json"
node "$a/package.mjs"
~~~

[The bundle test](bundle.test.mjs) compares all four exported files and the separate rehearsal JavaScript with fixed SHA-256 values. To open just the read-only wallet, use `node "$a/serve.mjs"` and visit the printed loopback URL. Another host can serve only the four files in `$out/preview` over HTTPS. Use the same content, no injected scripts, and the response policy in [serve.mjs](serve.mjs). Keep the rehearsal server on loopback. It controls a disposable node and uses a publicly known test seed.

### Check a real Sepolia balance separately

~~~sh
node "$a/observe.mjs" > "$out/observation.json"
CAW_ADAPTER_SHOTS="$out" python3 "$a/test-browser.py" --observation "$out/observation.json"
~~~

The first command reads a fresh provider-reported finalized Sepolia block and an account proof for the fixed public sample address ending in `dead`. The second runs a simulated wallet in both browsers with those responses. A wrong chain must stop before account permission. The correct block must reproduce the balance. A wrong hash or altered balance must fail. A wallet change must clear the check. The proof is relative to a supplied hash less than two hours old. In the automated sample that hash comes from the same RPC source. Independent consensus for that sample and a physical mobile wallet session remain **NOT RUN**. For a manual check, obtain the execution hash independently using the [finality reader](../../observer/). Some wallet providers do not serve historical proofs. In that case report the proof as **INCOMPLETE**.

### Follow both gas paths

To run interactively, start `node "$a/rehearsal-server.mjs" "$out/four.json"` and visit the printed loopback URL. This starts a fresh local EVM on chain ID 11155111 with the four compiled contracts. All addresses, balances, gas payments and test grants in this exercise are local. The automated run starts a new chain for each viewport.

1. Claim the test grant and fund the contract wallet with 1,200,000 tCAW. Both calls require direct gas. Register `nightjar` for 1,000,000 through sponsor A.
2. Review an 80,000 deposit. The test stops A after signing but before delivery. Switch to B without signing again. Stake 100 by choosing **My wallet** and checking the gas quote.
3. Publish for 5,000 through B. The test drops the successful response and restarts B. Recover by status. Only one submission should occur. Follow `evergreen` for 30,000.
4. The test makes a peer post for reactions. Like and reCAW it for 2,000 and 4,000. Check both sides of each transaction. Direct earnings for `evergreen` rise to 24,000, then 25,600, then 27,600.
5. Unstake 100 and withdraw 5,000. Transfer the name to the fixture buyer. The epoch rises from 1 to 2. Available credit remains 39,000. Lifetime staking earnings remain 5,000 and are already reflected in credit. Reload, check the transaction again and confirm the former owner cannot review another withdrawal. This last refusal occurs before signing.

### For relay operators and reviewers

- [The intent codec](intent.mjs) constructs ten typed authorizations. It binds the deployment domain, chain, contract set, wallet nonce, operation and time bounds. The browser proposes a ten-minute window. Network gas is separate from tCAW charges. Neither route authorizes an extra relay fee.
- A host provides independently reviewed pins, a wallet interface and a separate signing callback. [Runtime checks](pins.mjs) compare the checkpoint, all four code templates and constructor bindings. They still depend on the host's input record and chain view. No remote request can supply pins or choose the gas payer.
- [The HTTP adapter](http.mjs) accepts a bounded JSON envelope with `request`, `publicKey` and `signature` at `POST /submit`. Use `GET /status/<digest>` for recovery. The sponsor reconstructs the call, verifies ML-DSA-65, checks nonce and time, simulates at a specific canonical block and invokes its own gas payer. A service must supply its own RPC, deployment check, persistent journal, transaction policy and sender. [sponsor.mjs](sponsor.mjs) is a local example only.
- [The SQLite journal](journal.mjs) reserves the nonce before dispatch and retains identifiers and delivery state. An interrupted submission without a known hash stays ambiguous. The operator can reconcile a matching transaction using `reconcile`. There is no blind resend. Recovery in the browser requires the pending review to remain open. After a hash is known the local page keeps receipt lookup data in session storage and rebuilds the proof on request.
- [Receipt checks](receipts.mjs) compare sender, destination, zero native value and calldata hash. The local path checks signed bytes and both inclusion roots in one-transaction blocks. The separate public function requires the existing finality verifier. No public CAW transaction or execution replay is claimed here.

**Release boundary.** The parent remains at PREPARATION. All 12 public acceptance checks remain **NOT RUN**. Review the rules, authority, funding, deployment and signer lifecycle before any separately authorized pilot. A sponsor gas budget, a reviewed public deployment record, independent operators and real-device tests are still needed. Please report the exact revision, both digests, tool versions, viewport, observed amounts, retries, any differences and every skipped check. Keep private keys, live authorizations and personal wallet data out of reports.
