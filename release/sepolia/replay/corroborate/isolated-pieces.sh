#!/usr/bin/env bash
# Reproduce the eight-point historical example on Linux x86-64. Use a
# trusted clean checkout and toolchain. Inputs supply ordinary records only.
set -euo pipefail
umask 077
ulimit -c 0
[[ $# == 4 && "$4" =~ ^[a-f0-9]{64}$ ]] || {
  echo "Usage: bash isolated-pieces.sh --read|--needs|--controls PIECES HISTORY REVIEWED_ENGINE_SHA256" >&2
  exit 2
}
case "$1" in --read|--needs|--controls) ;; *) exit 2 ;; esac
unset NODE_OPTIONS NODE_PATH LD_PRELOAD
here=$(cd "$(dirname "$0")" && pwd -P)
repo=$(cd "$here/../../../.." && pwd -P)
cd "$here"
pieces=$(realpath -e -- "$2")
held=$(realpath -e -- "$3")
digest=$4
[[ "$pieces" != / && "$held" != / && "$pieces" != "$held" ]]
nodeBin=$(node -p "process.execPath")
goroot=$(GOENV=off GOTOOLCHAIN=local go env GOROOT)
gomods=$(GOENV=off GOTOOLCHAIN=local go env GOMODCACHE)
for path in "$repo" "$goroot" "$gomods" "$nodeBin"; do
  [[ "$path" == /*/* && "$path" == "$(realpath -e -- "$path")" && "$path" != *:* ]]
done
# Do not import a copy of the original archive or proof answers as code.
for mount in "$repo/release/sepolia" "$repo/reference" "$repo/public" \
             "$repo/integration/local-console/node_modules" "$goroot" "$gomods"; do
  [[ -d "$mount" && "$mount" == "$(realpath -e -- "$mount")" ]]
  for dir in "$pieces" "$held"; do
    [[ "$dir" != "$mount" && "$dir" != "$mount/"* && "$mount" != "$dir/"* ]]
  done
done
keep=(--dir /parts --perms 0700 --dir /parts/path --perms 0700 --dir /parts/proofs)
only_registration="$repo/integration/local-console/registration/single-post-proof.mjs"
only_file() {
  local item=$1 target=$2
  [[ -f "$item" && "$item" == "$(realpath -e -- "$item")" ]]
  keep+=(--ro-bind "$item" "$target")
}
only_file "$only_registration" /repo/integration/local-console/registration/single-post-proof.mjs
for f in block/block.json receipts/receipts.json path/path.json proofs/unordered.json; do
  only_file "$pieces/$f" "/parts/$f"
done
only_file "$held/base.json" /periods/base.json
for ((j=1102; j<1440; j+=10)); do
  only_file "$held/$j.json" "/periods/$j.json"
done
cache=$(mktemp -d)
mkdir -m 700 "$cache/objects" "$cache/work"
printf 'Private Go cache and temporary directory: %s\n' "$cache" >&2
# No network route, home directory, old storage service or signing interface.
isolated=(bwrap --unshare-user --unshare-net --unshare-ipc --unshare-pid --unshare-uts
  --die-with-parent --new-session --cap-drop ALL --clearenv
  --setenv HOME /tmp --setenv PATH "$goroot/bin:${nodeBin%/*}" --setenv TMPDIR /tmp
  --setenv GOROOT "$goroot" --setenv GOMODCACHE "$gomods" --setenv GOCACHE /compiles
  --setenv GOMAXPROCS 3 --setenv GOENV off --setenv GOFLAGS "" --setenv CGO_ENABLED 0
  --setenv GOWORK off --setenv GOTOOLCHAIN local --setenv GOPROXY off --setenv GOSUMDB off
  --proc /proc --dev /dev --ro-bind /usr/lib/x86_64-linux-gnu /lib/x86_64-linux-gnu
  --ro-bind /usr/lib64 /lib64 --ro-bind "$nodeBin" "$nodeBin"
  --ro-bind "$goroot" "$goroot" --ro-bind "$gomods" "$gomods"
  --ro-bind "$repo/release/sepolia" /repo/release/sepolia
  --ro-bind "$repo/reference" /repo/reference --ro-bind "$repo/public" /repo/public
  --ro-bind "$repo/integration/local-console/node_modules" /repo/integration/local-console/node_modules
  --bind "$cache/objects" /compiles --bind "$cache/work" /tmp "${keep[@]}"
  --remount-ro / --chdir /repo/release/sepolia/replay/corroborate)
"${isolated[@]}" node --input-type=module - <<'NODE'
import assert from 'node:assert/strict';
import {readFileSync as read,readdirSync as files,openSync,existsSync,statSync} from 'node:fs';
const interfaces=read('/proc/self/net/dev','utf8').trim().split('\n').slice(2).map(x=>x.split(':')[0].trim());
assert.deepEqual(interfaces,['lo']);
assert.equal(files('/periods').length,35);
assert.deepEqual(files('/parts').sort(),['block','path','proofs','receipts']);
assert(!existsSync('/repo/.git'));
for(const part of ['path','proofs'])assert.equal(statSync('/parts/'+part).mode&0o777,0o700);
for(const p of ['/parts','/repo','/periods']){
  assert.throws(()=>openSync(p+'/.write-test','wx'),{code:'EROFS'});
}
NODE
if [[ "$1" == --controls ]]; then
  exec "${isolated[@]}" node piece-controls.mjs /parts/path /parts/proofs
fi
# The following pins are historical reproduction inputs. They do not
# independently authenticate the original starting point.
HISTORY=/periods
p1=85001ce00abe3316653afd27116a5f0d54fe34e3a38c606b5d75513cf4c5b3d5
p2=f1ec1ea9c1ca736fdd50f831ebdf18582351b649691baaef8a6f9a3c658dffcd
p3=2d21b236f3e171b4eddf4507dc90c17d5752535babf6c885e7714124816adcee
p4=fdb0a74263aa71c158542326f7993b5d4efa7c8ec3b01854a810779d7ad8d3f2
w3=1bf8097d7cb3b7c268fd009e826abedcf781ced9da2415fd67a262d1a5b4f27b
w4=916e0884dcfe2d59c94b3f280fb437f683b968cca30f10c0b43e923f08e1a63f
p5=08a51e7267739d402b38f74c31cb6952f422613489696207b2482da4d03f6392
w5=2d59b6459cc99e599a772510d460a3063fbb932e8e01e38614304a702c65b8e8
chain=(source.json "$HISTORY" reference-lineage/checkpoint "$p1" reference-advance/next "$p2" reference-window/current "$p3")
end=reference-restart/fresh
last=reference-replacement/new
prefix=("${chain[@]}" "$w3" "$end" "$p4" "$w4" "$last" "$p5" "$w5")
p6=cae8da63f9988d22222efb901f387e9de2a129b19da3f59404b5291cb482387a
p7=d55bbb5e9f03d4678c27318aad4bbc77001e79cbcda36d007d327bd6c0f19fc7
w7=6f279260971665ee902c4995be87d988afb7aa8109280c15a54727395e365678
tail=(reference-gap/gap "$p6" reference-gap/paired "$p7" "$w7")
p8=4374b3114a27f007e3fc89636a02b89991935192f4a6c621fd437478b39f4356
w8=83011f47c4059021246c9e51882b26c265c0e2dfc7b1100b8ba1ac6a0d23d8df
exec "${isolated[@]}" node shuffled-pilot.mjs "$1" /parts/path /parts/proofs \
  --join "$digest" /parts/block /parts/receipts verify 8 tenderly \
  "${prefix[@]}" "${tail[@]}" reference-continued/step "$p8" "$w8"
