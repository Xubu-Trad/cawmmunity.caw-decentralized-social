#!/usr/bin/env bash
# Only the child test receives these paths. Never use a regular user's home.
set -euo pipefail
umask 077
if [[ $# == 1 && ( "$1" == 390 || "$1" == 1440 ) ]]; then
  width=$1
  here=$(cd "$(dirname "$0")" && pwd)
  export RUN_DIR=$(mktemp -d)
  export CAW_DM_HOME="$RUN_DIR/home"
  export CAW_MANAGER="$here/persistent-portal.py"
  export CAW_TEST_PORT="$((26000+width))"
  export CAW_TEST_RESTART="$here/test-persistent.sh"
  stop_fixture() {
    if [[ -f "$CAW_DM_HOME/running.json" ]]; then
      python3 "$CAW_MANAGER" stop --home "$CAW_DM_HOME"
    fi
  }
  trap stop_fixture EXIT
  echo "Isolated test state: $RUN_DIR"
  python3 -B "$CAW_MANAGER" create --home "$CAW_DM_HOME"
  bash "$CAW_TEST_RESTART" initial
  python3 -B -u "$here/test-persistent-browser.py" --width "$width" --separate-relay
  stop_fixture
  python3 -B "$CAW_MANAGER" check --home "$CAW_DM_HOME"
  python3 -B "$here/test-persistent-storage.py" --home "$CAW_DM_HOME"
  exit 0
fi
if [[ -z "${RUN_DIR:-}" || "${CAW_DM_HOME:-}" != "$RUN_DIR/home" || ! "${CAW_TEST_PORT:-}" =~ ^(26390|27440)$ ]]; then
  echo 'Usage: bash test-persistent.sh 390|1440' >&2
  exit 2
fi
home="$CAW_DM_HOME"
if [[ "${1:-}" != initial ]]; then
  cp "$home/running.json" "$RUN_DIR/last.json"
  python3 "$CAW_MANAGER" stop --home "$home"
  python3 - <<'PY'
import json,os
from pathlib import Path
old=json.loads((Path(os.environ['RUN_DIR'])/'last.json').read_text())
for k in ['supervisor','relay','anvil']:
 assert not Path('/proc',str(old[k])).exists(),k
PY
fi
python3 -B -u "$CAW_MANAGER" serve --home "$home" --port "$CAW_TEST_PORT" </dev/null >> "$RUN_DIR/app.log" 2>&1 &
pid=$!
for i in {1..450};do
 if ! kill -0 "$pid" 2>/dev/null; then tail -c 900 "$RUN_DIR/app.log"; exit 1; fi
 if test -f "$home/running.json";then
    cat "$home/running.json"; echo
    exit 0
 fi
 sleep .1
done
exit 1
