"""Isolated practice only. Two throwaway listeners on the local loopback."""
from contextlib import contextmanager
from copy import deepcopy
from http.server import BaseHTTPRequestHandler, HTTPServer
import json
from pathlib import Path
import runpy
import socket
import threading
from unittest import TestCase, main, mock

BASE = Path(__file__).resolve().parent
C = runpy.run_path(str(BASE / "custody-cutoff.py"))
T = runpy.run_path(str(BASE / "custody-window.test.py"))
W, H, digest = C["W"], C["sha"], C["digest"]
tag = lambda v: H(C["pack"](v))
tip = "0xf008ff1933a050c9560a9cf9e34dcb3cc1fe4d847fbcc38ee426a472d0959a9b"


def make(ports, kind):
    rnd, program, a, b = (T["key"](i) for i in range(20, 24))
    typ, end = ("example", 12) if kind == "example-paths" else ("trial", 170)
    fp = digest("caw/pre-cutoff-reference/1", typ, rnd, end, tip, program)
    return dict(schema="caw/cutoff-plan/1", revision=T["rev"], kind=kind, round=rnd,
                reference=fp, tip=tip, binding=program, a=a, b=b, ports=ports, error=20)


def series(split):
    rows, stamps = T["fixtures"](split)
    plan = make([8111, 8112], rows[0]["kind"])
    ctx, _ = C["plan_info"](plan)
    rows[0]["context"] = ctx
    for i, card in enumerate(rows[0]["pair"]):
        card["context"] = ctx
        if split:
            card["commitment"] = digest("caw/witness/1", "reopened", ctx, card["mode"], plan[card["side"]])
        rows[4]["reports"][i]["arrival"] = card.copy()
        for j in (2*i, 2*i+1):
            stamps[j]["card"] = W["arrival"](card, card["side"])
        stamps[2*i+1]["prior"] = tag(stamps[2*i])
    for i in range(1,5):
        row = rows[i]
        row["previous"] = tag(rows[i-1])
        if i == 3:
            row["challenge"] = digest("caw/witness/1", "post-cutoff", row["previous"], row["salt"])
            for r in rows[4]["reports"]:
                r["challenge"] = row["challenge"]
    measures = []
    for n, j in enumerate(C["BRACKETS"]):
        t = rows[j]["at"]+300
        measures.append(dict(event=C["EVENTS"][n], plan=tag(plan), last=tag(measures[-1]) if n else None,
                             witness=tag(rows[j]), begin=t, end=t+20, routes=2))
    return plan, rows, measures, stamps


@contextmanager
def local(requests, changed=False, chunked=False):
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def do_POST(self):
            obj = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            requests.append((self.path, obj))
            result = "0xaa36a7" if obj["method"] == "eth_chainId" else dict(
                number="0xc", timestamp="0x713fb30c", hash="0x" + "c"*64 if changed else tip)
            data = json.dumps(dict(jsonrpc="2.0", id=obj["id"], result=result)).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            if chunked:
                self.send_header("Transfer-Encoding", "chunked")
                data = ("%x\r\n" % len(data)).encode() + data + b"\r\n0\r\n\r\n"
            else:
                self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    with HTTPServer(("127.0.0.1", 0), Handler) as service:
        thread = threading.Thread(target=service.serve_forever, args=(0.02,), daemon=True)
        thread.start()
        try:
            yield service.server_port
        finally:
            service.shutdown()
            thread.join(timeout=2)


class Checks(TestCase):
    def test_two_real_local_services_then_one_then_neither(self):
        sent = []
        run = C["observe"]
        with local(sent) as fallback:
            with local(sent, chunked=True) as source:
                plan = make([source, fallback], "example-paths")
                run(plan, "available")
            with self.assertRaises(ValueError):
                run(plan, "closed")
        run(plan, "closed")
        run(plan, "recheck")
        self.assertEqual(sent, [("/", dict(jsonrpc="2.0", id=1, method=k, params=args))
                                for k, args in (("eth_chainId", []), ("eth_getBlockByNumber", ["0xc", False]))]*2)

    def test_changed_history(self):
        with local([], True) as source, self.assertRaises(ValueError):
            C["observe"](make([source], "example-paths"), "available")

    def test_never_infer_an_outage_from_a_timeout_or_reset(self):
        for fail in (TimeoutError, ConnectionResetError, OSError):
            with mock.patch.object(socket.socket, "connect", side_effect=fail), self.assertRaises(fail):
                C["observe"](make([12000], "trial-paths"), "closed")

    def test_all_thirteen_pins_and_correct_revision(self):
        for split in (True, False):
            p, rows, checks, stamps = series(split)
            contents = dict(zip(["plan",*W["STAGES"],*C["EVENTS"],"a-before","a-after","b-before","b-after"],
                                [p,*rows,*checks,*stamps]))
            refs = list(map(tag, contents.values()))
            def retrieve(_, name, expected):
                obj = contents[name[:-5]]
                W["need"](tag(obj) == expected)
                return obj
            with mock.patch.dict(W, directory=lambda x: x, read=retrieve):
                def go(args):
                    return C["main"](["review", "mocked", *args])
                result = go(refs)
                self.assertEqual(result["routes"], 2)
                self.assertFalse(result["continuousOutageProved"] or result["independentCustody"])
                self.assertFalse(any(x in str(result) for x in refs))
                for i in range(13):
                    bad = refs.copy()
                    bad[i] = T["key"](50+i)
                    with self.assertRaises(ValueError):
                        go(bad)

    def test_wrong_context_offers_ports_tip_or_uncertainty(self):
        p, rows, checks, _ = series(False)
        args = rows, list(map(tag, rows)), checks, list(map(tag, checks))
        self.assertEqual(C["check"](p, tag(p), *args), rows[0]["context"])
        for k, v in [("kind","trial-legacy-zero"), ("a",p["b"]), ("a",T["key"](39)),
                     ("ports",[]), ("ports",[8111,8111]), ("ports",[80]), ("ports",[True]),
                     ("ports",list(range(2030,2040))), ("tip","0x"+"9"*64), ("binding","d"*64),
                     ("url","unexpected"), ("error",0), ("error",True)]:
            q = dict(p, **{k:v})
            with self.assertRaises(ValueError):
                C["check"](q,tag(q),*args)

    def test_recomputed_readings_cannot_touch_the_stage_bounds(self):
        p, rows, measures, _ = series(True)
        for i, j in enumerate(C["BRACKETS"]):
            for key, t in [("begin",rows[j]["at"]+100), ("end",rows[j+1]["at"]-100),
                           ("witness",T["key"](78)), ("routes",1), ("event","other")]:
                copy = deepcopy(measures)
                copy[i][key] = t
                for h in range(1,len(copy)):
                    copy[h]["last"] = tag(copy[h-1])
                with self.assertRaises(ValueError):
                    C["check"](p,tag(p),rows,list(map(tag,rows)),copy,list(map(tag,copy)))

    def test_assemble_readings_with_an_injected_clock(self):
        p, rows, measures, _ = series(False)
        for i, j in enumerate(C["BRACKETS"]):
            args = p,tag(p),rows[:j+1],list(map(tag,rows[:j+1])),measures[:i],list(map(tag,measures[:i]))
            clock = [measures[i][k]*1000000 for k in ("begin","end")]
            with mock.patch.dict(C["measure"].__globals__, observe=lambda *_: None), \
                 mock.patch.object(C["time"], "time_ns", side_effect=clock):
                self.assertEqual(C["measure"](*args), measures[i])


if __name__ == "__main__":
    main()
