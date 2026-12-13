# From a signed checkpoint to a funded name

The [developer guide reader](../browser/README.md) runs the proof checks in a browser worker from a separately supplied starting root. It leaves the public signing gate closed.

On 13 December 2026 the live Sepolia reader verified the timestamp and parent beacon root in the [beacon-roots contract](https://eips.ethereum.org/EIPS/eip-4788) at execution blocks **12331761** and **12331791**. The second read followed a checkpoint advance from slot 11788800 to 11788831. The [first raw proof](beacon-state.json) and [signed update](advanced-tip.json) are available for offline reproduction.

**Public CAW account verification remains untested.** There is no reviewed public CAW deployment record. The funded account tests below use two local Anvil processes under one operator.

## Reproduce

Use Node 24 with the [pinned dependencies](../README.md#reproduce-the-funded-candidate). For a live check, first [initialize and advance the checkpoint database](FOLLOW.md). Supply the same database path and independently chosen starting root.

```sh
o=release/sepolia/observer
node --test "$o/state.test.mjs"
node "$o/account.mjs" beacon "$database" "$root"
```

Only with a separately [reviewed deployment record](deployment.md), run the following command. The reader uses the chain ID, contract addresses and runtime hashes from the record. It does not review creation history or select an official deployment for you.

```sh
node "$o/account.mjs" funds "$database" "$root" reviewed.json nightjar
```

The Node app entry point is [readVerifiedFunds](../../../integration/local-console/registration/verified-funds.mjs). It reopens the checkpoint store, verifies the stored evidence and rejects a stale tip. Each [account and storage proof](https://eips.ethereum.org/EIPS/eip-1186), code read and app getter uses the same canonical block hash. The RPC sees the requested addresses and keys and can withhold responses. Neither a getter nor an RPC label can replace a proof. An error stops the read. The lower-level inspectFundsAt function assumes its caller already selected a trusted header.

The registry proves the NFT owner and ownership epoch. The ledger proves liquid funds, stake, cumulative direct payments, realized staking earnings and the account’s path through the reward tree. At each branch the reader applies the stored remainder to the weighted split. Pending rewards contribute to available credit and cumulative staking earnings. **Do not add cumulative earnings to available credit.** Amounts in JSON are decimal base units. The reader also binds the token runtime to the state root. It does not report the owner's external ERC-20 wallet balance.

This is a read-only snapshot. Ownership can change after finality. The pinned browser candidate and signing controls are unchanged.

## Local funded account result

Run [the two-node deployment rehearsal](README.md#reproduce-the-checks) and inspect the state field. Both nodes replayed identical signed transactions and returned proofs matching the app at every step. Amounts below are whole test CAW.

| Action | Owner / epoch | Available | Stake | Direct earned | Staking earned |
| --- | --- | ---: | ---: | ---: | ---: |
| Fund and stake | seller / 1 | 79,900 | 100 | 0 | 0 |
| Receive follow | seller / 1 | 109,900 | 100 | 24,000 | 6,000 |
| Transfer name | buyer / 2 | 109,900 | 100 | 24,000 | 6,000 |
| Peer publishes | buyer / 2 | 114,900 | 100 | 24,000 | 11,000 |
| Unstake | buyer / 2 | 115,000 | 0 | 24,000 | 11,000 |

Two further publications split rewards between unequal stakes of 100 and 37. The test checks conservation and compares both names with the getters. It rejects a changed storage claim, a different state root, a false getter and an unknown name. Anvil 1.5.1 sometimes stores explicit zero leaves. Only the local harness accepts those after checking each trie path. The Sepolia reader requires canonical Ethereum proofs.
