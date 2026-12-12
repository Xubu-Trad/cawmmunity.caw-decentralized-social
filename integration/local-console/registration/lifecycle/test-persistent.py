"""Fresh, isolated funded portal. Check saved EVM balances across two launches."""
from pathlib import Path
import json
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request

PORTAL = Path(__file__).resolve().parents[1] / 'persistent-portal.py'
HTTP = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def read(home):
    with socket.socket() as sock:
        sock.bind(('127.0.0.1', 0))
        port = sock.getsockname()[1]
    base = f'http://127.0.0.1:{port}'
    command = [sys.executable, str(PORTAL)]
    args = ['--home', str(home), '--port', str(port)]
    child = subprocess.Popen([*command, 'serve', *args])
    try:
        deadline = time.monotonic() + 75
        while not (home/'running.json').exists():
            if child.poll() is not None or time.monotonic() > deadline:
                raise RuntimeError('Funded portal failed to restore')
            time.sleep(.1)
        with HTTP.open(base+'/config', timeout=10) as config:
            ledger = json.load(config)['actions']['funded']
        with HTTP.open(base+'/social', timeout=60) as social:
            feed = json.load(social)
        funded = feed['funded']
        assert funded['address'] == ledger
        assert funded['totalCredit'] == '5000.0' and funded['totalStake'] == '100.0'
        assert funded['vaultBalance'] == '5100.0' and funded['members'] == ['reader01']
        reward = next(p for p in feed['profiles'] if p['name'] == 'reader01')
        assert reward['epoch'] == '2' and reward['stake'] == '100.0'
        assert reward['credit'] == reward['stakingEarned'] == '5000.0'
        assert reward['directEarned'] == '0.0'
        assert len(feed['items']) == 1 and feed['items'][0]['post']['name'] == 'hunter01'
        subprocess.run([*command, 'stop', *args], check=True, timeout=75)
        assert child.wait(timeout=10) == 0
        return feed
    finally:
        if child.poll() is None:
            child.terminate()
            child.wait(timeout=65)


def check(home):
    first = read(home)
    second = read(home)
    assert first == second
    print('PASS funded ledger, credits, stake, earnings and publication after restart', first['head'])


if __name__ == '__main__':
    with tempfile.TemporaryDirectory(prefix='caw-funded-') as folder:
        home = Path(folder) / 'portal'
        subprocess.run([sys.executable, str(PORTAL), 'create', '--funded', '--home', str(home)], check=True)
        check(home)
