# Recover a lost bootstrap without giving the collector a private selection

**31 December 2026 UTC · Research in [#115](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/115).** [The first recovery exercise](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) remains on hold. Nothing here requests a participant, an introduction or a handoff. No archive, role or identity is involved.

A reader who retained a small **authenticated receipt** can lose the earlier light-client bootstrap file and still reject a plausible replacement. If the receipt itself is lost or its source is unclear, stop. Two providers supplying the same answer cannot settle the origin of trust. A newcomer still needs an independent recent source.

## What happened on Sepolia

The [original selection](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/commit/5a66cf5e6c470ab0ffed54b03d939bbe05d64bf5) contained a root and a digest for the bootstrap at slot 11,894,784. The earlier operator had recorded that observation on 28 December. The test used the publicly recorded values solely to reproduce that comparison.

At **21:39:02–21:39:03 UTC** on 31 December we fetched both public copies again without opening the selection. The request included the period boundary fixed by the clock. Both providers returned the same SSZ header root and the same decoded bootstrap. Their JSON field orders differed. Only the Lodestar representation reproduced the earlier digest.

| Public input | SHA-256 of compact bootstrap JSON with one final newline |
| --- | --- |
| [PublicNode](direct-example/boundary-publicnode.json) | `219ef64ba2c7234ec4cc58104ef4055ef30d1fc2542ada25366dc22c63df6f7d` |
| [Lodestar](direct-example/boundary-lodestar.json) | `c13ce29626bcb2227427c0f24a8143f2e373323be88b1ee377563b884546408b` |

The [network-disconnected replay](boundary-example.mjs) ran with both `origin/entry-crossing/` and `origin/common-window/` excluded from the extracted copy. It reached the same finalized points at 11,918,048 and 11,918,112 with the same two committee changes and the same four storage entries. Both readers reached execution blocks 12,451,262 and 12,451,322. The [first comparison](DIRECT.md) and its deadlines remain unchanged. The [missing-file result](direct-example/reopened.json) is historical. It reuses the saved finality inputs and **does not** retest the preceding seven rotations, establish a fresh observer or prove an outage.

## How the two parts stay separate

1. A [public collector](boundary-public.mjs) takes no arguments or receipt. For every reader it selects the first slot of the period **two committee periods before** the current UTC period. It refuses ambiguous periods within the 15-second clock allowance. A skipped boundary stops the check. It never searches for another occupied slot.
2. Each service receives two standard GET requests, one for that public boundary header and one for a bootstrap by the returned root. There is no private lookup, position choice or user-specific payload. A provider can still see the collector's network address, time and public period. A shared offline copy of these public files can be carried to a separate reader. No holder has to contact a service.
3. A [disconnected reader](boundary-restore.mjs) requires the earlier receipt to predate both downloads. It checks network, expected period, finality flags, SSZ header, both labeled paths, an unambiguous clock and the complete bootstrap. The earlier observation must have been recorded in the original first-hour window. Both downloads must fit one 90-second interval. One absent, relabeled, malformed or conflicting copy is inconclusive.
4. The two decoded objects must agree. At least one of their existing compact encodings must reproduce the retained digest exactly. Key sorting, changing a receipt or accepting a nearby slot to make it pass is forbidden. The verified file is used in memory and never written to the input directory.
5. The [private reader](direct-private.mjs) still requires the separate observation, retained local source, control groups and policy. The joined return also needs the separate reservation pin, original reservation and both complete later inputs. Neither preparation nor inspection of file contents can establish that another person controlled a source.

## What counts as a completed download?

The [two public download commands](public-pair.mjs) now put a permanent English and Japanese `READ-FIRST.txt` in the empty directory **before** either public response. Both files are created exclusively, flushed and compared with the originals on readback. A complete-looking pair can survive an interrupted save. The notice stays even on success. Never infer completion from the files.

For a new capture require exit 0 and the complete terminal report from that process. Compare the two SHA-256 pins with the files in PublicNode, Lodestar order. The boundary command reports `PUBLIC_DOWNLOAD_ONLY`. The early finality command reports `UNVERIFIED_PUBLIC_EARLY`. Missing output, a mismatch, an error or an uncertain original process means stop. Keep the report local. Neither command confirms a checkpoint.

`directorySynced` reports whether a Linux directory flush also finished. A false value gives no assurance that the directory entries would survive a crash. `originalSaveProved` stays false. A copied report cannot prove the process that produced a file. The [interruption tests](public-pair.test.mjs) cover a failed flush, interruption at the last directory flush and an existing file.

The 21:39 downloads and the earlier timed checks predate this writer. At 21:48:25–21:48:26 UTC a separate Windows read returned the same two bootstrap digests above. The new files matched both terminal pins on readback. The outer packet digests changed with the arrival times. Directory sync was unavailable. This repeat adds no outside confirmation and changes no deadline.

## Software reproduction

Prepare the [offline checkout](../REVIEW.md) and run from this directory with just loopback. No network fetch or clock change is needed to reproduce the saved result.

```sh
node boundary-example.mjs
node --test --test-concurrency=1 boundary-restore.test.mjs direct-finality.test.mjs
```

The [tests](boundary-restore.test.mjs) cover time on either side of rotation, different encodings, missing and shifted inputs, a false root, an expired receipt and two conflicting rosters. The private command test uses fabricated control groups and simulated delivery times. Its inputs cannot be used to support an outside claim.

### Check with only eight public data files

To repeat the smaller control, start from the root of the clean, prepared checkout in the same offline Linux environment. Use Python 3, a private memory-backed temporary directory and the same pinned dependency caches. This optional check copies source, module manifests and installed dependencies, then stages only the eight named public data files. The expected result is read outside the temporary copy after the reader exits. It has no role in reconstruction. The omission checks remove one **temporary copy** at a time. The source checkout remains untouched.

```sh
export GOPROXY=off GOTOOLCHAIN=local GOWORK=off CGO_ENABLED=0
ulimit -c 0
umask 077
python3 -I -B - <<'PY'
from json import loads
from pathlib import Path
from tempfile import TemporaryDirectory
from shutil import copyfile
from subprocess import check_output, run

origin = Path('release/sepolia/replay/corroborate/origin')
data = origin / 'direct-example'
names = ('selection', 'reference', 'publicnode-early', 'lodestar-early',
         'publicnode', 'lodestar', 'boundary-publicnode', 'boundary-lodestar')
with TemporaryDirectory(dir='/dev/shm') as root:
    def stage(src):
        dst = Path(root) / src
        dst.parent.mkdir(parents=True, exist_ok=True)
        copyfile(src, dst)

    for folder in ('release', 'experiments', 'integration', 'reference', 'public'):
        for p in Path(folder).rglob('*'):
            if p.is_symlink() or not p.is_file():
                continue
            if 'node_modules' in p.parts:
                if Path('integration/local-console/node_modules') not in p.parents:
                    continue
            else:
                if p.name.endswith(('.test.mjs', '_test.go')):
                    continue
                if p.suffix not in ('.mjs', '.js', '.cjs', '.go') and p.name not in ('go.mod', 'go.sum', 'package.json'):
                    continue
            stage(p)
    if Path('package.json').is_file():
        stage(Path('package.json'))
    for name in names:
        stage(data / (name + '.json'))
    result = check_output(['node', 'boundary-example.mjs'], cwd=Path(root) / origin)
    if loads(result) != loads((data / 'reopened.json').read_bytes()):
        raise SystemExit('different result')
    print('Historical output matches with eight public inputs.')
    for name in names:
        f = data / (name + '.json')
        (Path(root) / f).unlink()
        r = run(['node', 'boundary-example.mjs'], cwd=Path(root) / origin, capture_output=True, timeout=180)
        if (r.returncode, r.stdout, r.stderr) != (2, b'', b'INCOMPLETE. No historical reconstruction.\n'):
            raise SystemExit('unexpected omission result')
        stage(f)
        print('Stopped with ' + name + ' missing.')
PY
```

The isolated run returned the same historical result without the original bootstrap, measurement files, headers supplement or prior example reports. All eight single-file omissions stopped with exit 2, an empty output stream and the same incomplete message on the error stream. These are additional manual controls, outside the Node test count. Missing tools or any other result are inconclusive. This checks file dependencies on one trusted host. A hostile process with access to the original checkout could still read it.

### Public download and private use

For a new software check only, the connected side can run `node /trusted/checkout/release/sepolia/replay/corroborate/origin/boundary-public.mjs` in an empty disposable directory. Follow the [save checks](#what-counts-as-a-completed-download), then verify the two files offline. Never run a network collector in a private input directory.

The private option is only for an **already prepared** reader missing `prior.json`. In [the existing direct command](DIRECT.md#optional-private-check-for-an-already-prepared-reader), add `--from-pair` after any `--return` flag. Provide the two extra owner-only files on read-only descriptors 8 and 9. For a joined return the complete form is

```sh
node /trusted/checkout/release/sepolia/replay/corroborate/origin/direct-private.mjs --return --from-pair \
  < "$EARLIER_RECEIPT" 3< "$LOCAL_SOURCE_PIN" 4< "$OUTSIDE_NOTE" \
  5< "$PUBLICNODE_EARLY" 6< "$LODESTAR_EARLY" 7< "$RESERVATION_PIN" \
  8< "$PUBLICNODE_BOUNDARY" 9< "$LODESTAR_BOUNDARY"
```

If the original file is present, this option refuses to replace it. No private historical override exists. As with the ordinary command, require exit 0 and the exact corresponding confirmation line. Do not share results, file paths, timestamps or notes. An interruption, stale file, missing previously trusted receipt, expired current check or uncertain source is inconclusive.

### Can the private comparison run without access to services?

[This optional test](isolated-check.py) reuses **two** of the 348 checks, with synthetic control groups and a simulated clock. Only run it with the public checkout. No real participant files, notes or network access are needed. It is a test of the software, with no change to the recovery procedure.

On Linux x86-64 with Python 3.10 and libseccomp 2, start in this directory in the [prepared loopback-only environment](../REVIEW.md#reproduce). Use a private temporary directory in memory.

```sh
(
  set -eu
  umask 077
  ulimit -c 0
  export GOPROXY=off GOTOOLCHAIN=local GOWORK=off CGO_ENABLED=0
  TMPDIR="$(mktemp -d /dev/shm/sep-test.XXXXXXXX)"
  export TMPDIR
  trap 'rmdir -- "$TMPDIR"' EXIT
  /usr/bin/python3 -I -B isolated-check.py
)
```

The [process filter](https://man7.org/linux/man-pages/man2/seccomp.2.html) takes effect before the test reads any examples. After restarting under the filter, the reader checks that even creating regular IPv4, IPv6 and local stream sockets is refused. No trial destination is supplied. Kernel interface queries and unnamed local pairs used for child pipes remain available. If any probe succeeds, the test stops before starting Node. It cannot protect a compromised host or hide the address or timing of someone who downloads the public data themselves.

Both tests passed locally, including the lost-bootstrap case. An extra argument or a missing process filter stopped the run before the tests. The separate [fictional archive test](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/47b38ea3e9d303ff54e6335db6e792ad64be4bb0/docs/community-review/private-return/PRIVACY-TEST.md) uses its own stricter process policy. Neither result establishes anonymity or custody.
