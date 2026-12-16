"""Offline preflight against a separately reviewed checkout and operator tools.
Use this on the trusted code machine. Never source settings from evidence media.
"""
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
from packet import HERE, digest, bytes_of, require

ROOT = HERE.parents[3]
EELS = "468054df5c91426c58d2334f06455ef6d8480be3d4b0731ee5f6839d75437fdd"
VERSIONS = {"node": "v24.20.0", "go": "go1.27.5", "eelsPython": "Python 3.12.16"}


def tree(src):
    data = hashlib.sha256()
    for f in sorted(src.rglob("*")):
        if "__pycache__" in f.parts:
            continue
        require(not f.is_symlink(), "unexpected source link")
        if f.is_file():
            data.update(f.relative_to(src).as_posix().encode() + b"\0" +
                        hashlib.sha256(f.read_bytes()).digest())
    return data.hexdigest()


def node_deps(root, locked, call):
    for folder, package, expected in [
            ("integration/local-console", "ethers", "6.16.0"),
            ("release/sepolia/browser", "ethers", "6.16.0"),
            ("integration/local-console/registration", "@noble/post-quantum", "0.8.0")]:
        filename = folder + "/package-lock.json"
        require(digest(bytes_of(root / filename)) == locked[filename], "dependency lock")
        package_path = root / folder / "node_modules" / package / "package.json"
        require(json.loads(bytes_of(package_path))["version"] == expected, "Node package version")
        if package == "@noble/post-quantum":
            call("node", "--input-type=module", "-e", "await import('@noble/post-quantum/ml-dsa.js')",
                 cwd=root / folder)
        else:
            call("node", "--input-type=module", "-e", "await import('ethers')", cwd=root / folder)


def check(observer=None):
    lock = bytes_of(HERE / "toolchain.sha256")
    locked = dict(line.split("  ")[::-1] for line in lock.decode("ascii").splitlines())
    require(len(locked) == 11 and len(lock.splitlines()) == 11, "dependency table")
    for file, expected in locked.items():
        require((ROOT / file).resolve().is_relative_to(ROOT) and
                digest(bytes_of(ROOT / file)) == expected, "different dependency lock")
    env = dict(os.environ, GOMAXPROCS="2", GOPROXY="off", GOWORK="off", CGO_ENABLED="0",
               GOTOOLCHAIN="local", GOFLAGS="", PYTHONNOUSERSITE="1")
    for key in ("NODE_OPTIONS", "NODE_PATH", "PYTHONPATH", "PYTHONHOME"):
        env.pop(key, None)

    def call(*args, cwd=ROOT):
        return subprocess.check_output(args, env=env, cwd=cwd, stderr=subprocess.DEVNULL,
                                       timeout=300, text=True).strip()

    binary = Path(env["CAW_ETHREX"])
    python = Path(env["CAW_EELS_PYTHON"])
    source = Path(env["CAW_EELS_SOURCE"])
    require(all(f.is_absolute() for f in [binary, source, python]), "absolute locations only")
    recorded = env["CAW_ETHREX_SHA256"]
    require(re.fullmatch("[0-9a-f]{64}", recorded) and
            recorded == digest(binary.read_bytes()), "unrecognized Ethrex")
    require(tree(source) == EELS, "different EELS source")
    versions = dict(node=call("node", "-v"), go=call("go", "env", "GOVERSION"),
                    eelsPython=call(python, "-I", "-B", "-V"))
    require(versions == VERSIONS, "different engine toolchain")
    node_deps(ROOT, locked, call)
    if observer is not None:
        require(observer.is_absolute() and observer.resolve() != ROOT, "separate checkout")
        call("node", "--input-type=module", "-e",
             "import {requireObserver} from './release/sepolia/replay/portable-inputs/measure.mjs';"
             "requireObserver(process.argv[1])", str(observer))
        node_deps(observer, locked, call)
    for directory in ["geth", "onboard/chain"]:
        result = call("go", "mod", "verify", cwd=HERE.parent / directory)
        require(result == "all modules verified", "unverified Go dependencies")
    call(python, "-I", "-B", "-c", """
from importlib.metadata import version
from pathlib import Path
import sys
for row in Path(sys.argv[1]).read_text().splitlines():
    if '==' in row:
        name, expected = row.split(' ')[0].split('==')
        if version(name) != expected:
            raise ValueError('package mismatch')
""", HERE.parent / "diverse/eels/requirements.lock")
    return dict(versions=versions, packagingPython=sys.version.split()[0],
                eelsPythonBinary=digest(python.read_bytes()), eelsSource=EELS,
                ethrexLocalSha256=recorded, locks=digest(lock), verifiedGoModules=2,
                nodeTreesPerCheckout=3, observerDependencies=observer is not None,
                scope="LOCAL_TOOLCHAIN_CHECKS", trustedOperatorEstablished=False,
                isolatedMachineEstablished=False, credentialOrWalletRequired=False)


if __name__ == "__main__":
    try:
        args = sys.argv[1:]
        require(not args or (len(args) == 2 and args[0] == "--observer"), "preflight usage")
        print(json.dumps(check(Path(args[1]) if args else None), indent=2))
    except Exception as e:
        raise SystemExit("INCOMPLETE offline toolchain: " + type(e).__name__ +
                         ". Check the three Node installs per checkout, the reviewed tools and locks.") from None
