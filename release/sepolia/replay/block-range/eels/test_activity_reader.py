"""Test the independent reader with the public fictional example only."""
import copy
import json
from pathlib import Path
import runpy
import tempfile
import unittest

from ethereum_rlp import rlp

here = Path(__file__).parent
app = runpy.run_path(str(here/"activity_reader.py"))
archive = app["archive"]
example = here.parent/"logbook"/"example"
raw = [(example/(k+".ndjson")).read_bytes() for k in ("blocks", "receipts", "proofs")]
pins = json.loads((example/"pins.json").read_bytes())
tip, binding = pins["tip"], pins["binding"]
accounts, token = app["accounts"], app["token"]


def fresh():
    for f in raw:
        for line in f.splitlines():
            item = json.loads(line)
            yield from item if isinstance(item, list) else (item,)


def recover(records=None):
    return app["rebuild"](fresh() if records is None else records, 12, tip, binding, [8, 9, 11, 12])


def isolate(parent, data):
    path = parent/"test.ndjson"
    path.write_bytes(data)
    path.chmod(0o600)
    return list(archive["raw_records"]([path]))


def alternate(first):
    # Build a second internally consistent example. Keep all receipts and
    # post IDs unchanged. Only the publication branch or its suffix differs.
    rows = list(fresh())
    heads = {int(r["number"], 16): r for r in rows if "number" in r}
    parent = heads[first]["parentHash"]
    for n in range(first, 13):
        head = heads[n]
        fields = list(rlp.decode(rlp.encode(archive["gap"]["header"](head)[0])))
        head["parentHash"] = parent
        fields[0] = bytes.fromhex(parent[2:])
        if n == first:
            fields[12] = b"second branch"
            head["extraData"] = app["hx"](fields[12])
        parent = head["hash"] = app["hx"](app["keccak"](rlp.encode(tuple(fields))))
        for item in rows:
            if item.get("blockNumber") == hex(n):
                item["blockHash"] = parent
                for log in item["logs"]:
                    if "blockHash" in log:
                        log["blockHash"] = parent
    return rows, parent


class Reader(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.v = recover()

    def test_summary_and_private_choice(self):
        expected = json.loads((here.parent/"logbook"/"results"/"activity-example.json").read_bytes())
        view = self.v[12]
        self.assertEqual(view.summary, expected)
        self.assertEqual(view.activity(token("mist"))["earnedDirect"], str(1600*10**18))
        self.assertNotIn("mist", json.dumps(view.summary))
        with self.assertRaises(KeyError):
            view.activity(token("missing"))

    def test_reversed_duplicate_and_fake_identifiers(self):
        originals = list(fresh())
        copies = [dict(v, transactionHash="untrusted", requestId=78) for v in originals]
        rebuilt = recover(reversed(originals+copies))
        for n in self.v:
            for name in ("mist", "fern"):
                self.assertEqual(rebuilt[n].activity(token(name)), self.v[n].activity(token(name)))

    def test_refuse_a_missing_header_and_absent_program(self):
        for key in ("number", "accountProof", "transactionIndex"):
            rows = list(fresh())
            rows.pop(next(i for i, r in enumerate(rows) if key in r))
            with self.assertRaises(ValueError):
                recover(rows)

    def test_refuse_wrong_program_fork_or_wrong_tip(self):
        for data in ([8, 12], [11]):
            for t, p in ((tip, "1"*64), ("0x"+"01"*32, binding)):
                with self.assertRaises(ValueError):
                    app["rebuild"](fresh(), 12, t, p, data)
        for field in ("nonce", "storageHash", "balance", "codeHash", "address"):
            rows = list(fresh())
            p = next(t for t in rows if "accountProof" in t)
            p[field] = "0xf1234" if field in ("nonce", "balance") else "0x"+"11"*(20 if field == "address" else 32)
            with self.assertRaises(ValueError):
                recover(rows)

    def test_no_partial_view_when_later_block_is_damaged(self):
        for field, value in (("status", "0x0"), ("blockHash", "0x"+"0"*64),
                             ("transactionIndex", "0x2"), ("type", "0x3"), ("logs", []),
                             ("logsBloom", "0x"+"00"*256), ("cumulativeGasUsed", "0x177f")):
            rows = list(fresh())
            row = next(r for r in rows if r.get("blockNumber") == "0xc")
            row[field] = value
            with self.assertRaises(ValueError):
                app["rebuild"](rows, 12, tip, binding, [8])

    def test_ignore_nonconsensus_sender_and_reject_position_changes(self):
        rows = list(fresh())
        row = next(r for r in rows if r.get("logs"))
        row["from"] = "wrong"
        row["to"] = "wrong"
        self.assertEqual(recover(rows)[12].summary, self.v[12].summary)
        for key, val in (("removed", True), ("logIndex", "0x04"), ("blockNumber", "0x5"),
                         ("transactionIndex", "0x77"), ("blockHash", "0x0123")):
            altered = copy.deepcopy(rows)
            log = next(r["logs"][0] for r in altered if r.get("logs"))
            log[key] = val
            with self.assertRaises(ValueError):
                recover(altered)

    def test_missing_mixed_line_bad_envelope_and_untrusted_duplicates(self):
        with tempfile.TemporaryDirectory() as d:
            rows = list(fresh())
            records = [dict(id=i, jsonrpc="2.0", result=row) for i, row in enumerate(reversed(rows))]
            data = b"".join(json.dumps(row).encode()+b"\n" for row in records)
            self.assertEqual(recover(isolate(Path(d), data))[12].summary, self.v[12].summary)
            for suffix in (b'{"id":1,"id":2}', b'{"result":true,"error":{}}', b'{"result":null}',
                           b'{"jsonrpc":"2.0","id":3,"result":[],"error":null}', b'[1]', b'{"error":{}}'):
                with self.assertRaises(ValueError):
                    recover(isolate(Path(d), data+suffix+b"\n"))
            record = next(x for x in rows if "transactionIndex" in x)
            with self.assertRaises(ValueError):
                recover(rows + [dict(record, status="0x0" if record["status"] == "0x1" else "0x1")])

    def test_local_text_and_exact_tags(self):
        v = self.v[12]
        self.assertEqual(v.find("@mist"), v.find("ＶＡＬＬＥＹ"))
        self.assertEqual(v.find("灯"), v.find("@mist"))
        self.assertEqual(v.find("دریچه"), v.find("@fern"))
        self.assertEqual(v.find("#valley"), [])
        self.assertEqual(list(app["tags"](app["normal"]("x#caw #CAW #灯 #پرنده #石_1"))),
                         ["#caw", "#灯", "#پرنده", "#石_1"])
        for term in ("@", "#", "#x y", "日本"*414, " "):
            with self.assertRaises(ValueError):
                v.find(term)

    def test_bookmark_survives_transfer_and_refuses_new_origin(self):
        post = self.v[11].find("@mist")[0]
        bookmark = self.v[11].bookmark(post["ID"])
        view = self.v[12]
        shown = view.resolve(bookmark)["post"]
        self.assertEqual(shown["Writer"], post["Writer"])
        self.assertNotEqual(shown["Writer"], shown["holderAtView"])
        for text in (bookmark.replace(binding, "a"*64), bookmark.replace(post["blockHash"], "0x"+"2"*64)):
            self.assertEqual(view.resolve(text), {"available": False})
        with self.assertRaises(ValueError):
            app["select"](view, "open", bookmark+"/extra")

    def test_fresh_alerts_do_not_transfer_as_unread(self):
        k = token("mist")
        old = self.v[8].inbox(k)
        earlier = self.v[11].inbox(k, old["cursor"])
        self.assertEqual([e["kind"] for e in earlier["incoming"]], ["like"])
        self.assertFalse(self.v[11].inbox(k, earlier["cursor"])["incoming"])
        self.assertEqual(self.v[12].inbox(k, earlier["cursor"]), {"resetRequired": True})
        self.assertEqual(self.v[12].inbox(k)["incoming"], [])
        self.assertEqual(len(self.v[12].activity(k)["incoming"]), 1)

    def test_alerts_do_not_cross_forks_names_or_cursor_heights(self):
        k = token("mist")
        earlier, later = self.v[8], self.v[11]
        saved = earlier.inbox(k)["cursor"]
        self.assertEqual(later.inbox(token("fern"), saved), {"resetRequired": True})
        self.assertEqual(earlier.inbox(k, later.inbox(k)["cursor"]), {"resetRequired": True})
        for changed in (saved.replace(binding, "b"*64), saved.replace(earlier.heads[-1], "0x"+"0"*64)):
            self.assertEqual(later.inbox(k, changed), {"resetRequired": True})
        with self.assertRaises(ValueError):
            app["select"](later, "inbox", "mist "+saved+" arbitrary")

    def test_branch_change_with_identical_reaction_and_post_ids(self):
        key = token("mist")
        prev = self.v[8]
        post = prev.find("valley")[0]
        ref, cursor = prev.bookmark(post["ID"]), prev.inbox(key)["cursor"]
        for fork, changed in ((8, True), (9, False)):
            rows, new_tip = alternate(fork)
            self.assertNotEqual(new_tip, tip)
            with self.assertRaises(ValueError):
                recover(rows)
            next_view = app["rebuild"](rows, 12, new_tip, binding, [11])[11]
            self.assertEqual(next_view.find("valley")[0]["ID"], post["ID"])
            self.assertEqual(next_view.resolve(ref)["available"], not changed)
            self.assertEqual(next_view.inbox(key, cursor)["resetRequired"], changed)
            fresh_alerts = next_view.inbox(key)["incoming"]
            self.assertEqual(len(fresh_alerts), 1)
            self.assertNotEqual(fresh_alerts[0]["blockHash"], self.v[11].inbox(key)["incoming"][0]["blockHash"])

    def test_reapplying_transfer_requires_previous_holder(self):
        programs, chain = archive["verify"](fresh(), 12, tip, binding)
        book = accounts["Accounts"](programs)
        for n, (head, batch) in enumerate(chain, 1):
            for i, (ok, logs) in enumerate(batch):
                if n == 12:
                    with self.assertRaises(ValueError):
                        book.apply((n, head, i), ok, logs)
                        book.apply((n, head, i), ok, logs)
                    return
                book.apply((n, head, i), ok, logs)
        self.fail("no transfer")

    def test_no_double_credit_and_multiple_names_of_one_owner(self):
        shares = accounts["Earners"]()
        a, b, c = (accounts["Name"]() for _ in range(3))
        a.owner = b.owner = b"x"*20
        c.owner = b"y"*20
        for name in (a, b, c):
            shares.resize(name, 3)
        shares.allocate(a.owner, 7, 3)
        self.assertEqual([n.credit for n in (a, b, c)], [0, 0, 7])
        self.assertEqual(c.pending, 7)
        shares.resize(c, 11)
        self.assertEqual((c.rewards, c.pending, c.credit), (7, 0, 7))
        with self.assertRaises(ValueError):
            shares.allocate(a.owner, 9, 17)

    def test_indivisible_amounts_carry_without_inflation(self):
        shares = accounts["Earners"]()
        a, b = accounts["Name"](), accounts["Name"]()
        for weight, name in ((2, a), (5, b)):
            shares.resize(name, weight)
        for _ in range(701):
            shares.allocate(b"z"*20, 1, 7)
        self.assertEqual((a.credit, b.credit), (200, 501))
        self.assertEqual(a.rewards+b.rewards, shares.paid)
        shares.resize(a, 0)
        self.assertEqual((a.pending, b.pending), (0, 0))
        self.assertEqual(shares.members, [b])


if __name__ == "__main__":
    unittest.main()
