"""Check visibility, failed saves and interrupted atomic file replacement."""
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
import importlib
from http.client import HTTPConnection
import json
import os
import tempfile
import threading
from unittest.mock import patch
from saved_rpc import Barrier, SavedRPC

manager = importlib.import_module('persistent-portal')
tx = '0x'+'a'*64
write = dict(id=2,method='eth_sendRawTransaction')
read = dict(id=3,method='eth_getTransactionReceipt')
packet = dict(transactionHash=tx,blockNumber='0x2d')


def mock_node(q):
    return {'result':tx if q['method']==write['method'] else packet}


def visibility():
    entered,release,reading=threading.Event(),threading.Event(),threading.Event()
    def flush(receipt):
        assert receipt==packet
        entered.set()
        assert release.wait(10)
    gateway=Barrier(None,flush)
    gateway.forward=mock_node
    def read_receipt():
        reading.set()
        return gateway.dispatch(read)
    with ThreadPoolExecutor(max_workers=2) as pool:
        writer=pool.submit(gateway.dispatch,write)
        assert entered.wait(5)
        reader=pool.submit(read_receipt)
        assert reading.wait(5) and not reader.done() and not writer.done()
        release.set()
        assert writer.result()['result']==tx and reader.result()['result']==packet
    print('PASS pending commit blocks wallet response and concurrent receipt readers')


def shutdown():
    entered, release = threading.Event(), threading.Event()
    def flush(receipt):
        assert receipt == packet
        entered.set()
        assert release.wait(5)
    # Hold an actual persistent connection across both a read and a write.
    server = SavedRPC(0)
    server.start(None, flush)
    server.barrier.forward = mock_node
    wallet = HTTPConnection(*server.server_address, timeout=6)
    try:
        wallet.request('POST', '/', json.dumps(read))
        assert json.load(wallet.getresponse())['result'] == packet
        wallet.request('POST', '/', json.dumps(write))
        assert entered.wait(5)
        with ThreadPoolExecutor(max_workers=1) as pool:
            stop = pool.submit(server.drain)
            assert server.draining.wait(3) and not stop.done()
            release.set()
            reply = wallet.getresponse()
            assert reply.will_close and json.load(reply)['result'] == tx
            stop.result(timeout=5)
    finally:
        release.set()
        wallet.close()
        if not server.draining.is_set():
            server.drain()
    print('PASS graceful stop completed pending commit and closed polling connection')


def full_disk():
    def fail(_):
        raise OSError('simulated save failure')
    with tempfile.TemporaryDirectory() as scratch:
        path = Path(scratch)/'ledger.gz'
        manager.sync_file(path, b'previous')
        with patch('os.fsync', fail):
            try:
                manager.sync_file(path, b'partial')
            except OSError:
                pass
            else:
                raise AssertionError('Reported success without syncing')
        assert path.read_bytes()==b'previous' and list(path.parent.iterdir())==[path]
    print('PASS failed file sync kept previous snapshot and released temporary file')
    gateway=Barrier(None,fail)
    gateway.forward=mock_node
    assert 'error' in gateway.dispatch(write)
    assert gateway.failed.is_set() and 'error' in gateway.dispatch(read)
    print('PASS failed write reported no confirmation and subsequent reads were blocked')


def interrupt(path, phase):
    # Only this disposable child exits without cleanup. No running service is used.
    before,after=b'old'*8192,b'new'*8192
    manager.sync_file(path,before)
    pid=os.fork()
    if pid==0:
        real_replace=os.replace
        def replace(src,dst):
            if phase=='before':
                os._exit(17)
            real_replace(src,dst)
            if phase=='after':
                os._exit(17)
        with patch('os.replace',replace):
            manager.sync_file(path,after)
        os._exit(17)
    assert os.waitstatus_to_exitcode(os.waitpid(pid,0)[1])==17
    assert path.read_bytes()==(before if phase=='before' else after)
    print('PASS complete generation after process exit at',phase)


if __name__=='__main__':
    with tempfile.TemporaryDirectory() as scratch:
        for phase in ('before','after','after-directory-sync'):
            interrupt(Path(scratch)/'ledger.gz', phase)
    visibility()
    shutdown()
    full_disk()
