#!/usr/bin/env bash
# No network, RPC server, wallet or persistent store required. Sample only.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
export GOWORK=off GOPROXY=off GOTOOLCHAIN=local CGO_ENABLED=0
[[ "$#" -eq 0 ]] || exit 2
work=$(mktemp -d)
cleanup(){
  node --input-type=module - "$work" <<'JS'
import {unlinkSync,rmdirSync} from 'node:fs';
const root=process.argv[2];
for(const name of ['verify','roles','round','answer','old.json','other']){
  try{unlinkSync(root+'/'+name)}catch(e){if(e.code!=='ENOENT')throw e}
}
rmdirSync(root);
JS
}
trap cleanup EXIT
go build -mod=readonly -trimpath -o "$work/verify" ./outside
logbook=../block-range/logbook
# Publicly known inputs for testing only. No transaction or name is selected.
node --input-type=module - "$work" <<'JS'
import {writeFileSync} from 'node:fs';
import {example} from '../block-range/logbook/rehearsal.mjs';
const root=process.argv[2];
writeFileSync(root+'/roles',JSON.stringify(example()[1].roles),{flag:'wx',mode:0o600});
writeFileSync(root+'/round','1b'.repeat(32)+'\n',{flag:'wx',mode:0o600});
JS
args=(example "$work/round" "$work/roles" "$logbook/example/blocks.ndjson" "$logbook/example/proofs.ndjson")
"$work/verify" reference "${args[@]}" "$work/answer"
node "$logbook/custody-reference.mjs" reference example "$(cat "$work/round")" "$work/roles" - \
 records "$logbook/example/blocks.ndjson" "$logbook/example/proofs.ndjson" > "$work/old.json"
node -e 'const o=require(process.argv[1]);process.stdout.write(o.fingerprint+"\n")' "$work/old.json" > "$work/other"
cmp "$work/answer" "$work/other"
expected=43a47d849d33f260e46892a32fed7390c453bc166f5b2f1cdda4b5983ec888ae
test "$(cat "$work/other")" = "$expected"
"$work/verify" match "${args[@]}" "$work/other"
printf '%s\n' "INVENTED_EXAMPLE_ONLY 12 linked headers, 4 program proofs, 2 readers matched"
