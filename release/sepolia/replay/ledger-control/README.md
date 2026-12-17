# Can a public archive answer before anybody names an account?

This is a historical control on **GilgameshCaw test deployments**. It uses no builder API, application database, search service, bridge client, wallet or private credentials. Community.CAW uses neither these accounts nor their transport for settlement. The separate [funded Community.CAW experiment](../block-range/ORDINARY.md) still needs another holder of the same range.

[Three later comparisons at matching block times](MATCHED.md) also test how to replace a lost storage proof without trusting a later balance.

## What the two sources actually say

| Pinned record | What we checked |
| --- | --- |
| [Ethereum Sepolia 12,351,158](https://eth-sepolia.blockscout.com/block/12351158) | Profile supply and name array length both 77. All 77 name strings and owners present. Zero positive entries in the co-located ledger across those IDs. |
| [Base Sepolia 72,698,795](https://sepolia.basescan.org/block/72698795) | 74 positive ledger entries. 17 empty name fields and 4 empty holder fields. 60 entries had positive units and the same name and owner as the L1 observation. |

Both readers agreed on the 468 storage keys and values in [the measured result](observed.json). We keep empty fields visible. We do not fill them from the other network. The observations are 15,527 seconds apart. They do not identify the cause of an empty field, prove current ownership, attest bridge behavior, establish a shared instant or demonstrate redeemable assets. A positive ledger quantity proves neither a stake nor a payment to a specific person.

The [address map](https://github.com/GilgameshCaw/Caw/blob/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59/client/src/abi/deployments.ts) identifies the comparison contracts. [Pins](pins.mjs) fix program hashes, roots, heights and layout. Check compilation against the addresses independently, including [profile](https://eth-sepolia.blockscout.com/address/0x3BA577936Ff6Cfe07DC2D00e6669436C6Dace319), [L1 ledger](https://eth-sepolia.blockscout.com/address/0x617Ef7b3CeD96D277693C530DA3eA410de92df72) and [Base ledger layout](https://sourcify.dev/server/v2/contract/84532/0x93593A023629EB84B389770d76A81C5f982F02a9?fields=storageLayout,compilation). A Git revision alone does not identify deployed bytecode.

The L1 header is bound to the [historical window](../corroborate/WINDOW.md) under its own starting assumptions. For L2, Base's public test RPC and a PublicNode endpoint agreed on the selected block. We recompute both hashes. Two matching replies **do not establish rollup finality**. There is no additional authority to sign, spend or change an account. The storage decoder never runs as part of the Community.CAW client.

## Repeat the check

Use Node 24 and the pinned Go modules from the existing offline setup. Connect three operator-chosen loopback ports to ordinary JSON-RPC services for Ethereum Sepolia, Base Sepolia including historical state, and a second Base Sepolia header source. Ports must be different. Separate ports alone establish nothing about operation. Pick and verify your trust inputs independently. These commands reproduce the published observation under the supplied pins.

```sh
r=release/sepolia/replay
x=$r/ledger-control
out=$(mktemp -d)
export GOWORK=off GOPROXY=off CGO_ENABLED=0 GOTOOLCHAIN=local
(cd "$r/geth" && go build -mod=readonly -o "$out/paths" ../ledger-control/proofs.go)
node "$x/acquire.mjs" "$out/snapshot" "$out/paths" \
  http://127.0.0.1:8501 http://127.0.0.1:8502 http://127.0.0.1:8503
# Disconnect all sources. Do not use a partial directory.
node "$x/read.mjs" "$out/snapshot" "$out/paths"
node "$x/test.mjs" "$out/snapshot" "$out/paths"
```

The initial observations used ethPandaOps on L1 and the Base public endpoint for L2 proofs. Other endpoints declined some historical requests. A provider can discard proofs even if its block headers remain available. In particular, do not assume a recent Base endpoint will keep historical state. Record the first unavailable network, method and height as **INCOMPLETE**. Do not substitute a newer height or accept an RPC balance. Save the entire snapshot privately when it is available.

Only after the sources are disconnected, an operator can pipe a single exact public name into `node "$x/read.mjs" "$out/snapshot" "$out/paths" --name-stdin`. The result includes public identifiers and is for local inspection. The default report contains no names or account addresses. Return aggregate counters and digest only.

## Scope of the check

* The acquisition requests all IDs, with no username argument. It uses chain IDs, three headers and 22 ordinary [account and storage proof responses](https://eips.ethereum.org/EIPS/eip-1186). A different size, layout or program requires another explicitly reviewed profile.
* The JavaScript reader and Geth independently derive storage keys, authenticate trie paths against the chosen roots and check all key/value pairs in order. Geth re-encodes all three headers. JavaScript also reconstructs the L1 header. The SHA-256 input is one lowercase, 32-byte, 0x-prefixed key, a space, its 32-byte value and LF per row, in the request order in `pins.mjs`.
* JavaScript interprets the proven rows. Profile owner mapping uses slot 2 and the short-string array starts at keccak256 of word 15. Base owner and short name use mappings 6 and 7. Ledger shares use mapping 12. The checked whole-number operation is shares times multiplier (13) divided by precision (14), rounded down, following the [balance view](https://github.com/GilgameshCaw/Caw/blob/97cd13f3a1423f702d411472fdd2b2a2e7bfbd59/solidity/contracts/CawProfileLedger.sol). The digest check covers storage, not a second interpretation of economics.
* The tests repeat the collector against retained answers, refuse changed paths, wrong identities, wrong roots, omissions and reordered slots, and check that a failed acquisition cannot emit a completion record. Public proof inputs are never used as an oracle for the local funded reader.
