#!/usr/bin/env bash
# This test is limited to a fresh, isolated directory and two dedicated ports.
set -euo pipefail
umask 077
if [[ $# == 1 && ( "$1" == 390 || "$1" == 1440 ) ]]; then
  width=$1
  here=$(cd "$(dirname "$0")" && pwd)
  RUN_DIR=$(mktemp -d /tmp/caw-crash-XXXXXXXX)
  export RUN_DIR
  export CAW_DM_HOME="$RUN_DIR/home"
  export CAW_MANAGER="$here/persistent-portal.py"
  export CAW_TEST_PORT="$((26000+width))"
  export CAW_TEST_CRASH="$here/test-crash.sh"
  export CAW_TEST_RESTART="$here/test-persistent.sh"
  stop_fixture() {
    if [[ -f "$CAW_DM_HOME/running.json" ]]; then
      python3 -B "$CAW_MANAGER" stop --home "$CAW_DM_HOME"
    fi
  }
  trap stop_fixture EXIT
  echo "Isolated crash fixture: $RUN_DIR"
  python3 -B "$CAW_MANAGER" create --home "$CAW_DM_HOME"
  bash "$CAW_TEST_RESTART" initial
  python3 -B -u "$here/test-crash-browser.py" --width "$width" --separate-relay
  stop_fixture
  python3 -B "$CAW_MANAGER" check --home "$CAW_DM_HOME"
  python3 -B "$here/test-persistent-storage.py" --home "$CAW_DM_HOME"
  exit 0
fi
if [[ ! "${RUN_DIR:-}" =~ ^/tmp/caw-crash-[[:alnum:]]{8}$ || "${CAW_DM_HOME:-}" != "$RUN_DIR/home" || ! "${CAW_TEST_PORT:-}" =~ ^(26390|27440)$ ]]; then
  echo 'Usage: bash test-crash.sh 390|1440' >&2
  exit 2
fi
python3 -B - <<'PY'
import json,os,signal,time,selectors
from pathlib import Path
home=Path(os.environ['CAW_DM_HOME'])
assert home.resolve()==home and home.stat().st_uid==os.getuid()
marker=home/'running.json'
old=json.loads(marker.read_bytes())
assert old['port']==int(os.environ['CAW_TEST_PORT'])
pids=[old[k] for k in ('supervisor','anvil','relay')]
with selectors.DefaultSelector() as poll:
    fds=[os.pidfd_open(pid) for pid in pids]
    for fd in fds:
        poll.register(fd,selectors.EVENT_READ)
    # Only stop the manager started for this throwaway test run. The kernel
    # must reap its two dependent services without the graceful exit path.
    manager=Path('/proc',str(pids[0]))
    args=(manager/'cmdline').read_bytes().split(b'\0')
    assert os.fsencode(os.environ['CAW_MANAGER']) in args and b'serve' in args
    assert os.fsencode(home) in args and manager.stat().st_uid==os.getuid()
    assert any(f.exists() and f.samefile(home/'portal.lock') for f in (manager/'fd').iterdir())
    for pid in pids[1:]:
        assert int(Path('/proc',str(pid),'stat').read_text().split()[3])==pids[0]
    signal.pidfd_send_signal(fds[0],signal.SIGKILL)
    until=time.monotonic()+12
    while poll.get_map():
        assert time.monotonic()<until,'Orphaned local process'
        for key,events in poll.select(.2):
            poll.unregister(key.fd)
    assert marker.is_file() and not (home/'stopped.json').exists()
    marker.rename(home/'last-crash.json')
    print('PASS abrupt exit with no shutdown save, supervisor, Anvil and relay all gone',*pids)
PY
bash "$CAW_TEST_RESTART" initial
