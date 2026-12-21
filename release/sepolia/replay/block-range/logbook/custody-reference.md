# Can both holders agree with an outside observer?

This is an optional way to establish the comparison values for a **new, local 170-block trial**. It answers [WD-27's question about an independent source](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73#issuecomment-7897836176). Keep the observer separate from both archive holders and the original builder. If one person supplies the data and the reference, report that dependence. A matching value alone cannot establish who held anything before an outage.

If using [proof collection and a private holder inventory](custody-intake.md), keep the same outside fingerprint and follow that route instead of the earlier table or summary step below.

[A second offline implementation](../../geth/outside/README.md) computes the same reference with Geth and no JavaScript, receipts or name selection. The two tools can be compared before collection. Matching tools do not prove independent operation.

## Try the 12-block public example

Use Node 24.20 or later in the 24 series and Bash on Linux. Run from the repository root. The temporary directory and every file in this example are local. This uses invented data from a single checkout.

```bash
set -euo pipefail
umask 077
set -C
cd release/sepolia/replay/block-range/logbook
out=$(mktemp -d)
ROUND=$(node -p "require('node:crypto').randomBytes(32).toString('hex')")
B_STORE=$(TMPDIR="$out" node custody-practice.mjs --prepare-held)
node custody-reference.mjs reference example "$ROUND" "$B_STORE/roles" - \
  records example/blocks.ndjson example/proofs.ndjson > "$out/witness.json"
fp=$(node -p "require(process.argv[1]).fingerprint" "$out/witness.json")
node custody-reference.mjs match example "$ROUND" "$B_STORE/roles" "$fp" \
  held "$B_STORE/partial" > "$out/match.json"
node -e "const x=require(process.argv[1]); require('node:assert')(x.matchedOutsideValue && x.headers===12 && !x.independentCustody)" "$out/match.json"
node --test custody-reference.test.mjs
```

Here both sides have the same source. Use [the full practice](custody-practice.md) to test an interrupted handoff, with a missing receipt, a restart and a transfer check.

## Before a real cutoff in a fresh local experiment

Agree in advance on the trial, reference observer, revision, custody roles A and B, timing and storage policy. Retain [separate records](custody-checklist.md). Neither archive may choose the reference. Do not contact a public network. These are fixed local Cancun headers with the trial's genesis, timestamps starting at 1900000001 and chain ID 11155111. Sharing Sepolia's chain ID does not make these Sepolia blocks.

All three participants need independent evidence of the four programs. In a private JSON file use exactly four `[address,codeHash]` arrays in TestCaw, CawUsernameRegistration, FundedNames and FundedWallet order, as [defined here](../state/README.md#what-the-reader-checks). Each participant authenticates their own list against an independently observed deployment record or verified replay. A claimed role, familiar hash or file inside the archive is insufficient. Record any shared upstream. If only builder-controlled records exist, the independent trial is **NOT RUN**.

In each separate shell, start in the logbook directory. Keep output on private persistent storage outside the repository, with no shell tracing. Use a new directory on every attempt. The observer chooses a random round identifier before the cutoff. This is a public label for this exercise, separate from the fresh challenge issued after the cutoff.

```bash
set -euo pipefail
umask 077
set -C
out=$(mktemp -d "$PRIVATE_ROOT/ref.XXXXXXXX")
# Observer only. Convey this identifier to both holders.
ROUND=$(node -p "require('node:crypto').randomBytes(32).toString('hex')")
```

The observer uses their own synced local trial node. Set `PORT` to its loopback port (1024 through 65535) and `ROLES_JSON` to the independently checked list. Alternatively use their own hash-only headers 1 to 170 and four terminal account proofs with empty storage lists, one ordinary JSON result per line. Choose **one** source.

```bash
source_args=(--local "$PORT")
# Offline alternative
# source_args=(records "$HEADERS" "$PROOFS")
node custody-reference.mjs reference trial "$ROUND" "$ROLES_JSON" - \
  "${source_args[@]}" > "$out/witness.json"
```

The reader checks the linked headers and authenticates all four account paths under the terminal state root. Live reads check the network and terminal block twice. Only chain ID, block and account proof methods are used. No request identifies a holder. The observer retains the source and sends the 64 lowercase hexadecimal characters in `fingerprint`, together with the same round ID, to each participant through a separately authenticated channel. Confirm the observer's identity, exercise and time independently. No credentials are needed. The fingerprint is SHA-256 of compact UTF-8 JSON `["caw/pre-cutoff-reference/1","trial",ROUND,170,TIP,BINDING]`.

Each holder starts with their **own** records, agreed `ROUND` and `WITNESS_FINGERPRINT`. Use a private machine. Command arguments can be visible to other users. The source can be a directory from [the retention tool](retain.mjs) or the two ordinary record files. Never accept a replacement fingerprint from that store.

```bash
source_args=(held "$RETAINED_DIRECTORY")
# Offline alternative
# source_args=(records "$BLOCKS" "$PROOFS")
node custody-reference.mjs match trial "$ROUND" "$ROLES_JSON" "$WITNESS_FINGERPRINT" \
  "${source_args[@]}" > "$out/match.private.json"
TIP=$(node -p "require(process.argv[1]).tip" "$out/match.private.json")
BINDING=$(node -p "require(process.argv[1]).binding" "$out/match.private.json")
```

A mismatch exits 2 without writing any result bytes. Stop there. On agreement keep the two values outside the archive and continue [before the outage](CUSTODY.md#before-the-outage) using the **same** round identifier. Both holders still need full receipts and either [two state frames](CUSTODY.md#checking-storage-without-the-builders-account-summary) at 97 and 170 or the earlier authenticated eleven-view reference. Repeat the preflight independently, then [issue the challenge after disconnection](CUSTODY.md#after-the-outage). Never post raw records, pins or private responses on GitHub.

## What was tested

The [local run](custody-reference.local.json) used two previously held local histories, **one operator**, 12 new processes without network access and no receipts. All four comparisons matched across formats. Both cross-history substitutions and both wrong rounds failed. Each child was denied access to the other format and the original directories. To repeat with the two private parent directories in the [local exercise](CUSTODY.md#reopening-the-records-before-cutoff), use `node custody-reference-check.mjs "$RECORDS_PARENT" "$RETAINED_PARENT"` on Linux with unprivileged user and network namespaces.

This checks agreement on a history and ordered program binding. It cannot prove the observer's identity, origin, control of storage, custody date, outage, role semantics, full account state or public finality. No outside holder has reproduced either original 170-block history. Separate custody remains **NOT RUN**.
