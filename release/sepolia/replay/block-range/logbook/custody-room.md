# Reopen one copy with the other computers out of reach

**Optional Linux reader for a new round. Independent custody and witnessed outage are still pending.** The [earlier invitation](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/issues/73) stands as agreed. No one needs to redo an old capture or take down a service for this test.

A can see just A's retained archive and private working directory. B can see just B's. The witness has a separate log and no archive mount. Each command starts a new process in its own network, mount, PID, IPC and user namespaces. Only loopback may be present. The source files are an allowlist of read-only modules. The only additional files visible are the runtime, system libraries, private process and device views. No builder checkout, server or RPC address is needed inside the reader. No account name is accepted on the wire. Both holders can recover the entire book without the other or the witness.

## Reproduce with nobody else involved

Use this directory on a Linux system with an unprivileged user, Node 24 (standalone distribution), Python 3, bubblewrap, util-linux and iproute2. This was checked with Node 24.20 and bubblewrap 0.6.1. The host must allow nested unprivileged namespaces. If a local security policy disables them, use another isolated guest that permits them. Do not weaken a host policy or run as a privileged host user.

~~~sh
umask 077
unshare -rn bash -ec 'ip link set lo up; python3 -I -B custody-room.test.py'
~~~

The example builds a public invented 12-block chain and captures both formats on private loopback before opening the rooms. There is no external connection. The receiver and witness then start separately for each step. The example uses disposable space, invented times and one host. [Recorded checks](custody-room.local.json) include two additional retained 170-block practice histories. No raw account data are published. The historical copies are not required to rerun this example.

## Use one role on your own machine

Start with [the intake](custody-intake.md), [separate reference](custody-reference.md), [prior restart](custody-window.md), [outage rules and clock bounds](custody-witness.md), and [both sealed answers](custody-first.md). These are still required. Record each independently obtained digest before opening its corresponding file. Compare the exact checkout and Node binary by a separate authenticated route before handing them any private data. This runner does not verify its own distribution or establish who controls the host.

Set up one fresh ordinary local directory for this role's notes. Use 0700 directories and private 0600 files. Use real absolute paths without whitespace, aliases or symlinks. The directory and the archived data must be disjoint. Preserve the original absolute archive path that the inventory card binds. The witness uses a literal dash in place of an archive. A uses record streams, B uses a directory of responses. Keep request and output files outside these mounts. Do not store the earlier independent pins beside the data they verify.

~~~bash
set -euo pipefail
set +x
set -C
umask 077
# ROLE is a, b or witness. ROOT is an absolute path or the witness dash.
# REQUEST is private. RESULT must be a new file on each invocation.
python3 -I -B custody-room.py "$ROLE" "$ROOT" "$NOTES" < "$REQUEST" > "$RESULT"
~~~

No secrets on the command line. The role and local paths can still be seen by the host. Use private machine accounts and trusted parent directories, no other writers, no tracing or shared logs. An input or output terminal, public file, reused nonempty output, missing mount, wrong pin, unexpected field or unsupported role stops the operation. Preserve any interrupted log. A rejection prints a generic message, exits 2 and writes no JSON. Do not substitute a new pin or guess a smaller clock error to get through.

## Request and file order

Send one UTF-8 JSON object of at most 8 KiB on standard input. All fields, including milliseconds, are strings. Only the listed fields are accepted. The [example](custody-room.test.py) shows the complete practice sequence. Use separate private channels to compare original pins, not a value taken from the incoming file.

* Start with `{"op":"probe"}` on each machine. Confirm the expected read-only or absent archive and just loopback. This describes only the child process. Check durable media and actual isolation separately.
* **Base** means `kind round reference`. Use the common agreed round and the independently authenticated fingerprint. Only `trial-paths` is eligible for observed work. `example-paths` and `trial-legacy-zero` are for practice only.
* **Attendance** means Base plus `revision cardPin a b seal`. Use the exact 40-character commit, the holder's separately saved inventory digest, both offers in order and their seal. Each holder installs their earlier exact `card.json` in their own notes. The witness never gets it.
* **Private** means Attendance plus `issued challenge backup`. Use the witness's saved issue digest and challenge, and the holder's own earlier backup digest. Do not send the backup digest to a peer.

| Role and op | Fields in addition to op | Result to retain or pass privately |
| --- | --- | --- |
| A or B, select | Base + backup + name | One name and its history from this copy only. Use the private request file. Never put the name on a command line or a witness card. |
| A or B, solo | Base + backup | Private reconstructed book. Works without a witness, pair or challenge. Never exchange it. |
| A and B, attend | Attendance | Save outputs at the witness as a-arrival.json and b-arrival.json. |
| Witness, lock | run revision kind round reference a b seal error | Set run to practice or observed. Save nextPin independently. |
| Witness, arm then stopped | prior error observation | Supply the immediately previous nextPin and a defensible uncertainty in ms. Use practice in a drill. For an observed run require the actual facts specified below. |
| Witness, issue | prior error | Keep nextPin as issued. Send that digest and challenge privately. |
| A and B, hold | Private | Keep blind.json and local.json. Give the witness a-first.json and b-first.json before either answer is known. Same inputs can reopen a completed hold. |
| Witness, freeze | issued error | Keep pairPin separately. Give the identical frozen.json to both holders. Each compares the full pairPin with both other people. |
| A and B, release | Private + pairPin | Install frozen.json locally first. Exchange only response after both checks. |
| A and B, report | Attendance + challenge peer | Supply the other response as peer. Save the output as outcome.json in your notes. Copy it to the witness as a-report.json or b-report.json. |
| A and B, open | Private + pairPin | Give only the witness a-opening.json and b-opening.json. |
| Witness, review | prior error | Use the original issued pin as prior. Keep finalPin separately. |
| Witness, audit | issued pairPin finalPin | Recheck the original five records, both commitments and openings. Keep the original audit and all failures. |

For an observed attempt the observer must personally establish both reopens before using `prior-reopens-observed`, and the actual loss of the builder and its fallbacks before `builder-and-fallbacks-offline`. Do not schedule a cutoff on the strength of a rehearsal. Each time interval must begin strictly after the preceding one ends. A clock uncertainty of 1,000 ms on each event requires **more than** 2,000 ms between their recorded centers. Record missing observations as incomplete.

## Limits

Each holder still trusts their kernel, runtime, parent process, private directories and verified software. An operator who controls both guests can stage this entire exercise. Matching answers cannot establish separate control, an authenticated chain origin, prior possession, an actual outage, public finality or freedom from collusion. An isolated read does not prove data will remain available. Report only the [agreed totals and first failure](custody-first.md#what-to-retain). Keep the raw responses, names, pins, paths, incoming files and all timestamps private.
