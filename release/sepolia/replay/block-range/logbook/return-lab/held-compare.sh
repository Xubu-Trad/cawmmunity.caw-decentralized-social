#!/usr/bin/env bash
# Optional developer tests with invented, local records only. No station inputs.
set -euo pipefail
umask 077
if (( $# || EUID == 0 )); then
  echo "Run as an ordinary user with no arguments." >&2
  exit 2
fi
cd "$(dirname "$0")/../../../geth"
unset NODE_OPTIONS NODE_PATH GOFLAGS
export GOPROXY=off GOTOOLCHAIN=local GOWORK=off GOENV=off CGO_ENABLED=0
root=$(realpath ../../../..)
node --permission -e 'if(process.versions.node.split(".")[0]!=="24" ||
  Object.values(require("node:os").networkInterfaces()).flat().some(n=>!n.internal))
  throw Error("Use Node 24 inside the offline environment.")'
go mod verify
scratch=$(mktemp -d)
cleanup(){
  node --permission --allow-fs-write="$scratch" --input-type=module - "$scratch" <<'JS'
import {unlinkSync,rmdirSync} from 'node:fs';
const dir=process.argv[2];
try{unlinkSync(dir+'/test')}catch(e){if(e.code!=='ENOENT')throw e}
rmdirSync(dir);
JS
}
trap cleanup EXIT
go test -mod=readonly -trimpath -tags=return_lab,held_proofs -c -o "$scratch/test" ./outside
export GOTRACEBACK=none
report=$(node --permission --allow-fs-read="$root" ../block-range/logbook/return-lab/held-examples.mjs |
  "$scratch/test" -test.v -test.run='^TestHeld(Examples|Arithmetic|Isolation|Counter|Encoding)$')
printf '%s\n' "$report"
for caseName in Examples Arithmetic Isolation Counter Encoding; do
  [[ "$report" == *"--- PASS: TestHeld$caseName ("* ]] || exit 2
done
[[ "$report" == *"example 5: 12 blocks, 17 receipts,"* && "${report##*$'\n'}" == PASS ]] || exit 2
