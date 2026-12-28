# Check the station before taking custody

This optional Linux check helps the operator spot ways of reaching a spare copy before sharing a screen with W. It never records a file, changes the network, stops a guest or retrieves an archive. It cannot approve a station, verify custody, establish an outage or replace a witness.

Use the [full checklist](../WITNESS-DAY.md#0--all--verify-the-stations) and the agreed reader revisions. Keep the operating system, the host and its owner in control. Never weaken a permission, remove someone’s mount or shut down a shared system for this check.

### Each participant

Review [the source](station-check.mjs) independently. Run on the dedicated Linux guest, in an ordinary unprivileged shell **outside** the trial’s per-command wrapper. Use the reviewed Node 24.20.0. No packages or arguments are needed. Keep the output private. Run it before import, after the cold return and at cutoff, alongside the manual checks.

```sh
node station-check.mjs
```

- **STOP_AND_REVIEW** (exit 2) means there is a reason to pause or an unreadable view. Check the condition privately with W. A warning can result from platform restrictions even on an isolated machine. The witness can still use the existing manual procedure when the relevant host controls are independently visible. If the observation cannot be completed safely, defer the exercise. Never seek root access to make a warning go away.
- **NEEDS_WITNESS** (exit 0) means the narrow check found no flag in the accessible tables. W must still see the relevant host controls and check the live guest, attached storage, power, isolation and timing. A normal return code does not permit a shutdown.

### What the warning means

| Warning | Check privately |
| --- | --- |
| LINUX_REQUIRED, PRIVILEGED_OR_WRAPPED | Confirm the guest and the ordinary shell. An isolated command can hide a connected machine. |
| NETWORK_VIEW_DIFFERS, MOUNT_VIEW_DIFFERS | The shell and the visible guest init process have different views. Check the effective controls outside the wrapper. |
| NAMESPACE_UNREADABLE, INTERFACES_UNREADABLE, MOUNTS_UNREADABLE | An inspection was denied, unsupported, incomplete or malformed. No absence can be inferred. |
| EXTRA_INTERFACE | An interface other than loopback remains visible, even if it has no assigned address. Verify real separation at the VM controls. |
| SHARE_OR_USERSPACE_MOUNT, LOCAL_SUBTREE_OR_REPEAT, OTHER_FILESYSTEM | Inspect nonstandard mounts, redirected drives, shared trees, overlays and local alternatives. An unusual filesystem is not proof of a leak. |
| HOST_INTEGRATION_HINT, PROXY_OR_FORWARDING_HINT | Check for host interop, inherited connections and forwarding. An environment name is only a hint. |

The check compares the calling process with the PID 1 visible in its environment. It reads the kernel’s [interface counters](https://man7.org/linux/man-pages/man5/proc_pid_net.5.html), [mount tables](https://man7.org/linux/man-pages/man5/proc_pid_mountinfo.5.html) and [namespace links](https://man7.org/linux/man-pages/man7/namespaces.7.html). The paths are fixed. It checks for the presence of specific environment variable names. The result never includes their values, raw links, drive names, mount locations, network addresses, account details or exception text.

A container may hide the real host from both views. An extra disk, a local copy, a passthrough socket, Windows access to the guest, clipboard integration, caches or another device can still provide a fallback. Inspect both directions. A matching network namespace does not establish that a machine is disconnected. On [WSL](https://learn.microsoft.com/en-us/windows/wsl/wsl-config), review host integration as well as effective mounts and network controls. The witness must be able to see the whole agreed restart boundary. A terminal closing on its own is insufficient.

### Repeat the controls

```sh
node --test station-check.test.mjs
```

The tests supply invented kernel views in memory. They cover a clean example that still needs a witness, a namespace that hides an interface, remapped shares, denial of access, unreadable tables and redaction. The command-line program accepts no path, role or input file.

### Result on 28 December 2026

All ten fixture checks passed on Linux with Node 24.20.0 and on Windows with Node 24.22.3. A separate Linux run checked a shared development guest twice, first inside a command-only network namespace and then in its ordinary shell. Both stopped with exit 2. Visible flags included an extra interface and shared storage. Some views were unreadable. The wrapped run also flagged the shell itself. No archive was opened, no adapter or mount was changed and nobody restarted a system. This refusal control concerns only that development guest.

The file reviewed here is `station-check.mjs`, SHA-256 `bd6230345af085b73e1622a93363037cc8025a8277b6318671e029275808cd54`. A checksum identifies bytes. Review the source and its origin separately.
