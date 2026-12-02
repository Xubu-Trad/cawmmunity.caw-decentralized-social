# OI-09 independent executor reproduction

**Scope result:** `PASS_WITHIN_SCOPE` for the three documented check groups at the pinned source and toolchain on Linux. OI-09 remains **OPEN**. This is evidence from ahdmesh with AI-assisted execution in ChatGPT Work.

## Source and environment

| Reference | Commit | Git tree |
|---|---|---|
| Documentation contribution baseline | `d7259a54141e2304ac82e6a30420c99c2097cff9` | `415af78fa74f812bbe12cae627383f4ebc609bb3` |
| Maintainer-selected execution reference | `d047704b19898dfa3f13e87bf8e7ac4a92c99f6c` | `123f062e3ab729e50e784b6952f7bf72dc8add3e` |

The reviewer fetched the exact commits from the public GitHub repository into a newly initialized local repository. Raw commit bytes, both tree identities, the three assigned handoff document blobs and the five assigned executor blobs matched. The locally generated source TAR contains all 634 tracked files. Each TAR member’s bytes and executable mode were checked against the committed Git entries. The archive is 32,450,560 bytes with SHA-256 `865e60ae625e82e18f7beeb70aa65cf29798b2a1d814760a43e80f6ffae45f20`. Tracked worktree content matched before and after execution.

The handoff and original receipt exist on the documentation baseline. Compared with the selected execution reference, the baseline also updates the operator-independence document and adds seven execution-engine files outside the three documented commands. The pinned package, lockfile and three check scripts match the handoff. The owned-process and fresh-process documents describe separate procedures and historical results.

| Tool or platform | Observed identity |
|---|---|
| Work environment | Debian GNU/Linux 13 (trixie), Linux 6.18.64, x86_64 |
| Git | git version 2.56.1 |
| Node.js | 24.20.0, npm `node-linux-x64@24.20.0`, executable SHA-256 `89af8424dd53e560b1933f87ba650d8bf57c83ca5a04600eefb31f416aabbae7` |
| pnpm | 11.25.0, npm `pnpm@11.25.0`, entry point SHA-256 `ff3224d46b47fbb24a7e9fe15fededef7e00892d07d4e376b6762d4899906bfd`, bundled launcher SHA-256 `ddc64218bc85fb88d28b5def06eb01fafb39cb67f7a9465ce736456658cc7f11` |
| Local pnpm shell wrapper | SHA-256 `78fa0c07ab849ffa4e916cdd71497c43c02550d7a85a39b4ce87aa5b51114cc3` |

Runtime tarballs were fetched from the public npm registry and checked against the registry’s SHA-512 integrity metadata. This establishes which distribution bytes the reviewer installed. Runtime signer identity and hardware attestation remain unverified.

## Reproduction instructions

Use the pinned handoff and verify the two Git tree IDs shown above. On Linux, confirm the actual Node.js and pnpm executable identities and start with an empty dependency store. Run the following in a disposable checkout with Node 24.20.0 and pnpm 11.25.0 on `PATH`.

```sh
git init oi09-source
git -C oi09-source fetch --no-tags --depth=1 https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social.git d7259a54141e2304ac82e6a30420c99c2097cff9 d047704b19898dfa3f13e87bf8e7ac4a92c99f6c
git -C oi09-source checkout --detach d047704b19898dfa3f13e87bf8e7ac4a92c99f6c
git -C oi09-source rev-parse HEAD 'HEAD^{tree}'
git -C oi09-source archive --format=tar HEAD > selected-source.tar
sha256sum selected-source.tar
git -C oi09-source status --porcelain --untracked-files=no
cd oi09-source/experiments/execution-engine
unset NODE_PATH NODE_OPTIONS NODE_COMPILE_CACHE
export pnpm_config_store_dir="$(mktemp -d)"
export pnpm_config_cache_dir="$(mktemp -d)"
export pnpm_config_registry=https://registry.npmjs.org/
pnpm store path
pnpm install --frozen-lockfile --ignore-scripts
node --max-old-space-size=256 selected-executor-check.mjs ../..
node --max-old-space-size=256 executor-result-check.mjs ../..
node --max-old-space-size=256 owned-output-check.mjs ../..
git hash-object --no-filters pnpm-lock.yaml
git status --porcelain --untracked-files=no
```

Keep the three stdout/stderr streams and process exit codes individually. The historical lockfile uses blob `f4da55cc56a563d9070ec434eccf4fcd1b984d3f`. Both definitive installs exited 0 with lifecycle scripts suppressed and a separate initially empty store and cache. pnpm reported 17 packages downloaded and zero reused in each. All five direct EthereumJS dependencies resolved to 10.1.3. The full dependency inventory is part of the retained evidence. A package listing and lockfile hash establish scoped installation evidence. Loaded module attestation remains false.

For the fresh-directory control, prepare a second detached worktree at the same commit and repeat with its own empty store, cache and `node_modules`. Both runs used the same Git object acquisition and registry. For the offline control, install first and apply a verifiable socket-denial boundary before starting the three Node processes. Check that the boundary denies socket creation before interpreting the results.

## Results

| Check group | Expected | Observed | SHA-256 of full stdout |
|---|---:|---|---|
| Selected Executor Check | 13/13 | 13/13 in each of primary, fresh and offline. Exit 0 in all three. | `fe2b06ccab1c8caf6d457b357ba109e5d388e8053d67f10ba46956c1402d66ab` |
| Executor Result Check | 28/28 | 28/28 in each of primary, fresh and offline. Exit 0 in all three. | `e39f6b8099d18608660487f6dcf5f9bacebc65687d3628b0129ad2b07212c445` |
| Owned Output Check | 9/9 | 9/9 in each of primary, fresh and offline. Exit 0 in all three. | `2721c0c9d03dc76848be62f4c6a5a2067649f75487d7583157f5889d2551cc82` |

The selected executor freshly replayed five local fixtures and ran eight associated assertions. The result inspector inspected a retained result and synthetic variants. The owned-output check used synthetic transport inputs. Aggregate stdout and a successful exit establish that the sequential assertions were reached. The programs emit individual fixture rows for five fresh replays and aggregate counts for the remaining assertions.

| Fixed fixture | Receipt status | Observed kind | Receipt gas (hex) | Observed gas (decimal) |
|---|---|---|---|---:|
| transfer | 0x1 | execution-completed | 0x5208 | 21000 |
| contract | 0x1 | execution-completed | 0x659c | 26012 |
| revert | 0x0 | execution-reverted | 0x65a2 | 26018 |
| clear | 0x1 | execution-completed | 0x52d6 | 21206 |
| cap | 0x1 | execution-completed | 0x60ea | 24810 |

An independent Python comparison derived expected kinds and decimal gas from the pinned fixture receipts. It also checked the fixture transaction indexes and header gas and rehashed the selected manifest entries. The comparison established agreement with the committed captures. Gas was computed by the selected EthereumJS executor.

| Manifest | Entries checked | SHA-256 |
|---|---:|---|
| source | 21 | `81c71fc5cbeda8eebe8207a3a4a83320a796df5946d2d6017c8f06114a65ec0f` |
| executorSelection | 2 | `73f50a25dced2047c87c30a4337bcdd6a9730c1352c2164ee998ae36df55fc50` |

The reviewer confirmed rejection for the wrong source digest, wrong executor-selection digest, changed required source bytes supplied through a disposable read callback, and mismatched request ID. The documented structurally valid gas variant retained `executionAuthenticated: false`. The synthetic transport check also rejected changed or truncated result bytes, missing or malformed marker sequences, and failed or interrupted completion.

The offline repeat used a process-local Linux seccomp filter after dependencies were acquired. IPv4, IPv6 and Unix stream and datagram socket creation each failed with `EPERM` before the Node process launched. Socket I/O syscalls, `io_uring` and `pidfd_getfd` were also denied, and inherited non-stdio file descriptors were closed. This is evidence for the test processes on the observed platform. The offline lane used the fresh directory and its existing frozen dependencies.

## Boundaries and unexpected observations

- The first run used the Work-provided pnpm launcher and workspace store despite the supplied npm-style setting. The two definitive runs used the npm-distributed pinned launcher, confirmed separate store paths and cleared inherited Node loader options. An intermediate run inherited the host `NODE_PATH` and is retained separately in the evidence.
- Network namespace creation returned `Operation not permitted`. The process-local seccomp repeat supplied the observed offline evidence.
- Windows supervisor status is **NOT_RUN**. Its Windows job controls and limits remain required. The selected Linux fixture produced 26,012 gas independently of the maintainer’s historical Windows supervisor observation.
- GitHub supplied the public source and the npm registry supplied the toolchain and dependencies. Both checkouts used the same host and executor implementation. The Python receipt and manifest comparison is independent of the executor’s check script, with shared fixture expectations from the pinned source.
- Source and executor manifest matching, installation inventory and retained record consistency were observed. `loadedModulesAttested`, `installedEngineAttested`, `executionAuthenticated`, `stateRootRecomputed` and `productionAccepted` remain false in the applicable outputs. Cryptographic execution proof and production deployment remain outside the established scope.

The companion receipt preserves the template’s fields. The template demonstrates only `NOT_RUN`. `PASS_WITHIN_SCOPE` is the proposed reviewer status for this completed bounded run. The maintainer’s accepted completed status vocabulary remains to be confirmed. The proposed contribution contains this document and a new reviewer receipt. OI-01 and OI-09 remain OPEN. The retained evidence was separately checked for archive integrity, fixed-source identity, fixture and manifest consistency, and recorded execution results; this check did not rerun the executor. The companion public evidence archive `CAWmmunity_OI09_R01_PUBLIC_EVIDENCE.zip` is intended to accompany this contribution. Evidence paths in the reviewer receipt are relative to the root of that archive, not the repository checkout. See the archive’s `REPRODUCE_ADDITIONAL.md` for the process-local socket-denial and reviewer-control recipes.

[Maintainer handoff](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/d7259a54141e2304ac82e6a30420c99c2097cff9/docs/INDEPENDENT_EXECUTOR_REVIEW.md) · [Original receipt template](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/d7259a54141e2304ac82e6a30420c99c2097cff9/docs/reproduction/EXECUTOR_REVIEW_RECEIPT.json) · [Windows supervisor contract](https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/d7259a54141e2304ac82e6a30420c99c2097cff9/docs/OWNED_EXECUTOR.md)
