# Check a recovery on your own time

**Priority 1 · Independent funded recovery is on hold / not yet independently witnessed.** [Start with one fictional name](ONE-NAME.md) to see what each transfer carried. No schedule, files or public response needed.

You can help [without joining the live rehearsal](../role-report/README.md). Can two folders still open the same history after the local source stops? Can you tell which folder lost a proof?

Use a reviewed, disposable copy of this revision. All records and reference values here are invented. **Keep real archives, names, private delivery routes, keys and witness files away from this check.** No chain, account, wallet, deposit, package installation or meeting is needed. Stop if the tools or isolation are unavailable.

## Start with one command

From the root of the reviewed checkout, with an ordinary account, Node 24 and a clean environment, run this in a terminal or PowerShell. It takes no arguments. The tests use in-memory responses and read the checkout. They open no listener and write no files. Disconnect the machine if you need to enforce offline operation. The command alone cannot verify host isolation.

~~~sh
node --permission --allow-fs-read=. release/sepolia/replay/block-range/logbook/return-lab/read.mjs
~~~

Expect this last line on [these inputs](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/tree/0baa88e5425406fcd684da9ffe588e8e45fe74e9/release/sepolia/replay/block-range/logbook).

> Software only · invented records · source 14/14 · stored 18/18 · transfer 5/5 · total 37/37 · checks passed · no custody or outage claim

The three groups check the [limited source](../SOURCE-WINDOW.md), [saved records](../STORED-SOURCE.md) and [funded transfers](../transfer-boundaries.test.mjs). The first incomplete group and number help locate a difference. A missing file, skipped case or partial run cannot give a pass. To check the short report itself, run this separately.

~~~sh
node --permission --allow-fs-read=. --test --test-isolation=none --test-reporter=tap release/sepolia/replay/block-range/logbook/return-lab/summary.test.mjs
~~~

## Try the interruption on Linux

Optional. This part runs the actual file and socket commands as child processes. It needs a disposable Linux environment with Node 24, Bash, `ip`, nested user and network namespaces and private space in `/dev/shm`. Start unprivileged with the reviewed checkout as the working directory. Use an ordinary shell session, with no proxy or injected Node settings. The commands give the test its own loopback interface and drop namespace root before running Node. If the host disallows this, report where you stopped. Leave the host's security settings alone.

~~~bash
set -eu
umask 077
test "$(id -u)" -ne 0
p=release/sepolia/replay/block-range/logbook/return-lab
n=$(command -v node)
test -x "$n"
for mode in cli interrupted; do
  env -i PATH=/usr/bin:/bin:/usr/sbin:/sbin LANG=C.UTF-8 TMPDIR=/dev/shm \
    unshare -Urn bash -ec 'ip link set lo up
      exec unshare --user --map-user=1000 --map-group=1000 "$@"' \
    _ "$n" "$p/run.mjs" "$mode"
done
~~~

The [test source](inputs.mjs) serves only its saved responses. The [temporary local connection](route.mjs) emulates the reader's endpoint inside the isolated environment. It has no external destination. There are no user-specified paths or addresses. Only the process's own temporary tree is removed at exit. No existing service is stopped.

1. The source must reject a different end reference before it opens the socket. Both fresh folders then collect the same 68 distinct reads. The uninterrupted case uses 72 calls per folder.
2. In the interrupted case, the first folder stops on request 14. The second stops while requesting a proof for block 12. Restarting the commands takes the two totals to 76 and 73 calls. The second folder reuses six proof groups.
3. All test listeners and source processes finish. The source directory changes location. Only now does each folder answer a fixed test challenge and select a name locally. The answers and recovered views must agree. The original writer, holder and payment recipient at the time of the action have separate checks.
4. An altered outside reference must fail. The test sets aside one proof at height 12. Only the affected folder should refuse to open. No peer repairs it.

See [the original measurements and first problems](results.json). In both cases each folder checks 17 blocks, 24 receipts, three posts, two names and two transfers. All five account values are positive and preserved through each transfer. These checks cover the history in the example. They do not authenticate the starting point, prove transaction association or show a real loss of service.

## Leave one small report

Keep exact results privately. If you want to help publicly, use [#116](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/pull/116). The public revision and first incomplete check or outcome are sufficient. Share broad platform details only if useful and safe. A combination of machine, runtime and time can single someone out. You do not have to link a public account to a rehearsal role. Keep paths, account details, timestamps, logs, screens and contacts private. Preserve disagreements and the first failure even after a retry.

> Software only · public revision … · published example or other reader … · result or gap … · shared dependency or unresolved difference …

Two runs with the same reader and input can catch a difference between environments. They share the same assumptions. Only [the witness procedure](../WITNESS-DAY.md) can address who held which copy before the loss, cold restarts, separate observation, the actual cutoff and a fresh challenge in that rehearsal. Independent custody of ordinary node history remains open.
