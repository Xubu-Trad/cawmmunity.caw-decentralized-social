#!/usr/bin/env bash
# PRACTICE ONLY. One machine, two new private directories, no witness claim.
# Run in a new loopback-only namespace. No observed mode or real inputs.
set -euo pipefail
set -C
umask 077
if [[ $# != 5 ]]; then echo "usage: practice.sh LOGBOOK SOURCE_BINARY GO_OBSERVER BUILD NEW_DIRECTORY" >&2; exit 2; fi
for p in "$@"; do [[ $p = /* ]] || exit 2; done
helper=$(cd -- "$(dirname -- "$0")" && pwd -P)
cd "$1"
src=$2
outside=$3
build=$4
root=$5
mkdir -m 700 "$root"
record=$root/source
"$src" "$build" "$record" &
pid=$!
trap 'if [[ -n $pid ]];then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true;fi' EXIT
for n in {1..120}; do
  [[ -s "$record/port" ]] && break
  kill -0 "$pid" 2>/dev/null || exit 1
  sleep 0.1
done
port=$(cat "$record/port")
parent=$record/parent
roles=$record/roles
fresh(){ node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))' > "$1"; }
digest(){ sha256sum < "$1" | cut -d' ' -f1 > "$2"; }
# Self-derived practice points are deliberately inadequate for independent custody.
prior=()
for h in 19 26; do
  obs=$root/observer-$h
  ref=$root/ref-$h
  round=$root/round-$h
  seal=$root/seal-$h
  tip=$record/early
  if (( h == 26 ));then tip=$record/end;fi
  fresh "$round"
  node watch.mjs collect "$parent" "$roles" "$port" "$h" "$tip" "$round" "$obs" "${prior[@]}"
  "$outside" reference range "$round" "$roles" "$obs/headers.ndjson" "$obs/programs.ndjson" "$ref" "$parent" "$h"
  cp "$obs/watch.pin" "$seal"
  point=("$h" "$tip" "$round" "$obs" "$ref" "$seal")
  node watch.mjs check "$parent" "$roles" "${point[@]}" "${prior[@]}"
  if (( h == 19 ));then prior=("${point[@]}");fi
done
node transfer-station.mjs witness "$parent" "$roles" "${prior[@]}" "${point[@]}" "$root/card"
digest "$root/card" "$root/card.sha"
args(){
  p=$root/$1
  files=("$root/card" "$root/card.sha" "$p/work/ordinary" "$p/original" "$p/original.sha" "$p/side")
  held=("${files[@]}" "$p/inventory" "$p/inventory.sha")
}
for role in first second; do
  args "$role"
  mkdir -m 700 "$p"
  node range-capture.mjs start block 26 "$parent" "$roles" "$p/work" "$port"
  node range-reader.mjs seal 26 "$parent" "$roles" "$round" "$ref" "$p/work/ordinary" "$p/original"
  digest "$p/original" "$p/original.sha"
  node transfer-station.mjs start "${files[@]}" "$p/collect" "$port"
  node transfer-station.mjs retain "${files[@]}" "$p/inventory"
  digest "$p/inventory" "$p/inventory.sha"
  node transfer-station.mjs check "${held[@]}"
done
# Stop only the process just created in this private namespace.
kill "$pid"
wait "$pid" || [[ $? == 143 ]]
pid=
node -e 'const s=require("node:net").connect(Number(process.argv[1]),"127.0.0.1");s.on("connect",()=>process.exit(1));s.on("error",e=>process.exit(e.code==="ECONNREFUSED"?0:1))' "$port"
fresh "$root/challenge"
for role in first second; do
  args "$role"
  node transfer-station.mjs answer "${held[@]}" "$root/challenge" "$p/answer"
done
cmp "$root/first/answer" "$root/second/answer"
for role in first second;do
  args "$role"
  node transfer-station.mjs page "${held[@]}" "$p/page.html" < "$record/fiction"
done
cmp "$root/first/page.html" "$root/second/page.html"
node "$helper/check-practice.mjs" "$1" "$root"
# Negative controls operate only on new, synthetic copies. Keep the originals intact.
args first
mkdir -m 700 "$root/missing" "$root/changed"
for h in 19 20 23 24;do
  if ((h != 19));then cp "$p/side/slots-$h.ndjson" "$root/missing/";fi
  cp "$p/side/slots-$h.ndjson" "$root/changed/"
done
# A same-size shape in the wrong time slot cannot replace the prior state.
cp "$root/changed/slots-20.ndjson" "$root/changed/slots-19.ndjson"
refuse(){
  if node transfer-station.mjs check "$@" > /dev/null 2>"$root/$testname.refusal";then
    echo "Unexpected acceptance at $testname" >&2; exit 1
  else
    [[ $? == 2 ]] && grep -q '^INCOMPLETE' "$root/$testname.refusal" || exit 1
  fi
}
for testname in missing changed;do
  refuse "${held[@]:0:5}" "$root/$testname" "${held[@]:6}"
done
testname=conflict
refuse "$root/card" "$root/challenge" "${held[@]:2}"
echo "Refused a missing height, substituted proof and wrong external card digest."
echo "PRACTICE ONLY. The source exited. Two local copies matched before and after selection. No independent witness, restart, custody or network claim."
