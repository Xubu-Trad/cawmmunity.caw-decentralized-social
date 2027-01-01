# Does checking the archive require a network connection?

**31 December 2026 UTC · Optional regression test with fictional files.** [Recovery is still on hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). The pinned reader, observation procedure and schedule have not changed. No one needs to identify themselves, rerun a rehearsal or send anything.

In the [local result](privacy-results.json), all ten valid replays still worked when the operating system prevented new internet and local service connections. The rejected inputs stopped for the same cases as the [ordinary runs](SEPARATE.md). The test generated every archive, observation, clock and witness record itself.

| Synthetic check | Reader runs | Full matches | Expected stops | File checks only | Socket controls refused |
| --- | ---: | ---: | ---: | ---: | ---: |
| Archive before witness records | 70 | 4 | 66 | 0 | 210 |
| Witness records and comparison controls | 50 | 6 | 30 | 14 | 150 |

Fourteen histories deliberately carry matching replacement file receipts. Their file-only checks succeed and the corresponding full replays refuse them. Do not count the file checks as recovered histories.

## Optional check before opening the fictional records

**No participant action.** This check is for troubleshooting a clean software copy. It leaves [#103](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103) and the pinned recovery procedure unchanged. It never asks for a name, archive, outside observation, account or witness material.

A local repeat mixed an older `archive_check.py` with the newer separate witness reader. The first expected witness match stopped. An old helper lacked the inputs for separate earlier and later references. Treat such a stop as **inconclusive**. Check the software first. Leave every existing archive and receipt untouched.

1. Work on a trusted, disposable offline Linux copy of **the software only**. Do this before compiling the helper. Keep any working installation separate. The script checks the exact [47b38ea3 software and test inputs](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/47b38ea3e9d303ff54e6335db6e792ad64be4bb0/docs/community-review/private-return), alongside the two scripts in this update. Use the same frozen source checkout as [the existing instructions](README.md#reproduce-without-joining-a-trial).
2. Run from `docs/community-review/private-return` of that disposable copy. Supply only the root of the **8a90899c reader source checkout** on descriptor 3. Never point either command at a participant directory. No network, package installation, user input or archive access is required during these checks.

```sh
set -eu
umask 077
ulimit -c 0
python3 -I -B check_software.py 3< "$FROZEN"
# Optional self-test on private temporary copies in /dev/shm
python3 -I -B test_check_software.py 3< "$FROZEN"
```

3. Look for `Source bytes agree. No archive read. No recovery, custody or origin verified.` **and** a successful exit. For a refusal or interruption, keep the original materials, check the named software version privately and stop. No logs, paths or other details need to be sent to anyone. Missing output cannot establish success.

The [source check](check_software.py) compares 24 review files with SHA-256 values and 26 reader dependencies listed in the pinned [manifest](reader-files.json). It refuses unexpected files in the Go build directory, including an already built binary. Use a clean source copy without removing existing work. This is a check of selected source bytes against a previously trusted tool. It does not authenticate itself, the checkout history, dependencies, system, time, operator or runtime. Trust in the tool and separation of the original observations are still external requirements.

The [self-test](test_check_software.py) passed with two clean matches and 56 refusals, including one change in each of the 50 files, a missing input, file and directory links, extra Go code and bad invocations. In a separate temporary copy the older helper stopped before any records opened, and restoring the exact file passed. The corrected local repeat of the original two examples reproduced the 120 outcomes above. The guard rejected 360 socket controls and found no changes to the fictional input trees. Neither run required real participant data.

## Repeat both fictional checks from source

**1 January 2027 UTC · Optional, one operator.** No one has to run this, keep a participation log, identify themselves or reply. No data collection or change to the held exercise. This checks whether the same public software reproduces the examples without a connection. It cannot show who kept a pre-outage archive.

A clean copy of the 26 reader dependencies was sufficient for reading, but the test that *creates* the examples stopped on a missing `photo-example.mjs`. Including the extra modules still left the sample data missing. The [launcher](run_examples.py) now checks the earlier source checker against its pinned bytes. It copies **24 review files, 26 frozen reader files, six example modules and five published fictional data files** to a new temporary directory. Those eleven additions are only for creating examples. A directory outside the list stays outside the copy. No existing file needs replacing.

Use a trusted, disposable offline Linux x86-64 environment as [described below](#how-to-repeat-the-test), with only loopback visible. Use a private tmpfs for `/dev/shm` that permits the Go tests to execute. If the system prohibits this, stop and keep the system policy. Use trusted Python, Node, Go, libseccomp and [previously checked local Go modules](SECOND-LEDGER.md). Inspect this copy separately. From this directory on the **software-only** checkout, before building anything, set `FROZEN` to the clean [8a90899c checkout](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/8a90899caae23809bcbf53d13bddfd853a092549) as above and `GOMODCACHE` to the absolute path of that offline module cache. Never supply someone’s archive.

```sh
set -eu
umask 077
ulimit -c 0
export GOMODCACHE
python3 -I -B test_run_examples.py 3< "$FROZEN" </dev/null
python3 -I -B run_examples.py 3< "$FROZEN" </dev/null
```

Require exit zero and each exact line in order.

```text
Fictional controls passed. No custody or recovery result.
Fictional cases only. 10 full matches, 96 expected stops and 14 file-only matches. No custody verified.
```

- The [controls](test_run_examples.py) changed each extra file, removed one, replaced it with a link and checked that an unlisted marker stayed behind. Altered, repeated or truncated messages, error output and a failed child after printing a result all stopped the comparison.
- Five more local invocations stopped with exit 2 and the same generic message. These used a missing directory handle, an extra argument, non-isolated Python, a relative cache path or the wrong source tree. No attempt involved a participant.
- After those checks, the clean build verified the modules, ran the Go tests and reproduced all 120 outcomes in the table above. This repeats the same cases. It adds no independent confirmations.

The outer filter applies before staging, Go verification, compilation and the examples. Node needs anonymous local [socket pairs](https://man7.org/linux/man-pages/man2/socketpair.2.html) for child communication. The outer process allows these pairs and route queries while blocking internet sockets, named local service connections and listening. Each actual reader still uses the stricter filter below. Private temporary storage can be monitored or swapped. These checks cannot guarantee host safety, anonymity, secure deletion, the absence of logs or the authenticity of an outside observation. A stopped or interrupted run is inconclusive.

## How to repeat the test

Use the [existing offline setup](SEPARATE.md#reproduce-on-disposable-inputs) through the Go build. Use a disposable Linux x86-64 system with only loopback visible, private memory-backed `/dev/shm`, no core files and trusted dependencies already installed. The optional test uses the system's `/usr/bin/python3` and [libseccomp 2](https://www.man7.org/linux/man-pages/man3/seccomp_rule_add.3.html). No network installer or account is required during the test. Use the examples only. Never point diagnostics at a participant folder.

```sh
set -eu
ulimit -c 0
umask 077
node separate_example.mjs "$FROZEN" --privacy-test
node replay_interop.mjs "$FROZEN" --witness-record --privacy-test
```

The [test runner](private_counts.mjs) starts each reader with a minimal environment. It compares the names, contents, link targets, file identity, permissions and modification indicators of its entire temporary example before and after each invocation. It keeps those comparisons in memory. Both examples check the exact one-line reader responses, exit codes and empty error stream. A missing library, failed launch, malformed output or interruption is inconclusive. Keep test logs private.

Before the reader opens the example, the [fixture guard](fixture_guard.py) restricts socket creation to Linux interface queries over `AF_NETLINK` with `NETLINK_ROUTE`. It denies connection, accept, listen, socket pair and asynchronous ring setup or use. The process restarts Python under the inherited [kernel filter](https://man7.org/linux/man-pages/man2/seccomp.2.html). Attempting to create IPv4, IPv6 and local stream sockets must return a permission error. The controls supply no destination. Missing restrictions stop the run. The two JavaScript readers retain their local interface checks. No system-call tracer runs in this test.

A preliminary count-only trace saw local name-cache lookups during Python startup and interface queries during the JavaScript checks. Some witness traces lost a worker during exit. Those traces are inconclusive and contribute **no** connection counts to the result. The final test asks whether reconstruction can finish under enforced restrictions. It does not establish how often an unrestricted process would try to connect.

## Limits

These controls cover only the disposable test process and its children. They do not isolate a compromised host, prove the absence of side channels, cover the network used to collect public records or establish participant anonymity. The comparison of files at entry and exit cannot certify an uninterrupted original save. The public evidence contains aggregate results only.

The first gate still requires separately held archives before an outage, an independently authenticated reference, a separate witness and an observed recovery while the builder and its fallbacks are offline. No participation or collection was arranged by this check.
