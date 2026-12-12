"""Loopback-only HTTP RPC with a commit barrier before any mined write is visible."""
import json
from contextlib import contextmanager
from http.client import HTTPConnection
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import re
import threading
import time
from urllib.parse import urlsplit

WRITES = {'eth_sendRawTransaction', 'eth_sendTransaction'}
READS = set("""
eth_chainId eth_accounts eth_blockNumber eth_call eth_estimateGas eth_getBalance
eth_getCode eth_getStorageAt eth_getProof eth_getBlockByHash eth_getBlockByNumber
eth_getLogs eth_getRawTransactionByHash eth_getTransactionByHash eth_getTransactionCount
eth_getTransactionReceipt eth_getBlockReceipts eth_getBlockTransactionCountByHash
eth_getBlockTransactionCountByNumber eth_getTransactionByBlockHashAndIndex
eth_getTransactionByBlockNumberAndIndex eth_maxPriorityFeePerGas eth_gasPrice eth_feeHistory
eth_syncing net_version web3_clientVersion
""".split())


def error(ident, reason, code=-32000):
    return {'id': ident, 'jsonrpc': '2.0', 'error': {'code': code, 'message': reason}}


class Barrier:
    def __init__(self, upstream, flush):
        self.upstream = upstream
        self.flush = flush
        self.condition = threading.Condition()
        self.readers = self.writers = 0
        self.local = threading.local()
        self.failed = threading.Event()

    @contextmanager
    def access(self, writing):
        # Concurrent proof reads share a committed generation. A queued write
        # first drains readers and holds exclusivity through directory fsync.
        with self.condition:
            if writing:
                self.writers += 1
                self.condition.wait_for(lambda: self.readers == 0)
                self.readers = -1
            else:
                self.condition.wait_for(lambda: self.writers == 0)
                self.readers += 1
        try:
            yield
        finally:
            with self.condition:
                if writing:
                    self.readers = 0
                    self.writers -= 1
                else:
                    self.readers -= 1
                self.condition.notify_all()

    def forward(self, query):
        conn = getattr(self.local, 'conn', None)
        if conn is None or query['method'] in WRITES:
            if conn:
                conn.close()
            conn = self.local.conn = HTTPConnection('127.0.0.1',urlsplit(self.upstream).port,timeout=30)
        try:
            conn.request('POST','/',json.dumps(query),{'Content-Type':'application/json'})
            with conn.getresponse() as res:
                msg = json.load(res)
        except Exception:
            conn.close()
            raise
        if msg.get('id') != query.get('id') or msg.get('jsonrpc') != '2.0':
            raise ValueError('Unexpected local response')
        return msg

    def dispatch(self, query):
        if not isinstance(query, dict) or not isinstance(query.get('method'), str):
            return error(None, 'Expected a local JSON-RPC method.', -32600)
        ident, method = query.get('id'), query['method']
        if method not in WRITES and method not in READS:
            return error(ident, 'Method unavailable on the saved local chain.', -32601)
        # Funding and user wallets share the same barrier. No receipt, late
        # batch item or concurrent history reader can see an unsaved write.
        with self.access(method in WRITES):
            if self.failed.is_set():
                return error(ident, 'Storage unavailable. Recheck your receipt after restart.')
            try:
                result = self.forward(query)
                if method in WRITES and 'error' not in result:
                    tx = result['result']
                    if not isinstance(tx, str) or not re.fullmatch('0x[0-9a-fA-F]{64}',tx):
                        raise ValueError('Unexpected local transaction result')
                    until = time.monotonic() + 10
                    while True:
                        receipt = self.forward(dict(id=1,jsonrpc='2.0',
                            method='eth_getTransactionReceipt', params=[tx]))['result']
                        if receipt:
                            break
                        if time.monotonic() >= until:
                            raise TimeoutError('Missing automined receipt')
                        time.sleep(.01)
                    if receipt['transactionHash'].lower() != tx.lower():
                        raise ValueError('Unexpected local receipt')
                    self.flush(receipt)
                return result
            except Exception as exc:
                if method in WRITES:
                    self.failed.set()
                    print('Stopping the local RPC after an unconfirmed save:', type(exc).__name__, flush=True)
                    return error(ident, 'Save unconfirmed. Recheck the receipt before another action.')
                return error(ident, 'Could not read local state.')


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'
    disable_nagle_algorithm = True

    def finish(self):
        conn = getattr(self.server.barrier.local,'conn',None)
        if conn:
            conn.close()
        super().finish()

    def log_message(self, *args):
        pass

    def do_POST(self):
        if self.server.draining.is_set():
            self.close_connection = True
            return self.send_error(503, 'Local chain stopping')
        try:
            length = int(self.headers.get('Content-Length', 0))
            if self.path != '/' or not 0 < length <= 2**20:
                return self.send_error(400)
            value = json.loads(self.rfile.read(length))
        except (ValueError, RecursionError):
            return self.send_error(400)
        dispatch = self.server.barrier.dispatch
        if isinstance(value, list):
            if not 0 < len(value) <= 128:
                return self.send_error(400)
            result = [dispatch(item) for item in value]
        else:
            result = dispatch(value)
        payload = json.dumps(result, separators=(',', ':')).encode()
        try:
            self.send_response(200)
            self.send_header('Content-Type','application/json')
            self.send_header('Content-Length',str(len(payload)))
            if self.server.draining.is_set():
                self.send_header('Connection', 'close')
            self.end_headers()
            self.wfile.write(payload)
        except (BrokenPipeError, ConnectionResetError):
            pass  # The caller disconnected after the commit.


class SavedRPC(ThreadingHTTPServer):
    request_queue_size = 128
    daemon_threads = False

    def __init__(self, port):
        super().__init__(('127.0.0.1', port), Handler)
        self.draining = threading.Event()
        self.thread = None

    def get_request(self):
        conn, address = super().get_request()
        conn.settimeout(3)
        return conn, address

    def start(self, upstream, flush):
        self.barrier = Barrier(upstream, flush)
        self.thread = threading.Thread(target=self.serve_forever, args=(.05,), daemon=True)
        self.thread.start()

    def drain(self):
        self.draining.set()
        if self.thread:
            self.shutdown()
            self.thread.join()
        self.server_close()
