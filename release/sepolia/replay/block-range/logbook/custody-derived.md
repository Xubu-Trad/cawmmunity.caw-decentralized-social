# Ordinary storage test from pre-existing local transactions

**This exercise intentionally changes every state root and block hash. It cannot establish a new checkpoint or count as a witnessed recovery.** The original records and refusal remain in [the source report](custody-source.md). The original chain committed some zero entries. No reader should silently erase them and then accept another root.

## What is being tested

1. Match both input digests and the historical end hash against the committed [first](../eels/results/first.json) or [second](../eels/results/second.json) experiment, plus the program lock. Run the original bodies in the pinned Python Cancun implementation. Check the transaction and receipt roots, gas and final four program accounts under the original local policy.
2. Use the [same synthetic sender gas allowances](../eels/independent.py) to replay the same bodies with ordinary Ethereum storage. The original allocation of all other accounts is unknown. Link each new header to the preceding **new** hash, including when evaluating the next block. Recheck original receipt and transaction roots, gas and logs. Label every header `CAW/DERIVED-PRACTICE/1`.
3. Start over on the new branch. Compare the ordinary program roots against four **new** account proofs. Reject unless every view except the block identifier agrees with the original, including each author, owner, ownership change, credit, stake, post, payout and escrow amount. Both test inputs gave 166 matching post-setup views, 29 transactions and two reverts apiece.
4. Supply account paths and nonzero hashed storage cells for the two test heights to the pinned Go proof server. This side generates ordinary responses. The receiving side has no access to those tables. The historical retained-zero option is disabled for this test.
5. Interrupt two fresh recorders per history and resume on different loopback listeners. Disconnect, import the two six-file exports into different stores, and remove the source. Recover the transferred name and the full book separately. [The two records](custody-source.derived.json) show matching histories at both holders for each case. Both holder offers on each history were refused.

The receipt reader flags even **one** derived marker in the chain. It allows private study but refuses the standard custody challenge. A label can be removed by constructing a different history. Detecting that requires an externally authenticated reference, independently observed custody and an agreed source. Nothing here establishes operator identity or a real outage. A person who has neither private trial can check the public marker regression and the original [12-block interruption test](custody-source.md#reproduce-the-interruptions).

## Reproduce privately

From this directory use Linux, Node 24, bubblewrap, util-linux, iproute2 and the [locked Go and execution-specs setup](../eels/README.md). Use a clean, isolated account, local disk and no third-party modules on your search path. The Python interface needs the same execution-specs environment as the historical reader. `FIRST_BLOCKS`, `FIRST_NODES`, `SECOND_BLOCKS`, `SECOND_NODES` must be the existing private RLP byte streams matching the two linked reports. The [original local conversion](../fixture/convert.go) can extract them from already-held local inputs. Do not upload or broadcast them. No key or signing step is required.

```bash
set -euo pipefail
umask 077
# This file needs no listener. The complete logbook suite includes mock RPC sources.
# For that suite use: unshare -rn bash -ec 'ip link set lo up; node --test ./*.test.mjs'
unshare -rn node --test custody-derived.test.mjs
work=$(mktemp -d)
( cd ../../geth && GOPROXY=off GOWORK=off go build -mod=readonly -o "$work/ordinary" ../block-range/state/testdata/ordinary.go )
# Set EELS_PYTHON to the absolute interpreter, EELS_SOURCE to the
# verified execution-specs checkout, excluding its final /src.
control() {
  unshare -rn "$EELS_PYTHON" -I -B -c '
import runpy,sys
sys.path.insert(0,sys.argv[1])
sys.argv=sys.argv[2:]
runpy.run_path(sys.argv[0],run_name="__main__")' "$EELS_SOURCE/src" ../eels/ordinary_control.py "$@"
}
control first "$FIRST_BLOCKS" "$FIRST_NODES" "$work/first"
control second "$SECOND_BLOCKS" "$SECOND_NODES" "$work/second"
unshare -rn bash -ec 'ip link set lo up; exec node custody-source-check.mjs derived "$@"' inner "$work/ordinary" "$work" | cmp - custody-source.derived.json
```

Keep the output private, including the intermediary files. Only the counts and limits belong in the public report. The test generator never emits signed transaction bodies.
