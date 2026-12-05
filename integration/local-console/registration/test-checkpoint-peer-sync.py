"""Disposable Geth Clique peer-sync check. Run with Geth 1.13.15 on PATH."""
import json
import os
from pathlib import Path
import re
from contextlib import ExitStack
import socket
import subprocess
import tempfile
import time
from urllib.request import Request, urlopen


CLI = Path(__file__).resolve().with_name("operator-checkpoint.mjs")


def run(*args, **kwargs):
    return subprocess.run(args, check=True, text=True, capture_output=True, **kwargs).stdout


def wait_for(fn, process):
    deadline = time.monotonic() + 75
    while time.monotonic() < deadline:
        if process.poll() is not None:
            raise RuntimeError("geth exited during startup or synchronization")
        try:
            value = fn()
            if value:
                return value
        except OSError:
            pass
        time.sleep(0.25)
    raise TimeoutError("Geth did not reach the required state")


def rpc(endpoint, method, *params):
    data = json.dumps(dict(jsonrpc="2.0", id=1, method=method, params=params)).encode()
    with urlopen(Request(endpoint, data=data, headers={"Content-Type": "application/json"}), timeout=3) as res:
        return json.load(res)["result"]


def stop(process):
    if process.poll() is None:
        process.terminate()
        process.wait(timeout=15)


def exercise(root, stack):
    # Reserve distinct ports until each node starts.
    ports = []
    for _ in range(4):
        sock = stack.enter_context(socket.socket())
        sock.bind(("127.0.0.1", 0))
        ports.append(sock)
    password = root / "password"
    password.write_text("\n")
    observer = root / "observer"
    output = run("geth", "--datadir", observer, "account", "new", "--password", password)
    account = re.search(r"0x([0-9a-fA-F]{40})", output)[1]
    config = dict.fromkeys(("homesteadBlock", "eip150Block", "eip155Block", "eip158Block",
                            "byzantiumBlock", "constantinopleBlock", "petersburgBlock",
                            "istanbulBlock", "berlinBlock", "londonBlock"), 0)
    config.update(chainId=1337, clique=dict(period=1, epoch=30000))
    genesis = root / "genesis.json"
    genesis.write_text(json.dumps(dict(config=config, difficulty="0x1", gasLimit="0x989680",
                                       extraData="0x" + "00"*32 + account + "00"*65, alloc={})))

    def launch(name, port_index, flags):
        directory = root / name
        run("geth", "--datadir", directory, "init", genesis)
        http, peer = [s.getsockname()[1] for s in ports[port_index:port_index+2]]
        for s in ports[port_index:port_index+2]:
            s.close()
        log = stack.enter_context((root / (name + ".log")).open("w+"))
        proc = subprocess.Popen(["geth", "--datadir", directory, "--networkid", "1337",
                                 "--nodiscover", "--nat", "none", "--netrestrict", "127.0.0.0/8",
                                 "--port", str(peer), "--http", "--http.addr", "127.0.0.1",
                                 "--http.port", str(http), "--syncmode", "full", "--cache", "64",
                                 "--authrpc.port", "0", *flags], stdout=log, stderr=log)
        stack.callback(stop, proc)
        endpoint = f"http://127.0.0.1:{http}"
        try:
            wait_for(lambda: rpc(endpoint, "eth_chainId") == "0x539", proc)
        except Exception:
            log.seek(0)
            print(log.read()[-2000:])
            raise
        return endpoint, proc, peer

    sender, producer, peer = launch("observer", 0, ["--mine", "--miner.etherbase", "0x"+account,
                                "--unlock", "0x"+account, "--password", password, "--allow-insecure-unlock"])
    height = "0x3"
    wait_for(lambda: rpc(sender, "eth_getBlockByNumber", height, False), producer)
    statement = root / "checkpoint.json"
    statement.write_text(run("node", CLI, "capture", sender, height))
    key = root / "observer-key"
    run("ssh-keygen", "-q", "-t", "ed25519", "-N", "", "-f", key)
    allowed = root / "allowed"
    allowed.write_text("observer " + (root / "observer-key.pub").read_text())
    run("ssh-keygen", "-Y", "sign", "-f", key, "-n", "caw-feed-checkpoint-v1", statement)
    receiver, follower, _ = launch("receiver", 2, [])
    verify = ["node", CLI, "verify", receiver, height, statement, allowed, "observer"]
    assert rpc(receiver, "eth_blockNumber") == "0x0"
    before = subprocess.run(verify, capture_output=True, text=True)
    assert before.returncode and not before.stdout and "unavailable" in before.stderr
    print("PASS: fresh receiver rejected the unavailable signed height")
    def admin(name, expression):
        return run("geth", "attach", "--exec", expression, root/name/"geth.ipc").strip()
    enode = admin("observer", "admin.nodeInfo.enode").strip('"')
    public_id = re.match(r"enode://([a-f0-9]{128})@", enode)[1]
    assert admin("receiver", f'admin.addPeer("enode://{public_id}@127.0.0.1:{peer}")') == "true"
    wait_for(lambda: rpc(receiver, "eth_getBlockByNumber", height, False), follower)
    stop(producer)
    assert run(*verify) == statement.read_text()
    print("PASS: receiver verified after peer sync and observer shutdown")
    print(statement.read_text(), end="")


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Run without Python optimization so all test assertions execute.")
    os.umask(0o077)
    with tempfile.TemporaryDirectory() as temp, ExitStack() as resources:
        exercise(Path(temp), resources)
