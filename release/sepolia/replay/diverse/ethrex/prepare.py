"""Stage only Ethrex's six host crates from a hash-pinned local tarball."""
from hashlib import sha256
from pathlib import Path
import shutil
import sys
import tarfile

REVISION = "fc798864956e4c298c993d1926af38a817e3c0ec"
TARBALL = "f3c386d480289cf64293a565567b64fa9c4cfbef060f00299eb3acbebde1c872"
HERE = Path(__file__).resolve().parent
PREFIX = f"ethrex-{REVISION}/crates/guest-program-v2/"
CRATES = {"primitives", "crypto", "stateless", "evm", "trie", "ssz"}


def require(ok):
    if not ok:
        raise ValueError("unexpected Ethrex source or dependency")


def stage(source, directory):
    require(source.is_file() and source.stat().st_size <= 64 << 20)
    with source.open("rb") as src:
        require(sha256(src.read()).hexdigest() == TARBALL)
        src.seek(0)
        directory.mkdir(mode=0o700)
        with tarfile.open(fileobj=src, mode="r:gz") as tar:
            original_lock = tar.extractfile(PREFIX + "Cargo.lock").read().decode()
            for entry in tar:
                if not entry.name.startswith(PREFIX + "crates/") or entry.isdir():
                    continue
                rel = Path(entry.name[len(PREFIX):])
                require(entry.isfile() and ".." not in rel.parts and rel.parts[1] in CRATES)
                dest = directory / rel
                dest.parent.mkdir(exist_ok=True, parents=True)
                with dest.open("xb") as out:
                    shutil.copyfileobj(tar.extractfile(entry), out)
    # Remove only a zkVM-target dependency and a test-only oracle.
    # Leave all Rust sources untouched. No unpinned Git dependencies at build time.
    for name, dep in (("crypto", "zkvm-interface"), ("ssz", "stateless-validator-common")):
        manifest = directory / "crates" / name / "Cargo.toml"
        lines = manifest.read_text().splitlines(keepends=True)
        selected = [s for s in lines if s.startswith(dep + " = { git = ")]
        require(len(selected) == 1)
        lines.remove(selected[0])
        manifest.write_text("".join(lines))
    for package in (HERE / "Cargo.lock").read_text().split("[[package]]"):
        if "source =" in package:
            require("registry+" in package and package.split("dependencies =")[0].strip() in original_lock)
    for filename in ("Cargo.toml", "Cargo.lock"):
        shutil.copyfile(HERE / filename, directory / filename)
    (directory / "src").mkdir()
    shutil.copyfile(HERE / "main.rs", directory / "src" / "main.rs")


if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("prepare.py ETHREX_TAR_GZ NEW_DIRECTORY")
    stage(Path(sys.argv[1]), Path(sys.argv[2]))
