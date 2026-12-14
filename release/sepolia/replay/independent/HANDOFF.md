# Sepolia archive recovery · 13 December 2026, New York

**PREPARATION · independent review pending · public deployment blocked · acceptance 0/12 NOT_RUN**

[Repeat the checks](README.md) · [Source inventory](SHA256SUMS) · [Prior review](../portable/HANDOFF.md) · [Release criteria](../../review/stages.md)

| Revision | Value |
| --- | --- |
| Review branch | `research/authenticated-archive-recovery` |
| Executable and test revision | `ef1bd5bc402a6b32ac3a141e4e733b9868e498ef` |
| Source inventory SHA-256 | `18262246ff5c91a9649fb488720063a55f6342f8988da1472a24cd919dc4e773` |
| Parent #76 | `3e70d429358bd60572ce41a586273a032d80b00a` |
| Historical evidence ZIP SHA-256, local copy | `59f755999b2dec2e906d0342e6ce7af7611b872f1db163d5fcc4e4aaf5df76ad` |

This file is a separate documentation commit. The changes are confined to this directory. The Windows authoring checkout has an earlier Git base and unrelated work. The publication uses only the listed files and this handoff on the published parent. Tests ran in a prepared Linux tree with the same inventoried source files, Node 24.20.0, Go 1.27.5 and Geth 1.17.11. The existing recovery package check passed. No contracts, economic decisions, production services or frontend permissions changed.

## What happened on Sepolia

**Starting checkpoint · PASS_WITHIN_SCOPE under external pins.** The recovery archive did not choose the starting root. We independently selected a later beacon header from PublicNode and checked its committed execution parent against separately queried Sepolia execution data. The reproducible check confirmed a canonical, finalized, non-optimistic beacon response. Tenderly and dRPC returned matching execution headers for 12,333,258 through 12,333,260. Both reported finalized height 12,333,319 at the comparison. The child at 12,333,260 carried the later beacon root. This corroborates the pins over HTTPS. It does not prove that the providers are disjoint or that a fresh node should trust the pins. Independent human or own-node authentication of the later trust input is OPEN.

| Checkpoint | Full value |
| --- | --- |
| Beacon slot 11,790,368 | `0xed2e6e28caefa37b65bce61616ad553996d3c1a7a049ed1d1fef562f4a184a67` |
| Parent execution block 12,333,258 | `0x1b8ceb9465d35b130e664f1d39b40d411f132e1598f59b6c5d57a9d3f089ff33` |
| Derived beacon slot 11,771,904 | `0xcb039f9f97e8da8b189d6640c936936c81e97c5d69f0adff6a3045664c646990` |

Lodestar supplied the later bootstrap. The ethPandaOps execution service supplied the history proofs. The verified path ran 12,333,258 → 12,325,067 → 12,316,876 → 12,315,964. The last block was exactly one slot after the old beacon checkpoint. Its parent root authenticated the old bootstrap. Two committee rotations led forward to each target. Each target also matched the backward history proof. [The proof bundle](link.json) can be checked offline without those services.

**Replacement data · PASS_WITHIN_SCOPE.** The [public stateless archive](https://github.com/eth-act/eip-8025/blob/main/PROGRESS.md) supplied both signed bodies and witnesses from its published Sepolia batches. Compressed digests matched the published listing. The extractor also checked each uncompressed fixture. The original block, receipts and witness were absent from the import path. The newer trust pins and the pre-existing consensus proofs remained independent inputs. The importer used Geth to reconstruct all 222 receipts. Re-running the frozen verifier and rebuilding two beacon storage proofs per block reproduced both earlier transcript hashes exactly.

| Block | Finalized slot | Successful / reverted | Beacon proof transcript SHA-256 |
| --- | ---: | ---: | --- |
| 12,332,195 | 11,789,248 | 101 / 4 | `b18d3d75d1eb222e8a056ac76c1651b97ff1faa91a59b2d9bb35fdbf8ed1dafd` |
| 12,333,044 | 11,790,144 | 114 / 3 | `659c6370228ea87041b4f4f4f105db8eb65ed3db99ed9ccd7c2af035e32c76a7` |

**Independent receipt comparisons.** [Tatum](https://docs.tatum.io/reference/rpc-ethereum) and [Tenderly](https://github.com/ethereum-lists/chains/blob/master/_data/chains/eip155-11155111.json) each served both historical blocks and all receipts. Separate Go checks verified each copy. For every reconstructed receipt we also compared transaction and block identifiers, index, status, type, cumulative and individual gas, effective gas price, bloom and log contents with each service. All matched. The comparison used fresh network downloads. Replay used the separate archive exclusively. The archive is a different publication from the original RPC capture. Its upstream node ownership was not attested. No independent person has reproduced this revision yet.

**Lost delivery.** The first, receipt-only directory could not fulfill a replay request. The rebuilt directory resolved the original signing hash and sender without sending a transaction. At 12,333,044, 495 of 512 participants signed the light client update. [Index 0](https://sepolia.etherscan.io/tx/0x4f701995e03b5762019b05662ce07846619d25a9938595c2488c545e9fc22d36) succeeded with 150,436 gas and three logs. [Index 76](https://sepolia.etherscan.io/tx/0x538f51362f656c282d32a89dfcc39a0e7febb61b3ef22d8142a97a1af3cf65c7) reverted with 91,032 gas and no logs. These are public test transactions unrelated to CAW. The result does not convey account access today.

## Failures and limits

* Both alternate RPC services returned method unavailable for the witness request. Strict replay from those services alone is INCOMPLETE. A first Tatum collection on the earlier block failed. A fresh full capture succeeded. No partial reply was used.
* A first replay comparison treated a hexadecimal nonce as unequal to its numeric equivalent. The reader now compares the integer values. Both cases passed on rerun. The first extractor assumed the ASCII regular-file marker. Both reviewed batches use the other standard regular-file marker. The corrected bounded extractor reproduced both member hashes.
* Seventeen new Node tests passed across the main and fresh-import runs. Twenty-one parent tests passed. No required tests were skipped on those runs. Both Go verification programs passed vet. The Go tests passed on the two RPC pairs and on the rebuilt pair. Negative controls covered pin and proof changes, ring wrap, alternate selectors, wrong sender, damaged or missing receipts, missing witness, changed fixture and ambiguous response labels. After extraction from the local ZIP, both fixture restores produced byte-identical block, receipt, witness and finality files.
* **73-WRP-R01-F02 remains partially addressed.** This proves replacement of execution data for two heights under external pins. It does not replace lost consensus evidence, establish the initial trust input automatically, recover missing intent, guarantee future historical retention, establish independent backend control or exercise an approved public funded deployment. Both replay paths use Geth. A second client reproduction remains open.
* **Independent review requested.** Use an independently synced checkpoint source and a separate machine. Check both pinned block hashes, rebuild from the published batches with no original archive, repeat the success and revert cases, and report the revision, input digests, client versions, any skipped checks and any differences. Keep private account evidence and provider credentials off GitHub. Prior reviews of #74 do not cover this change.
