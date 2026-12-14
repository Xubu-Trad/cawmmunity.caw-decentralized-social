# Before you transfer a funded name

This local variant addresses [ahdmesh’s F01 observation](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7685986987) while preserving the exact [wallet package](../adapter/) that was reviewed.

The confirmation shows the amount the name carries, liquid credit including any pending reward, staked principal, unsettled rewards and lifetime earnings. It keeps the recipient, owner epoch, gas payer and expiration visible. Personal wallet assets stay with the sender.

**Example** · 49,900 available includes 5,000 unsettled. Another 100 is staked. Total transferred is **50,000 tCAW**. Lifetime totals are historical and must never be added a second time.

## Check and run

Use the [historical recovery setup](../../replay/recovery/) and the [locked funded toolchain](../../README.md#reproduce-the-funded-candidate) on Linux. Use Playwright 1.58 with Chromium 145 and Anvil 1.5.1. Start from the repository root. Do not introduce any real keys.

~~~sh
b=release/sepolia/browser/transfer
sha256sum "$b/SHA256SUMS"
sha256sum -c "$b/SHA256SUMS"
node release/sepolia/replay/recovery/package.mjs
node --test "$b/assets.test.mjs"
out=$(mktemp -d)
node release/sepolia/browser/adapter/artifacts.mjs "$verifier_dir" "$out/four.json"
CAW_ADAPTER_SHOTS="$out" python3 "$b/run.py" "$out/four.json"
~~~

[run.py](run.py) checks the adapter manifest and every copied file. It creates a temporary sibling of the frozen adapter, attaches the [asset reader](assets.mjs) at review and immediately before signing, sponsor delivery and direct submission, and runs the extended browser exercise. Missing or non-unique source boundaries abort the build. Temporary sources are removed after the run. The public preview and its signing restrictions are unchanged.

Desktop tests bring a reward in before signing. Touch tests bring it in after signing but before sponsor submission. The incoming publication increases the total from 45,000 to 50,000, without changing the name's owner. The stale review must stop without another submission. The test then discards it, shows the updated breakdown, continues the social flow and verifies the final transfer of 39,000 available with 5,000 lifetime staking earnings. Reloading rechecks the receipt. The previous owner cannot act.

## Scope

This is a **local rehearsal**. The header hash, contract code, ownership, earnings and raw credit proof must agree at the same local block. The reader uses the existing Anvil proof conventions. It separately checks that the block is still current. A changed balance or an incomplete proof stops the client. Discard the stale review before trying again.

These amounts are a snapshot. They are not a contract-enforced price limit. A transaction can land after another reward arrives. Discarding a review cannot revoke a signed authorization sent elsewhere. The contract and signed data format have not changed. A binding minimum or maximum would need a separate protocol decision and review. No public signing or deployment follows from this exercise.
