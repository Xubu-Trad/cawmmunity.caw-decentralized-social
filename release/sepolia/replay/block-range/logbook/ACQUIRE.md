# Recover when every archive is incomplete

A replacement service does not have to run the social app or even hold the entire history. Give the [collector](acquire.mjs) a separately verified end hash, the four known program identities and up to four local RPC connections. It checks each returned header, receipt batch and account path, asks the next source when one fails and then passes the assembled inventory to the [offline reader](README.md). You choose a name after disconnecting.

If a source may disappear while you are reading, [retain the individual records](RETENTION.md) before starting. The original collector below writes only after a complete pass.

## Try the two-source rehearsal

Run with Node 24 on Linux. A fresh folder and local loopback access are required. Both servers listen only on 127.0.0.1 and close before the second read. This exercise uses the invented fixture and contacts no outside service.

~~~bash
set -eu
umask 077
d=release/sepolia/replay/block-range/logbook
tmp=$(mktemp -d)
node "$d/rehearsal.mjs" "$tmp/rebuilt" example > "$tmp/rehearsal.json"
cmp "$tmp/rehearsal.json" "$d/results/hosts-example.json"
node --test "$d"/*.test.mjs "$d"/../state/*.test.mjs
~~~

The [example result](results/hosts-example.json) records which responses each source contributed. The receiver can also select a name using `recover.mjs` with the three new files in `$tmp/rebuilt`. The [example instructions](README.md#try-it-from-a-clean-checkout) supply test pins.

## A run with a genuinely separate custodian

1. Start with a known local trial. Verify its origin, genesis, height, exact end hash and the SHA-256 program binding **outside** the archive. `ROLES` is a local JSON file with four ordered `[address,codeHash]` pairs, one each for TestCaw, CawUsernameRegistration, FundedNames and FundedWallet. Compute the [binding](../state/README.md#what-the-reader-checks) from independently authenticated records. Do not accept the archive operator's choice of deployment.
2. The custodian needs standard block, receipt and account data. The end hash here is specific to that trial. A public Ethereum Sepolia endpoint cannot substitute for the local chain. Connect the intended sources to separate loopback ports under your control. Never put an access secret, remote origin, wallet URL or the name you want to read on this command line.
3. Stop all original builder services. Use a new output path. With only the first incomplete archive the reader must stop. Repeat with the other archive and both sources. These two URLs are placeholders for your own connections.

~~~bash
node "$d/acquire.mjs" "$tmp/held" 170 "$TIP" "$BINDING" "$ROLES" \
  http://127.0.0.1:8501 http://127.0.0.1:8502
# Disconnect both sources before the next command.
files=("$tmp/held/blocks.ndjson" "$tmp/held/receipts.ndjson" "$tmp/held/proofs.ndjson")
node "$d/verify.mjs" trial "$TIP" "$BINDING" "${files[@]}"
# Enter the name locally. Keep the result private.
node "$d/recover.mjs" 97 170 "$TIP" "$BINDING" "${files[@]}" > "$tmp/private-view.json"
~~~

4. Test replacement by a different holder and report the exact revision, the independent origin of the two pins, when each operator first had data, which services were unavailable, aggregate results and first missing record. Do not post paths, raw files, identities or credentials. Use [the recovery thread](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/88). Without independent holdings, report the example separately.

The [optional individual receipt adapter](INDIVIDUAL.md) also supports a standby without a block receipt method. By default the collector asks for `eth_chainId`, `eth_getBlockByNumber(height,false)`, [eth_getBlockReceipts](https://ethereum.github.io/execution-apis/api/methods/eth_getBlockReceipts/) and [eth_getProof](https://eips.ethereum.org/EIPS/eip-1186) with no storage selectors. It uses a height when the source has no block-hash lookup. Every answer must still open the pinned commitment. A missing receipt set is never interpreted as an empty block. The header itself can prove emptiness. The first fully checked candidate wins. Individual requests are bounded to 1 MiB. No redirects or ambient credentials. HTTP on loopback is a local interface and does not authenticate the remote operator.

The collector validates before creating the destination and never overwrites it. The aggregate report is written last. Ignore a directory left without that report after a disk error or interruption. Verify the inventory again offline regardless of the report. Files include logs, public text and linkable account data. Keep their contents private.

### What we actually ran

On 17 December 2026 UTC the original services for both local trials were offline. [A](results/hosts-first.json) and [B](results/hosts-second.json) each needed two partial responders. Each held 85 different headers and two different terminal proofs. One supplied 15 batches of receipts and the other 14. Each alone failed. After stopping both, all 11 views per trial matched the control, including the transfer and its prior writer. A fresh process reproduced the original aggregate report byte for byte. The [harness](rehearsal.mjs) partitions retained records in one environment. It proves that the protocol for joining pieces works. One operator still controlled both copies.

[The separate public Sepolia observation](public/README.md) tests provider replacement on a real historical header. It cannot certify a local name.
