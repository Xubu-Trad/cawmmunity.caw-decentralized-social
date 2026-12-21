# Start with a root somebody else had already recorded

Can a reader verify a later Sepolia state if the person who collected 35 historical files disappears? For this example **yes, relative to the supplied starting root**. The three inputs total 134,154 bytes. The root's origin and the independence of its holder are still questions for people outside this checkout. No CAW accounts or deployment are on this test path.

[Source of the four public values](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82#issuecomment-7900929267) · [Earlier comparison](PEER.md) · [Obtaining a separate execution reference](EXECUTION-FIRST.md) · [Community checkpoint discussion](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/82)

For a first-client reservation, refreshed anchor, new committee or lost reader, use [the two-holder handoff](ADVANCE.md). This page exercises the earlier statement without claiming access to the other holder's private file.

## Three files, two readers

Use the locked local-console dependencies and the Go dependencies in `../../geth` and `../../onboard/chain`. The readers use the local toolchain and cached modules. [Setup and historical period inputs](PEER.md) are shared with the longer comparison. Tested on Linux, Node 24.20.0, Go 1.27.5. The working directory is `release/sepolia/replay/corroborate/origin`. Check the source of a reference **before** opening an archive.

~~~bash
set -euo pipefail
unset HISTORY
export GOFLAGS='' GOWORK=off GOPROXY=off CGO_ENABLED=0 GOTOOLCHAIN=local
evidence=(
  corroboration/other-holder.json 0141c8c42a328f76a24dc5bcbdb6f4acf4af56846467248fa06170b943795f81
  1797824934 15
  holder-check/short-path.json a6b5b98830606aa4eb86fc995d55e61da8c2f8b87ccf4b0edacc104a804dd1ae
  holder-check/earlier-store.json 520a5bddcac41b9e5ad4b3bb4da2cff91e4a7abf287302c4992b458115b31621
)
unshare -rn node cold-holder.mjs historical "${evidence[@]}" | cmp - holder-check/direct-historical.json
unshare -rn node --test cold-holder.test.mjs holder-window.test.mjs
~~~

[An optional Linux launcher](cold-room.py) gives the process only those three evidence files. It mounts the listed reader sources, libraries, installed Node dependencies, trusted Go toolchain and module cache read-only. No builder home, old history, summary or network is mounted. It starts with an empty build cache. This is a test of dependencies, not a way to validate the host or the operator.

~~~bash
python3 -I -B cold-room.py historical "${evidence[@]}" | cmp - holder-check/direct-historical.json
~~~

Use a dedicated unprivileged Linux account with bubblewrap and user namespaces available. The host, kernel, runtime and paths must be trusted. Keep any live notes in a private location. Do not relax a host protection to run this check.

## What passed on 21 December 2026

| Observation | Retained value |
| --- | --- |
| WD-27's reported root | slot 11,840,320 at 01:44 UTC |
| Earlier signed finality | slot 11,840,384, signature 11,840,450, 485 of 512, execution block 12,380,003 |
| Report on GitHub | 03:48:54 UTC, an input to the example, with a 15 second comparison margin |
| Later signed finality | slot 11,843,488, signature 11,843,553, 485 of 512, execution block 12,382,887 |
| [Short observation](holder-check/direct-at-observation.json) | 12:48:32 UTC, no historical period files |
| [Long observation](holder-check/full-at-observation.json) | 12:49:34 UTC, 13 checkpoints and 343 committee changes since the embedded starting point |
| Expiration for both observations | strictly before **13:17:21 UTC** with this margin |

[Short reader](cold-holder.mjs) · [Full reader](holder-window.mjs) · [Raw later observation](holder-check/thirteen/checkpoint/witness.json) · [Long replay](holder-check/full-historical.json)

JavaScript and Geth start from the same separately supplied root in the short route. Each verifies the initial committee branch, both signed heads, participation, execution commitments and both execution headers. From the later state each rechecks five storage words from each of two responses. The [execution history contract](https://eips.ethereum.org/EIPS/eip-2935) supplies the earlier block hash. The [beacon root contract](https://eips.ethereum.org/EIPS/eip-4788) supplies both earlier roots and their two successor timestamps. A wrong timestamp invalidates a matching ring index. This profile expects the next slot to be occupied after each earlier slot. A gap is a refusal. Neither agreeing endpoint labels nor TLS identity supply the trust anchor.

The storage proof requests used a block hash and no username. The two routes share data and a machine. The full reader starts from Geth's historical reference, checks each step and compares the same five words. The two short-route signatures used the same committee. A **separate** stored sequence in [the short test](cold-holder.test.mjs) changed committee between 11,833,600 and 11,838,432. Dropping, doubling or changing the transition failed. The short route accepts at most one checked transition. An earlier Geth startup without the explicit retained-root option keeps its configured checkpoint check.

The fourth reported value was a digest of WD-27's own file. No block can prove the contents of that file. Our checkpoint has a different digest. Neither reader claims that it saw his original file.

### Expired on the real clock

Both `current` commands returned exit 1 and zero bytes on stdout between 13:17:33 and 13:17:37 UTC on 21 December. The historical short replay then reproduced [the same bytes](holder-check/direct-historical.json). No clock override or replacement reference was supplied. Use historical mode only to check these saved files. At or after expiration they cannot authorize a current result.

## Rebuild the short input and compare the long path

The projection takes an independently pinned bootstrap, the earlier evidence, the later evidence, and any transition out of the holder's own committee. Omit the transition with two dashes only for a same-period pair. The output is unverified until both readers accept it.

~~~bash
tmp=$(mktemp -d)
unshare -rn node cold-holder.mjs extract \
  peer-cycle/outside.json fb779cfb3cdae8b7f147886cbf373b9a8a3790bed849ae52c488f00970f4eed0 \
  corroboration/later.json 1075a38d99ce66aa1df911c169307f1f570ef802bca88d84578dac8ce03ebdc3 \
  holder-check/thirteen/checkpoint/witness.json 308957ede7013e982fcc720c02e46ebf51e36cdeae8a34ef3e1fb1fca5040741 \
  - - "$tmp/projected"
cmp "$tmp/projected" holder-check/short-path.json
# For this longer comparison only, set HISTORY to the absolute directory of the 35 checked files.
unshare -rn bash holder-example.sh | cmp - holder-check/full-historical.json
~~~

## A new observation

The example hashes and publication time can reproduce historical evidence only. Obtain a **new** authenticated root and earlier finalized pair through independent custody, with a separate record of source, time, client and [weak subjectivity basis](https://ethereum.org/en/developers/docs/consensus-mechanisms/pos/weak-subjectivity/). Use a root and both observations from the intended network. Keep the earlier reference and pins outside the archive. Disclose any shared source, operator, administrator or clock. An unverifiable origin is incomplete even if the signatures pass.

1. Check each of the eight fields of [the reference](corroboration/other-holder.json) against the other holder's own record. Preserve the bytes. Supply a SHA-256 obtained separately, receipt time in Unix seconds and an uncertainty from 1 through 60 seconds that you can justify. Keep the actual evidence that it was in hand before the later slot. A caller cannot prove this by supplying a number.
2. Obtain the [later signed head](../continue.mjs). This compact comparison requires a direct signed head and matching execution state. A carried earlier state is not interchangeable. Supply the holder bootstrap and first signed sample in the [extraction format](cold-holder.mjs). Use an independently checked transition if the period changed.
3. For fresh read-only proof acquisition, use `node holder-window.mjs --online PEER PIN STEP EXECUTION_HASH NEW_FILE`. STEP contains `checkpoint/pki/link.json`. The only requests are for chain IDs and system storage proofs on the two fixed Sepolia routes. The file is a claim. Keep a separate fingerprint. There is no live acquisition in a verification command.
4. Run the same eight inputs as above with `current` in place of `historical`. Keep the first refusal. The current reader checks the clock again at completion. The bounded short comparison stops at the earlier of one hour from the new slot or 24 hours from the held start, less the error margin. The earlier signed capture must itself be within the first hour. These are conservative test limits, not a network-wide weak subjectivity rule.
5. For a long check, use `node holder-window.mjs current PEER PIN RECEIVED ERROR FILE FILE_PIN -- current N tenderly ...` with the independently pinned sequence from [the example](holder-example.sh). Historical mode uses `historical` and `verify`. No stored result is an input.

A different person must still establish custody and time through a channel they trust. A single operator can supply a consistent set of files. Successful execution cannot establish authorship, independence, a real outage, persistence of backups, funded CAW recovery, or community agreement. Keep the [funded history exercise](../../block-range/logbook/custody-room.md) separate.
