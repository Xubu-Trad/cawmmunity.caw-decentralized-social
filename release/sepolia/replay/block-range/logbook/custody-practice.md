# Try an offline exchange with two storage formats

This is the public **invented 12-block control**. It needs only the checkout, Linux, Node.js 24.20 or later in the 24 series and a private local filesystem. It uses no live endpoints, website, account export, wallet, key or personal data. No special operating system privileges are required.

## One person can check the mechanics

From the repository root in a disconnected environment, run the following.

```bash
set -eu
umask 077
cd release/sepolia/replay/block-range/logbook
work=$(mktemp -d)
node custody-practice.mjs --check > "$work/result.json"
cmp "$work/result.json" custody-practice.local.json
```

One reader receives three newline-delimited files. The other acquires the example through the same bounded read interface as the ordinary collector and reopens a retained directory. Both are copies of a **single public example**. Each child process can read only its own input tree and the specific source modules. The command checks that the caller's original example and the peer directory are outside the child's Node file permissions. These application checks cannot demonstrate operator identity or network isolation. Record how you disconnected your own machine.

[The local run](custody-practice.local.json) used 16 fresh processes in receipt mode and 16 in storage mode. It refused an incorrect seal, a reflected answer, a replayed response and loss of the transfer receipt. After restoring the withheld receipt from a local copy it recovered the same ownership and publication history on both sides. In storage mode it also checked the two frames at 11 and 12. We reran the exercise in a network namespace without external interfaces and compared both complete reports byte for byte.

## Two people can rehearse the handoff

Use different clean checkouts of the same revision. If planning a restart, [choose persistent folders for the private inventory](custody-inventory.md#try-it-with-public-invented-data) before exchanging offers. Record the card itself after both seals agree. Each person opens their own copy of the [private checklist template](custody-checklist.md). Follow the [exchange](CUSTODY.md#before-the-outage), choosing **one mode** for both sides. Use the following public test inputs in place of the original funded trial inputs. Each person obtains the two example pins locally.

```bash
tip=$(node -p "require('./example/pins.json').tip")
binding=$(node -p "require('./example/pins.json').binding")
pins=(example "$tip" "$binding" example)
```

Person A uses ordinary public records.

```bash
SIDE=a
archive=(records example/blocks.ndjson example/receipts.ndjson example/proofs.ndjson)
# For the storage round only
# pins=(example-state "$tip" "$binding" example/before.json example/after.json)
```

Person B prepares their own retained copy before the cutoff. Set TMPDIR to a private directory on persistent storage for a trial that will span a restart. Run preparation once and preserve the resulting path. The path contains the roles, the retained subdirectory and both example frames.

```bash
SIDE=b
B_STORE=$(node custody-practice.mjs --prepare-held)
archive=(held "$B_STORE/roles" "$B_STORE/partial")
# For the storage round only
# pins=(example-state "$tip" "$binding" "$B_STORE/before.json" "$B_STORE/after.json")
```

Agree on a fresh round identifier. Use the existing `run_round` function from [the two-person procedure](CUSTODY.md#before-the-outage). Exchange offers and confirm, save and reopen the seal, and run [the post-cutoff steps](CUSTODY.md#after-the-outage) with a fresh challenge. Use a different round and challenge if switching modes. Keep the filled cards, private values and file paths off GitHub.

Report the source revision, operating system and runtime, which format each side used, outcomes of the refusals, whether both restored histories matched and who controlled the storage. **The example is available to everyone.** Even a successful two-person run cannot prove custody of a previous funded trial or establish public finality. Report missing originals separately as **NOT RUN**.
