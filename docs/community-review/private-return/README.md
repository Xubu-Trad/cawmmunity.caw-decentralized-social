# Did the witness record my answer?

**Optional software review with invented records only · 30 December 2026.** [The hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) and [the agreed reader and sequence](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/d41d2e45282447b8243b7864f6cde68ff22af8af/release/sepolia/replay/block-range/logbook/WITNESS-DAY.md) are unchanged. There is no request to collect, send or rerun anything. No live trial or participant data is involved.

Two witness entries can agree with each other while one differs from the reply a holder actually retained. This second reader gives a reviewer a way to test that discrepancy without knowing either person's name or opening a selected account. The existing JavaScript page step already checks its own answer. Here a separate Python implementation checks both pre-restart receipts, the holder's acknowledgement, the exact arrival and the exact local answer together, before any selection. It uses no JavaScript verifier output as a verdict.

**[Optional file comparison](ARCHIVE.md).** A separate fictional example checks whether all eleven response files still match independently supplied reference bytes. The receipt-only check below remains unchanged. Neither example establishes external custody.

**[Optional history check](REPLAY.md).** The linked check reconstructs the history from the same retained bytes. It rejected fourteen fictional inputs that matched their file receipts. This uses the frozen reader and makes no change to anyone’s rehearsal instructions.

**[Second accounting calculation · 31 December](SECOND-LEDGER.md).** A Python calculation checks both names against the frozen JavaScript replay, including equal balances with a different final holder. Fictional review only. No change to the held exercise or requests for participants.

**[Compare a separately held observation](SEPARATE.md).** An optional local example checks all eleven files before any witness log exists. A different mode verifies the whole recorded sequence against separate earlier and later inputs. No one needs to identify themselves, change a held copy or send a result. This does not demonstrate independent custody.

## Reproduce without joining a trial

Use a disposable, isolated Linux environment with only loopback visible, private temporary storage and Python 3.10 or newer. Run from this directory. Do not use a holder's machine or point this test at personal material. No remote calls or installed packages are required by Python.

```sh
python3 -I -B test_private_check.py
```

For the cross-check, use an independently obtained, clean checkout of the [frozen reader](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/8a90899caae23809bcbf53d13bddfd853a092549) in a separate directory. The example below expects that directory in FROZEN. Verify the revision and inspect the code first. A revision number inside a record alone cannot identify the software that ran.

```sh
set -eu
test "$(git -C "$FROZEN" rev-parse HEAD)" = 8a90899caae23809bcbf53d13bddfd853a092549
test -z "$(git -C "$FROZEN" status --porcelain --untracked-files=all)"
node interop.mjs "$FROZEN" ./private_check.py
```

The fixture uses Node 24, Python 3 and a private temporary directory under /dev/shm. It exercises the existing witness functions with an invented summary, comparison and clock. It deliberately reuses a boot marker in practice. It never creates a chain, restores funds, starts a service or contacts another person. A passing test prints only a fixed description. Test failures may show local file paths. Keep terminal output private.

## What the second reader checks

* It reads only 12 named files and the five log entries from a local holder directory. It accepts no paths, identifiers or answers as command arguments. It checks private ownership and permissions, rejects links and oversized files, and reads twice to detect changes. Use a trusted, isolated environment. Interface detection cannot establish isolation from a host or another process.
* The fixed session, reference digest, A0 and B0 in order must reproduce both.pin and the local acknowledgement. Each earlier receipt must match its own entry. The retained before record, arrival and answer must all belong to the same side. Both sides must report the expected coverage through 30, including seven historical proof heights.
* Every step must use the exact agreed format, link to the prior bytes and have a strictly later uncertainty interval. The issued and final pins must match. A fresh challenge binds the reports to the stop record. An observed label additionally requires four different boot marks and the expected declarations. A declaration is a claim.
* A missing, changed or inconsistent input stops the check with the same generic response. No archive, page, selected name, hash of a selected name, wallet, address or contact list is an input. The program sends nothing and writes no report.

## Results and limits

The local run used Python 3.10.12 and Node 24.20.0. All 24 imported reader files matched their Git objects at the frozen revision. Six Python groups passed. These include 34 missing or modified inputs, 14 inconsistent cases with rebuilt chains and pins, four substituted holder files, and filesystem and output checks. The real JavaScript witness generated one fictional practice log. Both local perspectives matched. Replacing each local answer with the other answer stopped both checks while leaving the log intact.

A complete replacement of every reference and record can still agree. This reader checks consistency only. It does not authenticate a starting root, verify raw state proofs, compare a selected name, establish distinct control, prove a restart or demonstrate that the builder disappeared. A local match cannot promote practice to independent evidence. Keep the original archive, reference, outage observation and holder-only comparison requirements. A separate holder must still independently reconstruct ownership, credit, stake, earnings, writers and post order.

Anyone can review this example privately without registering, joining a call or choosing a role. Public comments identify the posting account. If you choose to report a software defect in [#116](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116), use only the fictional example and the expected and actual behavior. Never upload logs, pins, personal details or screenshots. Any eventual public result requires agreement on what can be safely summarized, including missing material and disagreement. Silence is neither agreement nor evidence.
