# Choosing a checkpoint on the local rehearsal

The [selector](selection.mjs) reads two live Anvil instances. The full rehearsal uses the source chain and a separate instance that executed the signed transactions again. It selects the checkpoint without accepting a proposed checkpoint from the post exporter.

## Selection rule

1. The caller supplies the two local listener URLs, the expected genesis hash, a minimum acceptable checkpoint height and a confirmation depth. The selector opens its own HTTP connections. Each endpoint must have a distinct port on `127.0.0.1` and a different Anvil instance ID. The client, chain ID and absence of a remote fork are checked. A response is limited to 64 KiB and three seconds. The entire read is limited to 20 seconds.
2. The two tips can differ by at most two blocks by default. The candidate is the lower tip minus the requested depth, which defaults to two. Reject heights below the caller's minimum. The local implementation permits a maximum height of 256, depths from 1 through 32, and skew limits from 0 through 8.
3. Read every numbered Cancun header on both chains from genesis to their respective tips. Recompute the encoded header and its Keccak hash. Check the pinned genesis and parent links. Timestamps can be equal under local automining. Every overlapping header must match, including descendants of the candidate. The selector refuses to search backwards for an older agreement when the observed chains diverge.
4. Read the candidate, chain identity, instance identity and tip again from both sources. A changed observation withholds the checkpoint. Repeat the selection from scratch after an intentional change.
5. `verifySelectedPost` requires the live selection object. A serialized report cannot replace it. It checks both endpoint hashes of the post packet and compares every supplied header with the headers observed on both chains. Only then does it drop descendants above the selected height and pass the remaining packet to the [offline inclusion and accounting verifier](../verify-mixed-post.mjs). A publication must precede the selected checkpoint. Transaction, token and publisher expectations are separate inputs.

With matching heads at 132 and a depth of two, the selected height is 130. A post at height 24 then has 107 headers through the checkpoint, inclusive. All 133 headers on each node, including genesis, participate in selection.

## Reproduce the focused checks

Use Linux with Anvil 1.5.1 on PATH and the dependencies from the [rehearsal guide](../README.md). Run from the repository root.

```sh
node --test release/sepolia/replay/selection*.test.mjs
```

The [live test](selection.test.mjs) starts two disposable, keyless Cancun nodes on loopback. Their preset genesis timestamp is 1900000000. Their known block-zero hash is `0x881bae04f97f2cf9581d7718c2ac6bf326ec5d5d779a0075a377e76aa0cbcc92`. At heads 5 and 4 it selects height 2. A deliberately different fifth block and a three-block lag are separately rejected. The [fixture tests](selection-fixture.test.mjs) use synthetic loopback responses for the post binding and rejection tests. Their short history has no independent evidentiary value.

## Limits

These observations come from separate processes using the same local client under one operator. The selector cannot establish independent administration, public Sepolia consensus or finality. A shared error on both sides could survive this comparison. The minimum height and skew bound detect relative lag or rollback below that floor. They cannot prove wall-clock freshness. Reselect on every new run.

The genesis header alone does not prove Anvil's development allocations. The [execution rehearsal](execute.mjs) checks funded accounts separately. Header agreement alone cannot prove EVM execution or reconstruct stakeholder eligibility. The release gate remains blocked pending separate public evidence.
