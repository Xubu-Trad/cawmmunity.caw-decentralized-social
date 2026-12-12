"""Persistent loopback CAW portal for Linux/WSL. No external RPC or user signing keys."""
import argparse
import fcntl
import gzip
import hashlib
import json
import os
from pathlib import Path
import re
import selectors
import signal
import sqlite3
import subprocess
import sys
import tempfile
import time
import threading
import urllib.request
from saved_rpc import SavedRPC

HERE = Path(__file__).resolve().parent
DB = Path('participants-v3/dm-history.sqlite')
SCHEMA = 'caw-local-history-1'
http = urllib.request.build_opener(urllib.request.ProxyHandler({}))


def require(ok, reason):
    if not ok:
        raise RuntimeError(reason)


def private(path):
    st = path.lstat()
    require(not path.is_symlink() and st.st_uid == os.getuid() and not st.st_mode & 0o077,
            'Local data must be private to the current user: ' + str(path))
    if not path.is_dir():
        require(path.is_file() and st.st_nlink == 1, 'Expected a private regular file')


def encode(data):
    return json.dumps(data, sort_keys=True, separators=(',', ':')).encode()


def origin(port):
    require(1024 <= port <= 65535, 'Invalid portal port')
    return f'http://127.0.0.1:{port}'


def read_config(port):
    with http.open(origin(port) + '/config', timeout=5) as res:
        config = json.load(res)
    require(config['history'] == {'mode': 'participants-v3'} and config['readOnly'] is False,
            'Expected a local participant relay')
    return config


def rpc_port(config):
    match = re.fullmatch(r'http://127\.0\.0\.1:([0-9]+)', config['endpoint'])
    require(match and 1024 <= int(match[1]) <= 65535, 'Expected a loopback EVM')
    return match[1]


def rpc(config, method, *params):
    rpc_port(config)
    body = encode(dict(id=1, jsonrpc='2.0', method=method, params=params))
    req = urllib.request.Request(config['endpoint'], data=body, headers={'Content-Type':'application/json'})
    with http.open(req, timeout=30) as res:
        response = json.load(res)
    require(response.get('id') == 1 and 'result' in response, 'Failed local RPC ' + method)
    return response['result']


def header(config, tag):
    block = rpc(config, 'eth_getBlockByNumber', tag, False)
    return {k:block[k] for k in ('number', 'hash', 'timestamp', 'stateRoot', 'receiptsRoot')}


def verify(config, tip):
    require(rpc(config, 'eth_chainId') == '0x539' and header(config,'0x0')['hash'] == config['genesis'],
            'Local EVM identity changed')
    # Funding and registration can mine consecutive blocks during a dump.
    # Validate the selected block, then retry a moving head in checkpoint().
    require(header(config,tip['number']) == tip, 'Local EVM block changed')


def sync_file(path, data):
    pending = tempfile.NamedTemporaryFile(dir=path.parent, delete=False)
    try:
        with pending:
            pending.write(data)
            pending.flush()
            os.fsync(pending.fileno())
        os.replace(pending.name, path)
    except OSError:
        Path(pending.name).unlink(missing_ok=True)
        raise
    fd = os.open(path.parent, os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def archive(home, manifest, init=False):
    path = home / DB
    private(path.parent)
    private(path)
    con = sqlite3.connect(path.as_uri()+'?mode=rw', uri=True)
    try:
        con.execute('PRAGMA trusted_schema=OFF')
        require(con.execute('PRAGMA quick_check').fetchall()==[('ok',)], 'DM archive check failed')
        for table in ('messages','grants','invitations','inheritances','device_backups','delivery_receipts'):
            con.execute('SELECT deployment FROM '+table+' LIMIT 1')
        if init:
            con.execute('CREATE TABLE local_deployment (binding TEXT PRIMARY KEY) STRICT')
            con.execute('INSERT INTO local_deployment VALUES (?)', (manifest['binding'],))
            con.commit()
        require(con.execute('SELECT binding FROM local_deployment').fetchall()==[(manifest['binding'],)],
                'DM archive and local chain do not match')
    finally:
        con.close()


def checkpoint(home, manifest, upstream=None, receipt=None):
    # Only replace the previous generation after a complete, stable dump.
    config = upstream or manifest['config']
    tip = header(config,'latest')
    if receipt is not None:
        require(header(config,receipt['blockNumber'])['hash']==receipt['blockHash']
                and int(receipt['blockNumber'],16)<=int(tip['number'],16),'Receipt outside saved branch')
    previous = manifest.get('tip')
    if previous == tip:
        return True
    if previous:
        require(header(config,previous['number']) == previous, 'Refusing to replace a divergent history')
    verify(config,tip)
    snapshot = json.loads(gzip.decompress(bytes.fromhex(rpc(config,'anvil_dumpState',True)[2:])))
    if header(config,'latest') != tip:
        return False
    height = int(tip['number'],16)
    require(snapshot['best_block_number'] == height and len(snapshot['blocks']) == height+1
            and len(snapshot['historical_states']) >= height, 'Missing historical block state')
    body = dict(manifest,tip=tip,state=snapshot)
    payload = encode(body)
    sync_file(home/'ledger.gz', gzip.compress(hashlib.sha256(payload).hexdigest().encode()+b'\n'+payload, compresslevel=2))
    manifest['tip'] = tip
    print('Saved local EVM', height, tip['hash'], flush=True)
    return True


def load(home):
    path = home/'ledger.gz'
    private(path)
    digest, payload = gzip.decompress(path.read_bytes()).split(b'\n',1)
    require(hashlib.sha256(payload).hexdigest().encode()==digest,'Local snapshot checksum mismatch')
    manifest = json.loads(payload)
    require(manifest['schema']==SCHEMA, 'Unknown local snapshot format')
    rpc_port(manifest['config'])
    archive(home,manifest)
    return manifest


def capture(home, config):
    require(not (home/'ledger.gz').exists(),'Local deployment already exists')
    config['persistent'] = True
    manifest = dict(schema=SCHEMA, config=config, binding=os.urandom(24).hex(),
                    timestamp=int(header(config,'0x0')['timestamp'],16))
    archive(home,manifest,True)
    require(checkpoint(home,manifest),'Chain changed during first save')


def terminate(child):
    if child and child.poll() is None:
        child.terminate()
        try:
            child.wait(timeout=20)
        except subprocess.TimeoutExpired:
            child.kill()
            child.wait()
            raise


def ready(child, timeout, node=False):
    # Discard all startup lines other than the bound loopback address.
    with selectors.DefaultSelector() as sel:
        sel.register(child.stdout, selectors.EVENT_READ)
        limit = time.monotonic()+timeout
        buf = b''
        while time.monotonic() < limit and sel.select(limit-time.monotonic()):
            data = os.read(child.stdout.fileno(),65536)
            if not data:
                break
            buf = (buf+data)[-65536:]
            pattern = rb'Listening on 127\.0\.0\.1:(\d+)\r?\n' if node else rb'Registration portal: http://127\.0\.0\.1:(\d+)\r?\n'
            match = re.search(pattern,buf)
            if match:
                return int(match[1])
    raise RuntimeError('Local portal failed to start')


def start_env(home):
    env = {**os.environ, 'CAW_DM_HOME':str(home)}
    for name in ('CAW_DM_RELAY_PORT','CAW_RUNTIME_ACTIONS','CAW_OPERATOR_READ_ONLY','CAW_PERSISTENT_PORTAL'):
        env.pop(name,None)
    return env


def seed(home, funded=False):
    # This is the only path that deploys contracts. Import and restart never do.
    child = subprocess.Popen(['node', str(HERE/'test-caw-runtime.mjs'), '--portal','--persistent-seed'] + (['--funded'] if funded else []),
                             env=start_env(home), stdout=subprocess.PIPE)
    try:
        capture(home, read_config(ready(child,180)))
    finally:
        terminate(child)
    require(child.returncode==0,'Fixture shutdown failed')

def supervised(args, **kwargs):
    # A manager crash must not leave an old node or relay on the saved ports.
    # Set Linux PR_SET_PDEATHSIG in a fresh process, before replacing it.
    wrapper = """import ctypes, os, signal, sys
if ctypes.CDLL(None).prctl(1, signal.SIGKILL, 0, 0, 0) or os.getppid()!=int(sys.argv[1]):
    raise SystemExit(1)
os.execvp(sys.argv[2],sys.argv[2:])"""
    # Ctrl+C should ask only the manager to drain pending writes. The parent
    # death signal still stops both services immediately on a manager crash.
    return subprocess.Popen([sys.executable,'-c',wrapper,str(os.getpid()),*args],
                            start_new_session=True, **kwargs)


def discard_output(pipe):
    while os.read(pipe.fileno(),65536):
        pass


def serve(home, port):
    manifest = load(home)
    config = manifest['config']
    stopping = False
    def stop(*_):
        nonlocal stopping
        stopping = True
    for sig in (signal.SIGINT,signal.SIGTERM,signal.SIGHUP):
        signal.signal(sig,stop)
    node = wallet = None
    gate = SavedRPC(int(rpc_port(config)))
    active = False
    try:
        with tempfile.NamedTemporaryFile(dir=home,suffix='.json') as saved:
            saved.write(encode(manifest.pop('state')))
            saved.flush()
            node = supervised(['anvil','--host','127.0.0.1','--port','0',
                '--chain-id','1337','--hardfork','shanghai','--timestamp',str(manifest['timestamp']),
                '--load-state',saved.name,'--preserve-historical-states'],stdout=subprocess.PIPE)
            upstream = dict(config,endpoint=origin(ready(node,30,node=True)))
            threading.Thread(target=discard_output,args=(node.stdout,),daemon=True).start()
            verify(upstream,manifest['tip'])
            require(header(upstream,'latest')==manifest['tip'],'Restored head differs')
        def commit(receipt):
            require(checkpoint(home,manifest,upstream,receipt),'Unstable commit')
        gate.start(upstream['endpoint'],commit)
        env = dict(start_env(home), CAW_RUNTIME_ACTIONS=json.dumps(config['actions']), CAW_PERSISTENT_PORTAL='1')
        wallet = supervised(['node', str(HERE/'wallet-server.mjs'),config['endpoint'],
                                   config['registry'],str(port)],env=env,stdout=subprocess.PIPE)
        require(ready(wallet,30)==port and read_config(port)==config,'Restored deployment differs')
        active = True
        print('Registration portal:',origin(port),flush=True)
        (home/'stopped.json').unlink(missing_ok=True)
        status = dict(supervisor=os.getpid(), anvil=node.pid, relay=wallet.pid, port=port,
                      head=manifest['tip']['hash'])
        sync_file(home/'running.json',encode(status))
        while not stopping:
            require(wallet.poll() is None and node.poll() is None,'Local process stopped unexpectedly')
            require(not gate.barrier.failed.is_set(),'Unconfirmed save. Check disk and restart.')
            time.sleep(.1)
    finally:
        (home/'running.json').unlink(missing_ok=True)
        try:
            terminate(wallet)
            gate.drain()
            if active:
                require(not gate.barrier.failed.is_set(),'Storage error during shutdown')
                require(node.poll() is None and header(upstream,'latest')==manifest['tip'],
                        'Final head differs from saved state')
        finally:
            terminate(node)
    sync_file(home/'stopped.json',encode(dict(pid=os.getpid(),head=manifest['tip']['hash'])))
    print('Stopped persistent local portal',flush=True)


def request_stop(home, lock):
    status = json.loads((home/'running.json').read_bytes())
    pid = status['supervisor']
    fd = os.pidfd_open(pid)
    try:
        # Only signal the process holding this home's exclusive lock.
        inode = lock.stat()
        handles = (Path('/proc')/str(pid)/'fd').iterdir()
        require(any(p.exists() and os.path.samestat(p.stat(),inode) for p in handles),
                'Local session is not running')
        signal.pidfd_send_signal(fd,signal.SIGTERM)
        with selectors.DefaultSelector() as sel:
            sel.register(fd,selectors.EVENT_READ)
            require(sel.select(60),'Timed out waiting for shutdown')
    finally:
        os.close(fd)
    final = json.loads((home/'stopped.json').read_bytes())
    require(final['pid']==pid,'Final save unconfirmed')
    print('Stopped local processes',pid,status['anvil'],status['relay'],'at',final['head'])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('command',choices=('create','serve','stop','check'))
    parser.add_argument('--home',type=Path,required=True)
    parser.add_argument('--port',type=int,default=34736)
    parser.add_argument('--funded',action='store_true',help='Create a new deployment with the funded username ledger')
    args=parser.parse_args()
    if args.funded and args.command!='create':
        parser.error('--funded is only valid for create. Existing homes retain their original deployment.')
    os.umask(0o077)
    home=args.home
    require(home.is_absolute(),'Expected absolute private storage path')
    origin(args.port)
    if args.command=='create':
        home.mkdir(parents=True,exist_ok=False,mode=0o700)
    private(home)
    lock=home/'portal.lock'
    if args.command=='stop':
        return request_stop(home,lock)
    with lock.open('a') as lease:
        fcntl.flock(lease,fcntl.LOCK_EX|fcntl.LOCK_NB)
        if args.command=='create':
            seed(home,args.funded)
        elif args.command=='serve':
            serve(home,args.port)
        else:
            data=load(home)
            print('Checked local snapshot',data['tip']['hash'])


if __name__ == '__main__':
    main()
