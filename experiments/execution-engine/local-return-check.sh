#!/usr/bin/env bash
# One machine, private loopback and temporary files. PRACTICE ONLY.
# Requires unshare -rn with loopback up. No observed mode or RPC input.
set -euo pipefail
set -C
umask 077
[[ $# = 3 ]] || { echo 'usage: local-return-check.sh REVIEWED_READER GO_OBSERVER COMPILER_OUTPUT' >&2; exit 2; }
[[ $(id -u) == 0 && $(uname -s) == Linux ]]
# Root inside a single-user namespace, never host root.
awk 'NF!=3 || $1!=0 || $2<1 || $3!=1 {bad=1} END {exit bad || NR!=1}' /proc/self/uid_map
unset NODE_OPTIONS NODE_PATH NODE_USE_ENV_PROXY NODE_COMPILE_CACHE
export NODE_NO_WARNINGS=1
node -e 'const xs=Object.values(require("node:os").networkInterfaces()).flat()
  if(!xs.length||xs.some(x=>!x.internal)||!xs.some(x=>x.address==="127.0.0.1"))process.exit(2)'
for file in "$@";do
  [[ $file = /* && $file != / && $(realpath -e -- "$file") = "$file" && $file != *'*'* ]]
done
[[ -d $1 && -x $2 && -f $3 && $(stat -c %s -- "$3") -le 262144 ]]
rev=8a90899caae23809bcbf53d13bddfd853a092549
ll=release/sepolia/replay/block-range/logbook
reader=$1
book="$reader/$ll"
outside=$2
here=$(cd -- "$(dirname -- "$0")" && pwd -P)
helper="$here/local-session.mjs"
sourcebook="$here/../../$ll"
z=$(mktemp -d /dev/shm/return.XXXXXXXX)
[[ $z != "$reader" && $z != "$reader/"* ]]
cp "$3" "$z/build"
chmod 600 "$z/build"
echo 'PRACTICE ONLY. One operator. Check the reader revision and Go build separately.'
a="$z/src"
b="$z/obs"
mkdir -m700 "$a" "$b" "$z/ref" "$z/holdera" "$z/holderb" "$z/socket" "$z/absent"
draw(){ node "$helper" draw "$1" "$2" "$3" "${@:4}"; }
draw source like "$a/start"
draw observer recaw "$b/start"
cp "$a/start" "$b/other"
cp "$b/start" "$a/other"
node "$helper" first source "$z/build" "$a/start" "$a/other" "$a/open"
node "$helper" first observer "$z/build" "$b/other" "$b/start" "$b/open"
pass(){
  local f=$1 h=$2
  "$outside" reference range "$f/round" "$f/roles" "$f/watch/headers.ndjson" "$f/watch/programs.ndjson" "$z/ref/out-$h" "$f/parent" "$h"
  cp "$f/watch/watch.pin" "$z/ref/seal-$h"
  point=("$h" "$f/tip" "$f/round" "$f/watch" "$z/ref/out-$h" "$z/ref/seal-$h")
  node "$book/watch.mjs" check "$f/parent" "$f/roles" "${point[@]}" "${earlier[@]}"
}
earlier=()
pass "$b/open" 20
earlier=("${point[@]}")
echo EARLY_REFERENCE_OK
cmp "$a/open/agreement" "$b/open/agreement"
cp "$a/open/agreement" "$b/seen"
cp "$b/open/agreement" "$a/seen"
draw source recaw "$a/end" "$a/seen"
draw observer like "$b/end" "$b/seen"
cp "$a/end" "$b/two"
cp "$b/end" "$a/two"
node "$helper" last source "$z/build" "$a/start" "$a/other" "$a/last" "$a/open" "$a/seen" "$a/end" "$a/two"
node "$helper" last observer "$z/build" "$b/other" "$b/start" "$b/last" "$b/open" "$b/seen" "$b/two" "$b/end" "$z/ref/out-20" "$z/ref/seal-20"
pass "$b/last" 30
cmp "$a/last/agreement" "$b/last/agreement"
node "$book/transfer-station.mjs" witness "$b/last/parent" "$b/last/roles" "${earlier[@]}" "${point[@]}" "$z/ref/card"
echo BOTH_REFERENCES_OK
trialargs=("$a/last/ordinary" "$a/last/earlier" "$a/last/parent" "$a/last/roles" 20 "$a/open/tip" 30 "$a/last/tip")
svc(){ unshare --map-user=1000 --map-group=1000 node "$sourcebook/source-socket.mjs" "$@"; }
refuse(){
  local rc=0 t
  t=$(mktemp "$z/expected.XXXXXXXX")
  "$@" >/dev/null 2>| "$t" || rc=$?
  if [[ $rc == 2 ]] && grep -q '^INCOMPLETE' "$t"; then return 0; fi
  echo "unexpected refusal code $rc" >&2
  exit 1
}
refuse svc saved-check "${trialargs[@]}"
svc trial-check "${trialargs[@]}"
echo EXPLICIT_MODE_REQUIRED
# The controls below are for this disposable, single-machine test only.
# Keep both the bridge and the private source inside this namespace.
pid=''
bridge=''
finish(){
  local x
  for x in "$bridge" "$pid"; do
    if [[ -n $x ]]; then
      kill "$x" 2>/dev/null || true
      wait "$x" 2>/dev/null || true
    fi
  done
}
trap finish EXIT
unshare --map-user=1000 --map-group=1000 node "$sourcebook/source-socket.mjs" trial-serve "${trialargs[@]}" "$z/socket" > "$z/status" &
pid=$!
for i in {1..500};do
  [[ -S "$z/socket/reads.sock" && -s "$z/status" ]] && break
  kill -0 "$pid"
  sleep .05
done
test -S "$z/socket/reads.sock"
# Forward only this run's fresh socket to this namespace's loopback.
node --input-type=module - "$z/socket/reads.sock" "$z/port" <<'BRIDGE' &
import {networkInterfaces} from 'node:os';
import {writeFileSync} from 'node:fs';
import {createConnection,createServer} from 'node:net';
if(Object.values(networkInterfaces()).flat().some(x=>!x.internal))throw Error('test environment');
const server=createServer(client=>{
  const source=createConnection({path:process.argv[2]});
  const finish=()=>{client.destroy();source.destroy()};
  for(const c of [client,source])c.on('error',finish).setTimeout(10000,finish);
  client.pipe(source).pipe(client);
});
server.maxConnections=3;
server.listen({host:'127.0.0.1',port:0},()=>{
  writeFileSync(process.argv[3],String(server.address().port),{flag:'wx',mode:0o600});
});
setTimeout(()=>process.exit(2),720000).unref();
BRIDGE
bridge=$!
for i in {1..100};do
  [[ -s "$z/port" ]] && break
  kill -0 "$bridge"
  sleep .05
done
port=$(cat "$z/port")
digest(){ sha256sum < "$1" | cut -d' ' -f1 > "$2"; }
fresh(){ node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))' > "$1"; }
digest "$z/ref/card" "$z/ref/card.sha"
fresh "$z/ref/session"
station(){ node "$book/transfer-station.mjs" "$@"; }
visit(){ node "$book/transfer-ceremony.mjs" "$@"; }
# An extra read-only check under Node permissions. This never writes an
# evidence file. That permission mode disables fsync on the pinned Node.
limited(){
  unshare -rn node --permission "--allow-fs-read=$reader" "--allow-fs-read=$h" \
    --allow-fs-read=/proc/sys/kernel/random/boot_id "$@"
}
# Every holder step runs in a new empty network and private mount namespace.
# Mask only generated disposable directories. Never change the parent view.
holder(){
  local other=holdera
  if [[ $h = "$z/holdera" ]];then other=holderb; fi
  unshare -rmn --propagation private bash -ec '
    prior=$1 z=$2 other=$3
    shift 3
    [[ $(readlink /proc/self/ns/mnt) != "$prior" && $z = /dev/shm/return.???????? ]]
    for item in src obs ref socket "$other";do
      mount -n --bind "$z/absent" "$z/$item"
      [[ -z $(ls -A "$z/$item") ]]
    done
    exec node "$@"
  ' _ "$(readlink /proc/self/ns/mnt)" "$z" "$other" "$book/transfer-ceremony.mjs" "$@"
}
set_holder(){
  h="$z/holder$1"
  primary=("$h/card" "$h/card.sha" "$h/work/ordinary" "$h/original" "$h/original.sha" "$h/side")
  held=("${primary[@]}" "$h/inventory" "$h/inventory.sha")
  context=(practice "$rev" "$1" "$h/session" "${held[@]}")
}
for side in a b; do
  set_holder "$side"
  cp "$z/ref/card" "$z/ref/card.sha" "$z/ref/session" "$b/last/parent" "$b/last/roles" "$b/last/round" "$z/ref/out-30" "$h/"
  node "$book/range-capture.mjs" start block 30 "$h/parent" "$h/roles" "$h/work" "$port" > "$h/acquired"
  node "$book/range-reader.mjs" seal 30 "$h/parent" "$h/roles" "$h/round" "$h/out-30" "$h/work/ordinary" "$h/original" > "$h/seal"
  digest "$h/original" "$h/original.sha"
  station start "${primary[@]}" "$h/progress" "$port" > "$h/extra"
  station retain "${primary[@]}" "$h/inventory" > "$h/retained"
  digest "$h/inventory" "$h/inventory.sha"
  station check "${held[@]}" > "$h/summary"
  holder before "${context[@]}" "$h/pre" > "$h/before"
  digest "$h/pre" "$h/keep"
  cp "$h/keep" "$z/ref/$side-keep"
  echo "LOCAL_HELD_$side"
done
for side in a b;do
  set_holder "$side"
  holder arrive "${context[@]}" "$h/pre" "$h/keep" "$h/arrival" > "$h/arrival-summary"
  cp "$h/arrival" "$z/ref/$side-arrival"
done
log="$z/ref/steps"
mkdir -m700 "$log"
visit lock "$log" - 1 practice "$rev" "$z/ref/session" "$z/ref/card.sha" "$z/ref/a-keep" "$z/ref/b-keep" "$z/ref/a-arrival" "$z/ref/b-arrival" "$z/ref/lock" > "$z/ref/lock-status"
visit arm "$log" "$z/ref/lock" 1 practice "$z/ref/arm" > "$z/ref/arm-status"
kill -TERM "$bridge"
wait "$bridge" || [[ $? == 143 ]]
bridge=''
kill -TERM "$pid"
wait "$pid" || [[ $? == 143 ]]
pid=''
test ! -e "$z/socket/reads.sock"
node -e 'const s=require("node:net").connect(+process.argv[1],"127.0.0.1");s.on("connect",()=>process.exit(1));s.on("error",e=>process.exit(e.code==="ECONNREFUSED"?0:1))' "$port"
echo LOCAL_READS_STOPPED
visit stopped "$log" "$z/ref/arm" 1 practice "$z/ref/stopped" > "$z/ref/stopped-status"
visit issue "$log" "$z/ref/stopped" 1 "$z/ref/issued" > "$z/ref/issued-status"
for side in a b;do
  set_holder "$side"
  cp -R "$log" "$h/steps"
  cp "$z/ref/issued" "$h/issued"
  limited -e 'const fs=require("node:fs")
    if(Object.values(require("node:os").networkInterfaces()).flat().some(i=>!i.internal))process.exit(1)
    for(const p of process.argv.slice(1)){
      try{fs.readFileSync(p);process.exit(1)}
      catch(err){if(err.code!=="ERR_ACCESS_DENIED")process.exit(1)}
    }' "$a/last/ordinary/chain-id.json" "$z/ref/card" "$z/holder$([[ $side = a ]] && echo b || echo a)/card"
  limited "$book/transfer-station.mjs" check "${held[@]}" > "$h/read-only"
  cmp -s "$h/read-only" "$h/summary"
  holder answer "${context[@]}" "$h/pre" "$h/keep" "$h/steps" "$h/issued" "$h/report" > "$h/answered"
  cp "$h/report" "$z/ref/$side-report"
done
visit review "$log" "$z/ref/issued" 1 "$z/ref/a-report" "$z/ref/b-report" "$z/ref/final" > "$z/ref/review"
visit audit "$log" "$z/ref/final" > "$z/ref/audit"
echo BOTH_ANSWERS_CHECKED
for side in a b;do
  set_holder "$side"
  cp "$log/review.json" "$h/steps/"
  cp "$z/ref/final" "$h/final"
  holder audit "$h/steps" "$h/final" > "$h/audit"
  node -e 'const names=JSON.parse(require("node:fs").readFileSync(process.argv[1])); if(names.length!==2)process.exit(2);console.log(names.join("\n"))' "$b/last/fictional-labels" > "$h/choices"
  index=0
  while read -r selection;do
    index=$((index+1))
    printf '%s\n' "$selection" | holder page "${context[@]}" "$h/pre" "$h/keep" "$h/steps" "$h/issued" "$h/final" "$h/p$index" > "$h/seen$index"
    test -s "$h/p$index"
  done < "$h/choices"
  test "$index" = 2
done
for p in p1 p2; do cmp -s "$z/holdera/$p" "$z/holderb/$p"; done
if cmp -s "$z/holdera/p1" "$z/holdera/p2"; then exit 1; fi
echo BOTH_PRIVATE_PAGES_MATCHED
set_holder b
mkdir -m700 "$h/gap" "$h/changed"
for t in 21 23 24 27 28;do
  cp "$h/side/slots-$t.ndjson" "$h/gap/"
  cp "$h/side/slots-$t.ndjson" "$h/changed/"
done
cp "$h/side/slots-21.ndjson" "$h/changed/slots-20.ndjson"
for f in "$h/gap" "$h/changed";do
  refuse station check "${held[@]:0:5}" "$f" "${held[@]:6}"
done
refuse station check "$h/card" "$h/session" "${held[@]:2}"
refuse holder page "${context[@]}" "$h/pre" "$h/keep" "$h/steps" "$h/issued" "$h/session" "$h/wrong" < "$h/choices"
test ! -e "$h/wrong"
echo FOUR_NEGATIVE_CONTROLS_REFUSED
test -s "$z/ref/card"
test -s "$a/last/ordinary/chain-id.json"
test -s "$z/holdera/report" && test -s "$z/holderb/report"
echo BOTH_RETURN_VIEWS_CHECKED
cat "$h/summary"
cat "$z/ref/audit"
echo "PRACTICE ONLY. One operator. No restart, independent custody, proof of builder absence, public transaction or finality."
