# Browser verification of Sepolia state

Open [Verify account state](https://cawmmunity.codes/#account-proof). Use a recent, independently trusted **finalized Sepolia beacon block root**, earlier than the latest finalized slot and within two committee changes. An execution block hash or state root will fail. Obtain the root from a consensus client you trust, or compare it with a separate observation as described in [checkpoint selection](../observer/ROTATION.md). The page never chooses its own trust anchor.

With only a root, the browser checks the Sepolia beacon-roots system contract. To inspect a funded name, also select a [reviewed deployment record](../observer/deployment.md) and supply the NFT username. The file must identify Sepolia and the three contracts TestCaw, CawUsernameRegistration and FundedNames with their addresses and runtime hashes. No public CAW deployment has been approved. Never enter credentials. The file stays in the browser. Lodestar receives consensus requests. For the execution header and state proofs, choose ethPandaOps or PublicNode. Your choice receives your IP address, contract addresses and account-derived keys. Changing provider clears the result. Retry manually to keep control over which provider receives a lookup.

## What the result means

A dedicated worker verifies the bootstrap, outgoing committee updates, signature threshold, finalized beacon branch, execution hash and execution state root. It verifies the beacon timestamp and parent root before attempting [funded account reads](../observer/STATE.md). It checks compiler templates and immutable bindings, reconstructs balance and lifetime earnings including pending rewards, and compares every field with the app getters at the same block hash. Lifetime earnings are already reflected in the account history. Do not add them to available credit.

Editing an input or clearing the form terminates the worker and discards the result. After a 429 response the worker retries the identical execution read after 15 and then 30 seconds, with two retries total per run and a two-minute overall timeout. An expired tip, unavailable provider or failed check returns no balance. The snapshot is historical and cannot authorize a transaction. This one-shot reader has no wallet, persistent checkpoint store, transaction replay, automatic deployment selection or provider independence guarantee. The separate Compare blocks panel compares headers only.

A visitor reported an execution-header failure and an invalid chain-ID response from ethPandaOps. The exact failure was not reproduced. A separate PublicNode error (RPC 4444) withheld the result, and a manual retry with ethPandaOps succeeded. The guide distinguishes transport failures, HTTP status, RPC codes and incorrect responses. A browser connection failure alone cannot distinguish a network outage from a browser access restriction. Compare blocks uses PublicNode with either ethPandaOps or Tenderly. Header agreement alone cannot establish finality.

## Reproduce

Start with the [browser review package](review.md) for the exact source and output hashes. The [separate replay tool](../replay/FINALIZED.md) executes transactions outside the browser.

Use Node 24, npm and Python Playwright with Chromium. From the repository root run

```sh
npm ci --prefix release/sepolia/browser --ignore-scripts
node sites/build.mjs
node sites/build.mjs --check
python3 release/sepolia/browser/test-throttle.py
python3 release/sepolia/browser/test-rejections.py
python3 release/sepolia/browser/test-browser.py --live "$trusted_root"
python3 release/sepolia/browser/test-browser.py --live "$trusted_root" https://cawmmunity.codes
```

The offline throttle test uses a recorded signed checkpoint, a fixed clock and shortened waits. It checks recovery from one 429 and refusal after three. The first live run serves the packaged guide on loopback. Both contact public Sepolia. The build adapts shared Node source boundaries to browser imports, Buffer and Noble SHA-256, and checks the funded compiler manifest digest. Inspect [build.mjs](build.mjs) when changing any shared source. The served worker is built only from worker.mjs. The browser trusts the JavaScript delivered by the host. Use a separately reviewed checkout to test independently.

For the local CAW test, follow the [two-node setup](../observer/README.md#reproduce-the-checks) first. Keep the generated rehearsal data outside the website.

```sh
CAW_BROWSER_FIXTURE=1 node release/sepolia/observer/deployment-local.mjs "$verifier_dir" > local-reads.json
python3 release/sepolia/browser/test-local.py local-reads.json
```

On 13 December 2026, the packaged Chromium reader at 1440 and 390 pixels verified Sepolia execution block 12332008, finalized slot 11789056 (495 of 512), from the starting root recorded in the rotation exercise. The local browser test ran five account snapshots from each of two Anvil processes at each width. An isolated test entry supplies the assumed local header and recorded RPC replies, uses the shared account inspector and display, and checks rejection of a different state root. Local header selection does not establish Sepolia consensus. Public CAW account testing remains pending.
