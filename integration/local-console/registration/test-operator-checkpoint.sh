#!/usr/bin/env bash
# Exercise the operator CLI locally. Requires Node, Anvil and OpenSSH.
set -euo pipefail
cli="$(cd -- "$(dirname -- "$0")" && pwd)/operator-checkpoint.mjs"
test -f "$cli"
umask 077
work=$(mktemp -d)
pids=()
cleanup() {
  for pid in "${pids[@]}"; do
    kill "$pid" 2>/dev/null || true
    wait "$pid" 2>/dev/null || true
  done
  rm -rf -- "$work"
}
trap cleanup EXIT
cd "$work"
start_node() {
  local log="$1" pid port
  anvil --host 127.0.0.1 --port 0 --chain-id 1337 --timestamp 1900000000 >"$log" 2>&1 &
  pid=$!
  pids+=("$pid")
  for ((i=0; i<200; i++)); do
    port=$(sed -n 's/.*Listening on 127\.0\.0\.1:\([0-9][0-9]*\).*/\1/p' "$log")
    if [[ -n "$port" ]]; then rpc_url="http://127.0.0.1:$port"; return; fi
    kill -0 "$pid"
    sleep 0.1
  done
  return 1
}
rpc() {
  node --input-type=module - "$rpc_url" "$1" "${2:-[]}" <<'JS'
const [url,method,params] = process.argv.slice(2);
const res = await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},
  body:JSON.stringify({jsonrpc:'2.0',id:1,method,params:JSON.parse(params)})});
const msg = await res.json();
if (msg.error) throw Error(msg.error.message);
console.log(JSON.stringify(msg.result));
JS
}
capture() { node "$cli" capture "$rpc_url" 0x1; }
verify() { node "$cli" verify "$rpc_url" "$1" checkpoint.json "$2" "$3"; }
rejected() {
  local label="$1"
  shift
  if "$@" >negative.out 2>negative.err; then
    echo "FAIL: accepted $label" >&2
    exit 1
  fi
  test ! -s negative.out
  echo "PASS: rejected $label"
}

start_node observer.log
observer="$rpc_url"
rpc evm_setNextBlockTimestamp '[1900000010]' >/dev/null
rpc evm_mine >/dev/null
capture >checkpoint.json
start_node receiver.log
test "$rpc_url" != "$observer"
snapshot=$(rpc evm_snapshot)
rpc evm_setNextBlockTimestamp '[1900000010]' >/dev/null
rpc evm_mine >/dev/null
capture >again.json
cmp checkpoint.json again.json
ssh-keygen -q -t ed25519 -N '' -f key
ssh-keygen -q -t ed25519 -N '' -f other-key
identity=operator@example.test
printf '%s %s\n' "$identity" "$(cat key.pub)" >allowed
printf '%s %s\n' "$identity" "$(cat other-key.pub)" >other-allowed
ssh-keygen -q -Y sign -f key -n caw-feed-checkpoint-v1 checkpoint.json
verify 0x1 allowed "$identity" >result.json
cmp checkpoint.json result.json
echo 'PASS: separate receiver matched the observer-signed checkpoint'
rejected 'wrong signer identity' verify 0x1 allowed stranger@example.test
rejected 'untrusted signing key' verify 0x1 other-allowed "$identity"
printf '\n' >>checkpoint.json
rejected 'modified signed file' verify 0x1 allowed "$identity"
cp again.json checkpoint.json
rpc evm_mine >/dev/null
rejected 'wrong expected height' verify 0x2 allowed "$identity"

first=$(rpc eth_getBlockByNumber '["0x1",false]')
stamp=$(node -e 'console.log(Number(BigInt(JSON.parse(process.argv[1]).timestamp))+10)' "$first")
test "$(rpc evm_revert "[$snapshot]")" = true
rpc evm_setNextBlockTimestamp "[$stamp]" >/dev/null
rpc evm_mine >/dev/null
capture >replacement.json
if cmp -s checkpoint.json replacement.json; then echo 'FAIL: branch did not change' >&2; exit 1; fi
rejected 'correctly signed checkpoint from replaced branch' verify 0x1 allowed "$identity"
