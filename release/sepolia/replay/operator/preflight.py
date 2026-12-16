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


def check():
    lock = bytes_of(HERE / "toolchain.sha256")
    locked = dict(line.split("  ")[::-1] for line in lock.decode("ascii").splitlines())
    require(len(locked) == 10, "dependency table")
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
    for folder in ["integration/local-console", "release/sepolia/browser"]:
        version = call("node", "-p", "require('./node_modules/ethers/package.json').version", cwd=ROOT / folder)
        require(version == "6.16.0", "wrong ethers")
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
                scope="LOCAL_TOOLCHAIN_CHECKS", trustedOperatorEstablished=False,
                isolatedMachineEstablished=False, credentialOrWalletRequired=False)


if __name__ == "__main__":
    try:
        print(json.dumps(check(), indent=2))
    except Exception as e:
        raise SystemExit("INCOMPLETE offline toolchain: " + type(e).__name__) from None
