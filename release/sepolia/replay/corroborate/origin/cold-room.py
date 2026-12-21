"""Run the Sepolia comparison with only the designated evidence files and trusted dependencies.
Linux only. The operator controls the machine, software and input paths.
"""
from pathlib import Path
import os
import shutil
import stat
import subprocess
import sys
import tempfile

HERE = Path(__file__).resolve().parent
PROJECT = HERE.parents[4]
ORIGIN = str(HERE.relative_to(PROJECT))
ENTRY = "/read/" + ORIGIN + "/"
CODE = """
integration/local-console/package.json
public/bounded-json.mjs
reference/ethereum-state-proof.mjs
reference/keccak256.mjs
release/sepolia/observer/checkpoint-store.mjs
release/sepolia/observer/finality.mjs
release/sepolia/observer/headers.mjs
release/sepolia/observer/state.mjs
release/sepolia/observer/transport.mjs
release/sepolia/observer/witnesses.mjs
release/sepolia/pilot/funding.mjs
release/sepolia/pilot/roots.mjs
release/sepolia/replay/accounts/sources.mjs
release/sepolia/replay/beacon/first.mjs
release/sepolia/replay/beacon/header.mjs
release/sepolia/replay/corroborate/advance.mjs
release/sepolia/replay/corroborate/bridge.mjs
release/sepolia/replay/corroborate/continue.mjs
release/sepolia/replay/corroborate/lineage.go
release/sepolia/replay/corroborate/origin/cold-holder.mjs
release/sepolia/replay/corroborate/origin/collect.mjs
release/sepolia/replay/corroborate/origin/holder-window.mjs
release/sepolia/replay/corroborate/route.mjs
release/sepolia/replay/corroborate/window.mjs
release/sepolia/replay/corroborate/witness.mjs
release/sepolia/replay/diverse/bridge.mjs
release/sepolia/replay/diverse/checkpoint.mjs
release/sepolia/replay/diverse/engines.mjs
release/sepolia/replay/diverse/request.mjs
release/sepolia/replay/geth/go.mod
release/sepolia/replay/geth/go.sum
release/sepolia/replay/independent/acquire.mjs
release/sepolia/replay/independent/anchor.mjs
release/sepolia/replay/onboard/chain/go.mod
release/sepolia/replay/onboard/chain/go.sum
release/sepolia/replay/onboard/chain/main.go
release/sepolia/replay/onboard/checkpoint.mjs
release/sepolia/replay/onboard/history.mjs
release/sepolia/replay/onboard/source.mjs
release/sepolia/replay/onboard/stateless.mjs
release/sepolia/replay/receipts/checkpoint.mjs
release/sepolia/replay/receipts/compare.mjs
release/sepolia/replay/receipts/ordered.mjs
""".split()


def need(ok):
    if not ok:
        raise ValueError("input")


def file(path, maximum):
    name = Path(os.path.abspath(path))
    info = name.lstat()
    need(name.resolve(strict=True) == name and stat.S_ISREG(info.st_mode)
         and info.st_nlink == 1 and 0 < info.st_size <= maximum)
    return str(name)


def inputs(argv):
    cmd = []
    files = []
    extra = []

    def data(path, pin, limit):
        name = file(path, limit)
        need(name not in files)
        files.append(name)
        cmd.extend(["/input/" + str(len(files)), pin])

    if argv[:1] == ["advance"]:
        _, mode, when, margin, *pairs = argv
        local = mode in ("current", "historical")
        need(local or mode in ("control", "historical-control"))
        cmd.extend(["advance-held.mjs", mode, when, margin])
        limits = [1024, 1 << 19, 1 << 19] + ([4096] if local else []) + [1 << 20, 1 << 20]
        need(len(pairs) == 2 * len(limits))
        for i, size in enumerate(limits):
            data(pairs[2*i], pairs[2*i+1], size)
        extra = [ORIGIN + "/" + name + ".mjs" for name in
                 ("advance-held", "advance-source", "operator", "observers", "header",
                  "follow", "bind", "execution-paths")]
    elif argv[:1] == ["restart"]:
        _, mode, path, pin, parent, head, when, margin = argv
        need(mode == "historical")
        cmd.extend(["advance-restart.mjs", mode])
        data(path, pin, 1 << 20)
        cmd.extend([parent, head, when, margin])
        extra = [ORIGIN + "/advance-restart.mjs"]
    else:
        mode, source, pin, when, margin, proof, digest, history, check = argv
        need(mode in ("historical", "current"))
        cmd.extend(["cold-holder.mjs", mode])
        data(source, pin, 1024)
        cmd.extend([when, margin])
        data(proof, digest, 1 << 20)
        data(history, check, 1 << 20)
    cmd[0] = ENTRY + cmd[0]
    return cmd, files, extra


def run(argv):
    need(sys.platform == "linux")
    cmd, evidence, extra = inputs(argv)
    os.umask(0o077)
    node, go, box = [shutil.which(x) for x in ("node", "go", "bwrap")]
    need(node and go and box)
    args = [box, "--unshare-all", "--new-session", "--die-with-parent",
            "--cap-drop", "ALL", "--clearenv", "--proc", "/proc", "--dev", "/dev",
            "--ro-bind", str(Path(node).resolve()), "/bin/node"]
    for d in ("/lib", "/lib64", "/usr/lib"):
        if Path(d).is_dir():
            args.extend(["--ro-bind", d, d])
    for rel in CODE + extra:
        args.extend(["--ro-bind", file(PROJECT / rel, 2 << 20), "/read/" + rel])
    modules = "integration/local-console/node_modules"
    src = PROJECT / modules
    need(src.resolve(strict=True) == src and src.is_dir())
    args.extend(["--ro-bind", str(src), "/read/" + modules])
    for index, path in enumerate(evidence, 1):
        args.extend(["--ro-bind", path, "/input/" + str(index)])
    env = dict(os.environ, GOPROXY="off", GOTOOLCHAIN="local", GOFLAGS="", GOWORK="off")
    root, mod = subprocess.check_output([go, "env", "GOROOT", "GOMODCACHE"], env=env,
                                        text=True, timeout=15).splitlines()
    for src, dest in ((root, "/go"), (mod, "/modules")):
        need(Path(src).is_absolute() and Path(src).resolve(strict=True) != Path("/"))
        args.extend(["--ro-bind", str(Path(src).resolve()), dest])
    with tempfile.TemporaryDirectory() as scratch:
        args.extend(["--bind", scratch, "/tmp"])
        for k, v in {"GOROOT": "/go", "GOMODCACHE": "/modules", "HOME": "/tmp",
                     "GOCACHE": "/tmp/cache", "GOPATH": "/tmp/work", "GOMAXPROCS": "2",
                     "GOPROXY": "off", "GOTOOLCHAIN": "local", "CGO_ENABLED": "0",
                     "GOENV": "off", "GOWORK": "off", "PATH": "/go/bin:/bin"}.items():
            args.extend(["--setenv", k, v])
        args.extend(["--chdir", "/read", "--", "/bin/node", *cmd])
        subprocess.run(args, check=True, stdin=subprocess.DEVNULL, timeout=420)


if __name__ == "__main__":
    try:
        run(sys.argv[1:])
    except (ValueError, OSError, subprocess.SubprocessError):
        sys.exit("INCOMPLETE. Check isolation, runtime caches and separate input files.")
