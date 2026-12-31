# Does checking the archive require a network connection?

**31 December 2026 UTC · Optional regression test with fictional files.** [Recovery is still on hold](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/103). The pinned reader, observation procedure and schedule have not changed. No one needs to identify themselves, rerun a rehearsal or send anything.

In the [local result](privacy-results.json), all ten valid replays still worked when the operating system prevented new internet and local service connections. The rejected inputs stopped for the same cases as the [ordinary runs](SEPARATE.md). The test generated every archive, observation, clock and witness record itself.

| Synthetic check | Reader runs | Full matches | Expected stops | File checks only | Socket controls refused |
| --- | ---: | ---: | ---: | ---: | ---: |
| Archive before witness records | 70 | 4 | 66 | 0 | 210 |
| Witness records and comparison controls | 50 | 6 | 30 | 14 | 150 |

Fourteen histories deliberately carry matching replacement file receipts. Their file-only checks succeed and the corresponding full replays refuse them. Do not count the file checks as recovered histories.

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
