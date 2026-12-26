#!/usr/bin/env bash
# No external transport. Require a new private destination, an approved
# checkout with cached dependencies and the original Issue 6 test zip.
set -euo pipefail
umask 077
[[ $# == 1 && "$1" == /* && ! -e "$1" && ! -L "$1" ]] || {
  echo 'Supply a new absolute output directory in a trusted private location.' >&2
  exit 2
}
dest="$1"
: "${WALLET:?Original Issue 6 zip}"
: "${CAW_EELS_PYTHON:?Pinned Python}" "${CAW_EELS_SOURCE:?Pinned execution-specs source}"
for path in "$WALLET" "$CAW_EELS_PYTHON" "$CAW_EELS_SOURCE"; do
  [[ "$path" == /* ]] || exit 2
done
check(){
  [[ -f "$1" && ! -L "$1" ]] && [[ "$(sha256sum < "$1" | cut -d' ' -f1)" == "$2" ]] || {
    echo 'Wrong local exercise bytes.' >&2
    exit 2
  }
}
check "$WALLET" cca343fbef9277600215f910663b9bf367d5ed47303820a8c7039874187af7b4

mkdir -m 700 -- "$dest"
cd "$(dirname "${BASH_SOURCE[0]}")/../geth"
p=../submission
export GOENV=off GOTOOLCHAIN=local GOWORK=off GOPROXY=off GOSUMDB=off CGO_ENABLED=0
unset CAW_FIXTURE_PIPE CAW_FIXTURE_REVIEW CAW_FIXTURE_TIME
export CAW_PIPE_WALLET="$WALLET" CAW_E01_FILE="$WALLET" OBSERVATIONS="$dest/observations.json"
src=("$p"/{packet,prague,compare,wallet,routes,outage,opening,responses}.go)
checks=("$p"/{wallet_observe,wallet_delivery,wallet_pipe,policy_window,interruption}_test.go)
offline(){ unshare -rn -- "$@"; }
eels(){
  offline "$CAW_EELS_PYTHON" -I -B -c 'import runpy,sys
sys.path[:0]=[sys.argv[1],sys.argv[2]]
sys.argv=sys.argv[3:]
runpy.run_path(sys.argv[0],run_name="__main__")' "$CAW_EELS_SOURCE/src" "$PWD" "$@"
}
offline go vet -mod=readonly "${src[@]}" "${checks[@]}"
offline go test -count=1 -mod=readonly -timeout=15m -v \
  -run '^(TestLocalPolicyWindow|TestRetryRead|TestArchivedWalletPipes|TestArchiveInterruption)$' \
  "${src[@]}" "${checks[@]}" > "$dest/process.log" 2>&1
for name in TestLocalPolicyWindow TestRetryRead TestArchivedWalletPipes TestArchiveInterruption; do
  grep -F -- "--- PASS: $name (" "$dest/process.log"
done
if grep -E -q '^--- (SKIP|FAIL)' "$dest/process.log"; then exit 2; fi
cd "$p"
eels wallet_observe.py "$WALLET" "$OBSERVATIONS" > "$dest/eels.json"
offline node wallet-delivery.mjs "$dest/eels.json" > "$dest/paired.json"
cmp "$dest/paired.json" wallet-delivery.local.json
eels pipe_check.py "$WALLET" "$dest/process.log"
eels interruption_check.py "$WALLET" "$dest/process.log"
offline node pipe-review.mjs "$dest/process.log" > "$dest/pipe.json"
offline node interruption.mjs "$dest/process.log" > "$dest/interrupted.json"
offline node interruption-page.mjs "$dest/process.log" 22 node > "$dest/example.html"
cat "$dest/interrupted.json"
