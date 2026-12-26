"""Optional local witness check for the ordinary and split archive rehearsals.

A service answering before the cutoff and refusing two later connections
is a bounded observation. It cannot vouch for a person, a machine or other routes.
"""
import http.client as http
import json
from pathlib import Path
import re
import runpy
import socket
import signal
import sys
import time

W = runpy.run_path(str(Path(__file__).with_name("custody-window.py")))
need, sha, pack = W["need"], W["sha"], W["pack"]
distinct, shape, limited = W["distinct"], W["shape"], W["limited"]
EVENTS = ("available", "closed", "recheck")
# Each reading is after the named witness event and before its successor.
BRACKETS = (0, 1, 3)
LOCAL = "127.0.0.1"


def digest(*fields):
    return sha(json.dumps(fields, separators=(",", ":")).encode("ascii"))


def plan_info(plan):
    shape(plan, "schema revision kind round reference tip binding a b ports error")
    need(plan["schema"] == "caw/cutoff-plan/1")
    rev, kind = plan["revision"], plan["kind"]
    need(re.fullmatch("[0-9a-f]{40}", rev) and rev != "0"*40)
    need(kind in ("example-paths", "trial-paths", "split-canonical"))
    which, end = ("example", 12) if kind == "example-paths" else ("trial", 170)
    round_id, fp, tip, program, a, b = (plan[k] for k in ("round", "reference", "tip", "binding", "a", "b"))
    need(tip.startswith("0x"))
    distinct(round_id, fp, tip[2:], program, a, b)
    need(fp == digest("caw/pre-cutoff-reference/1", which, round_id, end, tip, program))
    ports = plan["ports"]
    need(type(ports) is list and 1 <= len(ports) <= 8 and
         all(limited(n, 1024, 65535) for n in ports) and len(set(ports)) == len(ports))
    W["error"](plan["error"])
    if kind == "split-canonical":
        ctx = digest("caw/witness/1", "cross-readers", rev, kind, round_id, fp, a, b)
    else:
        seal = digest("caw/next-outage/1", "both", round_id, a, b)
        ctx = digest("caw/witness/1", "participants", rev, kind, round_id, fp, seal)
    return ctx, end


def rpc(port, method, args):
    msg = json.dumps(dict(jsonrpc="2.0", id=1, method=method, params=args)).encode("ascii")
    conn = http.HTTPConnection(LOCAL, port, timeout=3)
    try:
        conn.request("POST", "/", msg, {"Content-Type": "application/json",
                     "Accept-Encoding": "identity", "Connection": "close"})
        need(conn.sock.getpeername() == (LOCAL, port))
        res = conn.getresponse()
        need(res.status == 200 and res.getheader("Content-Type", "").split(";")[0].strip().lower()
             == "application/json" and res.getheader("Content-Encoding", "identity") == "identity")
        length = res.getheader("Content-Length", "")
        if res.getheader("Transfer-Encoding") is not None:
            need(res.chunked and "Content-Length" not in res.headers)
        else:
            need(re.fullmatch("[1-9][0-9]{0,4}", length) and int(length) <= 65536)
        data = res.read(65537)
        need(len(data) <= 65536 and (res.chunked or len(data) == int(length)))
        body = json.loads(data.decode("utf-8"), object_pairs_hook=W["no_duplicates"],
                          parse_constant=W["number_refused"], parse_float=W["number_refused"])
        shape(body, "jsonrpc id result")
        need(body["jsonrpc"] == "2.0" and limited(body["id"], 1, 1))
        return body["result"]
    finally:
        conn.close()


def observe(plan, stage):
    _, height = plan_info(plan)
    need(stage in EVENTS)
    for port in plan["ports"]:
        if stage == "available":
            need(rpc(port, "eth_chainId", []) == "0xaa36a7")
            block = rpc(port, "eth_getBlockByNumber", [hex(height), False])
            need(block["hash"] == plan["tip"] and block["number"] == hex(height)
                 and block["timestamp"] == hex(1900000000 + height))
        else:
            # A timeout, reset, bad HTTP answer or even an unrelated listener
            # is inconclusive. No request data is sent on these checks.
            with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as link:
                link.settimeout(3)
                try:
                    link.connect((LOCAL, port))
                except ConnectionRefusedError:
                    continue
                need(False)


def check(plan, pin, stages, stage_pins, readings, read_pins):
    ctx, _ = plan_info(plan)
    need(sha(pack(plan)) == pin and len(readings) == len(read_pins) <= 3)
    need(1 <= len(stages) == len(stage_pins) <= 5)
    distinct(ctx, pin, *stage_pins, *read_pins)
    start = stages[0]
    need((start["revision"], start["kind"], start["context"]) == (plan["revision"], plan["kind"], ctx))
    need(start["run"] == ("practice" if plan["kind"] == "example-paths" else "observed"))
    if plan["kind"] == "split-canonical":
        for card, key, mode in zip(start["pair"], ("a", "b"), ("receipts", "body")):
            need(card["commitment"] == digest("caw/witness/1", "reopened", ctx, mode, plan[key]))
    for i, stage in enumerate(stages):
        need(sha(pack(stage)) == stage_pins[i] and stage["stage"] == W["STAGES"][i])
        need(stage["previous"] == (stage_pins[i-1] if i else None))
        W["timestamp"](stage["at"])
        W["error"](stage["error"])
        if i:
            last = stages[i-1]
            need(last["at"] + last["error"] < stage["at"] - stage["error"])
    for i, row in enumerate(readings):
        shape(row, "event plan last witness begin end routes")
        j = BRACKETS[i]
        need(j < len(stages) and sha(pack(row)) == read_pins[i] and row["event"] == EVENTS[i]
             and row["plan"] == pin and row["witness"] == stage_pins[j]
             and row["last"] == (read_pins[i-1] if i else None))
        need(limited(row["routes"], 1, 8) == len(plan["ports"]))
        begin, end = W["timestamp"](row["begin"]), W["timestamp"](row["end"])
        need(begin <= end <= begin + 60000)
        need(stages[j]["at"] + stages[j]["error"] < begin - plan["error"])
        if j+1 < len(stages):
            later = stages[j+1]
            need(end + plan["error"] < later["at"] - later["error"])
    return ctx


def measure(plan, pin, stages, stage_pins, readings, read_pins):
    check(plan, pin, stages, stage_pins, readings, read_pins)
    i = len(readings)
    need(i < 3 and len(stages) == BRACKETS[i]+1)
    event = EVENTS[i]
    start = time.time_ns() // 1000000
    steady = time.monotonic_ns()
    need(start - plan["error"] > stages[-1]["at"] + stages[-1]["error"])
    observe(plan, event)
    end = time.time_ns() // 1000000
    elapsed = (time.monotonic_ns() - steady) // 1000000
    need(abs((end-start)-elapsed) <= 2*plan["error"])
    row = dict(event=event, plan=pin, last=read_pins[-1] if i else None, witness=stage_pins[-1],
               begin=start, end=end, routes=len(plan["ports"]))
    check(plan, pin, stages, stage_pins, [*readings, row], [*read_pins, sha(pack(row))])
    return row


def main(argv):
    # The plan and pins MUST be assembled by the witness, never imported
    # from an archive, service, holder or volunteer's script.
    if len(argv) == 2 and argv[0] == "plan":
        need(sys.platform == "linux" and not sys.stdout.isatty())
        data = sys.stdin.buffer.read(W["MAX"] + 1)
        need(0 < len(data) <= W["MAX"])
        obj = json.loads(data.decode("ascii"), object_pairs_hook=W["no_duplicates"],
                         parse_constant=W["number_refused"], parse_float=W["number_refused"])
        plan_info(obj)
        return W["save"](W["directory"](argv[1]), "plan.json", obj)
    event, folder, pin, *refs = argv
    finishing = event == "review"
    n = 3 if finishing else EVENTS.index(event)
    count = 5 if finishing else BRACKETS[n]+1
    need(len(refs) == count+n+(4 if finishing else 0))
    root = W["directory"](folder)

    def read(name, tag):
        return W["read"](root, name + ".json", tag)
    plan = read("plan", pin)
    stages = [read(v, p) for v, p in zip(W["STAGES"], refs[:count])]
    readings = [read(v, p) for v, p in zip(EVENTS, refs[count:count+n])]
    args = plan, pin, stages, refs[:count], readings, refs[count:count+n]
    if not finishing:
        need(sys.platform == "linux" and not sys.stdout.isatty())
        def expired(*_):
            raise TimeoutError("observation limit")
        signal.signal(signal.SIGALRM, expired)
        signal.alarm(60)
        for name in (*W["STAGES"][count:], *EVENTS[n:]):
            need(not (root / (name + ".json")).exists())
        try:
            result = measure(*args)
        finally:
            signal.alarm(0)
        return W["save"](root, event + ".json", result)
    ctx = check(*args)
    labels = ("a-before", "a-after", "b-before", "b-after")
    stamps = [read(k, p) for k, p in zip(labels, refs[-4:])]
    distinct(pin, ctx, *refs)
    prior = W["review"](stages, refs[-4:]+refs[:5], stamps, plan["revision"], ctx)
    return dict(scope="LOCAL_CUTOFF_COMPARISON_ONLY", previous=prior, routes=len(plan["ports"]),
                activeBeforeArm=True, refusedBeforeStopRecord=True, refusedAfterChallenge=True,
                continuousOutageProved=False, allFallbacksKnown=False, independentCustody=False,
                publicRelease=False)


if __name__ == "__main__":
    try:
        print(json.dumps(main(sys.argv[1:]), indent=2))
    except (OSError, http.HTTPException, ValueError, TypeError, AttributeError, KeyError, IndexError,
            RecursionError, OverflowError):
        print("INCOMPLETE. Preserve the evidence. Check the plan, pins, clock windows and routes.",
              file=sys.stderr)
        sys.exit(2)
