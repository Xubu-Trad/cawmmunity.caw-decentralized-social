# A second engine for offline username recovery

Can someone who has the block bodies and the four terminal account paths reconstruct the funded names without running the builder, taking a wallet action or trusting another reader's balances?

[The independent reader](independent.py) runs the [Cancun version of Ethereum's Python execution specification](https://github.com/ethereum/execution-specs/blob/4721bbed3f58027479ff930ba09e8c2ef7fd669e/src/ethereum/forks/cancun/fork.py) directly. Its only archive inputs are a stream of block RLPs from height 1 and an unordered stream of account trie nodes at the end. It also requires the locked program metadata and a trusted end hash supplied separately. A name can be chosen after collection. No prepared name, transaction hash, log search, storage slot, receipt or RPC connection is required.

This profile is for the two retained local histories from the [return-by-name review](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/88). The local chain shares an ID with Sepolia. Its genesis, clock and fork differ. It is never a substitute for [public checkpoint authentication](../../corroborate/WINDOW.md).

[Run directly on ordinary JSON-RPC files with Python](ORDINARY.md) when the Geth toolchain or original builder is unavailable. This alternate route requires no preconverted RLP or balance report. It verifies the same locked trial profile. A separate operator holding a matching history is still needed.

## What the two readers compare

1. The Python reader authenticates the range against the supplied tip and fixed genesis, validates signed transaction origins, checks creation bytes and dependencies, and derives all four contract addresses. It verifies code templates and exact account commitments through the local state trie.
2. Each engine executes the blocks. Input receipts are unnecessary. Each recomputes the transaction and receipt roots, logs bloom and gas. Python separately checks the empty withdrawals commitment. The deployed verification code runs inside the local EVM on previously mined inputs. The separate native ML-DSA check belongs to the [Go reader](../recover.go).
3. The Python reader derives registrations, owner changes and authors from the executed logs. Each published body must reproduce its identifier, epoch and author, with matching storage. The reader walks the integer staking tree for each name, reconciles pending amounts and direct earnings, and checks aggregate credits, stake, active names, wallet holdings and custody.
4. The local Anvil experiment keeps some touched zero slots in its committed storage. EELS records the actual storage accesses to reconstruct this local root and independently recomputes the ordinary Ethereum root that omits zeros. Both representations are compared for all four contracts at each checkpoint. The terminal proof has to match the local representation.
5. [The comparator](compare.py) runs EELS before starting any Geth check. Both receive the same inert block and node bytes. Neither receives the other reader's result. It compares all public view fields, including post text and original writers, and records the SHA-256 of each normalized view. The engine-specific label for the canonical roots is normalized and the count of directly proved contracts is checked separately. Missing fields and changed values stop the comparison.

## Repeat using the retained histories

Prepare the [pinned EELS tree and Python 3.12 environment](../../diverse/eels/README.md) and the locked [Go reader](../ORDINARY.md). Keep tools and the build lock separate from untrusted data. Use a Linux shell in the repository root. The Python launcher runs in isolated mode. Set `CAW_EELS_PYTHON` to the virtual environment's absolute Python path and `CAW_EELS_SOURCE` to the verified `src` directory that contains `ethereum`. Run offline after provisioning.

```bash
set -eu
umask 077
r=release/sepolia/replay
d=$r/block-range
pair=$d/eels
lock=release/sepolia/funded-build.json
out=$(mktemp -d)
export GOWORK=off GOPROXY=off GOTOOLCHAIN=local CGO_ENABLED=0
(cd "$r/geth" && go build -mod=readonly -o "$out/check" ../block-range/recover.go)
boot='import sys,runpy;sys.path.insert(0,sys.argv.pop(1));sys.argv.pop(0);runpy.run_path(sys.argv[0],run_name="__main__")'
"$CAW_EELS_PYTHON" -I -B -c "$boot" "$CAW_EELS_SOURCE" "$pair/test_independent.py"
```

The nine path and rounding checks require no captured history. For the full test use the [ordinary archive receiver](../ORDINARY.md) or [the RLP path](../TIP.md). Keep the archive data and any detailed report private. Once the sources have stopped, point `RANGE` at the received directory and use a separate, independently retained `TIP`.

```bash
python3 -I -B "$pair/compare.py" "$out/check" "$lock" \
  "$RANGE/blocks.rlp" "$RANGE/end.nodes" "$TIP"
```

For a private, single-engine report, Geth is optional. This example queries a name after the sources have stopped and checks its presence at every selected height. Replace the comma-separated list with `-` for the terminal view only. Omit the name to recover all names. The optional name is a presence check. The output always contains the other reconstructed public accounts as well.

```bash
"$CAW_EELS_PYTHON" -I -B -c "$boot" "$CAW_EELS_SOURCE" "$pair/independent.py" \
  "$RANGE/blocks.rlp" "$RANGE/end.nodes" "$lock" 170 "$TIP" 19,20,97 nightjar \
  > "$out/private-views.json"
```

## December 16, 2026 observations

| Independently replayed field | [History A](results/first.json) | [History B](results/second.json) |
| --- | ---: | ---: |
| Numbered blocks | 170 | 170 |
| Reconstructed receipts including two reverts | 29 | 29 |
| EVM gas | 38,298,742 | 38,291,522 |
| Names / public posts | 2 / 3 | 2 / 3 |
| Matched full views | 11 of 11 | 11 of 11 |
| Direct account proofs at the tip | 4 | 4 |
| Changed inputs refused by EELS | 14 | 14 |

Heights were 7, 13, 17, 19, 20, 25, 97, 98, 99, 169 and 170. The two histories have different end hashes and the SHA-256 of every corresponding view differs across them. Within each history the two engines agreed. The transfer at 20 changed the owner and epoch while preserving the name's credit, stake, earnings and post history. At 97 across both names there were 144,800 in credit and 200 staked, backed by 145,000 test CAW. At 170 the pool was empty and the test wallet held 111,000. The JSON records use base units. The 22 views describe two trials at 11 overlapping heights.

The first combined launch stopped because the address-space cap for the Python process also prevented the Go runtime from reserving virtual memory. The comparator now sets a separate 96 MiB Go heap target and one Go worker, and reports which reader stopped. The recorded successful runs retained a 430,000 KiB virtual limit on Python. The raw test histories remain private.

## Withheld historical proof

After freezing the two-reader reports we deliberately opened the account nodes previously withheld at 97. The [separate command](proof_at.py) checks every parent link and later transaction commitment against the externally supplied height-170 hash. It replays only through 97 and proves all four contract accounts directly at that earlier state. It never reads the prior reports. Compare its `sha256` with the earlier `accountViews` entry for height 97. The [first](results/first-direct.json) and [second](results/second-direct.json) matched exactly. The command separately tested name presence. This optional comparison does not change the source requirements for the main recovery.

```bash
"$CAW_EELS_PYTHON" -I -B -c "$boot" "$pair/proof_at.py" \
  "$RANGE/blocks.rlp" "$NODES_AT_97" "$lock" 170 "$TIP" 97 nightjar
```

## Limits

The four terminal leaves authenticate the recovered contract commitments. Intermediate views are derived from execution, without a direct proof at each intermediate height. The checker supplies gas headroom to recovered transaction senders because the complete test genesis allocation is unavailable. It cannot reproduce the full world root. Only the tested local contract profile is supported.

The two histories have different participants and end hashes. They share an operator. A separately operated funded archive, live public CAW state, independent establishment of the original trust root and return of signing authority have not been demonstrated. No wallet, spending, signature generation or contract deployment takes place. Public reports omit raw inputs, names, addresses and message content.
