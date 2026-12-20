"""Differential tests for the separately usable practice reader. Invented data only."""
from pathlib import Path
import hashlib
import json
import os
import random
import subprocess
import sys

# Isolated mode deliberately excludes the working directory.
sys.path.insert(0, str(Path(__file__).resolve().parent))
from reader import UNIT, FORMAT, LIMIT, statement

HERE = Path(__file__).resolve().parent
READER = HERE / "reader.py"
BROWSER = HERE.parent / "practice.js"
NODE = r"""
const {readFileSync}=require('node:fs');
const {runInNewContext}=require('node:vm');
const local={TextEncoder};
runInNewContext(readFileSync(process.argv[1],'utf8'),local);
const {decode, replay}=local.CAWPractice;
const answer=JSON.parse(readFileSync(0,'utf8')).map(text=>{
  try{return replay(decode(text))}catch{return null}
});
process.stdout.write(JSON.stringify(answer,(_,x)=>typeof x==='bigint'?String(x):x));
"""


def dump(value):
    return json.dumps(value, separators=(",", ":"), ensure_ascii=False)


def encode(rows):
    return dump([FORMAT, rows])


def exercise(rows):
    return subprocess.run(
        ["node", "--input-type=commonjs", "-e", NODE, str(BROWSER)],
        input=json.dumps(rows).encode(), capture_output=True, check=True, timeout=60,
        env={"PATH": os.environ["PATH"]}).stdout


def call(data, flag="--check"):
    return subprocess.run([sys.executable, "-I", "-B", str(READER), flag], input=data,
                          capture_output=True, timeout=15, env={})


def amount(i):
    return str(UNIT * i)


def user(w, name, quantity=100, fund=80000):
    return [["register", w, name, 0, None], ["deposit", w, name, 1, amount(fund)],
            ["stake", w, name, 1, amount(quantity)]]


def rehearsal():
    names = ["nightjar", "rookhand", "veilwing"]
    a, b, c = names
    rows = [r for w, n in zip("ABC", names) for r in user(w, n)]
    rows += [["publish", w, n, 1, "Paper lanterns. 影"] for w, n in zip("ABC", names)]
    rows += [["follow", "A", a, 1, [b, 1]], ["like", "A", a, 1, [2, 1]],
             ["recaw", "A", a, 1, [2, 1]], ["transfer", "B", b, 1, "C"],
             ["publish", "A", a, 1, "The house on the hill."],
             ["unstake", "C", b, 2, amount(100)], ["withdraw", "C", b, 2, amount(114300)]]
    return rows


def many(seed):
    """Up to 64 unequal weights, changed owners, fractional carry and compaction."""
    rng = random.Random(seed)
    rows, caps = [], {}
    size = (3, 7, 17, 32, 33, 42, 64)[seed % 7]
    for i in range(size):
        n, w = "cawname" + str(i), "ABC"[i % 3]
        stake = rng.randrange(1, 123456789)
        caps[n] = [w, 1, stake]
        rows.extend([["register", w, n, 0, None], ["deposit", w, n, 1, amount(20_000_000)],
                     ["stake", w, n, 1, str(stake)]])
    names = tuple(caps)
    previous = []
    charged = set()
    while len(rows) < 360:
        n = rng.choice(names)
        w, epoch, stake = caps[n]
        action = rng.choice(["publish", "publish", "deposit", "stake", "unstake",
                             "withdraw", "transfer", "like", "recaw", "follow"])
        if action == "transfer":
            # Two active stakes always remain on distinct payers.
            if n in names[:2]:
                continue
            arg = rng.choice("ABC".replace(w, ""))
            caps[n] = [arg, epoch + 1, stake]
        elif action == "unstake":
            if not stake or n in names[:2]:
                continue
            delta = rng.choice((stake, rng.randint(1, stake)))
            caps[n][2] -= delta
            arg = str(delta)
        elif action in {"deposit", "withdraw", "stake"}:
            delta = rng.randint(1, 987654321)
            arg = str(delta)
            if action == "stake":
                caps[n][2] += delta
        elif action == "publish":
            arg = rng.choice(["#CAW 🪶", "灯の下", "e\u0301", "مرحبا", "چند سطر", "[]\"{\\}\n☾", "🎐" * 420])
            previous.append(n)
        else:
            if action == "follow":
                ref = dest = rng.choice(names)
            elif previous:
                ref = rng.randint(1, len(previous))
                dest = previous[ref - 1]
            else:
                continue
            tag = action, n, ref
            if caps[dest][0] == w or tag in charged:
                continue
            arg = [ref, caps[dest][1]]
            charged.add(tag)
        rows.append([action, w, n, epoch, arg])
    return rows


def invalid(rows):
    good = encode(rows)
    yield good + " "
    yield good[:-2]
    yield dump([FORMAT, rows, {"balance": "1000000"}])
    yield dump(["another-version", rows])
    yield dump({"scope": "SIMULATION_ONLY", "verified": True})
    yield good.replace(",1,", ",1.0,", 1)
    yield good.replace(",1,", ",true,", 1)
    yield encode([["register", "A", "x", False, None]])
    yield encode([["register", "A", "x\n", 0, None]])
    yield encode([["register", "A", "x"*65, 0, None]])
    yield encode([["register", "A", "A", 0, None]])
    yield encode([["register", "Z", "abc", 0, None]])
    yield encode([["register", "A", "demo", 0, None, 0]])
    yield encode(user("A", "privatechoice") + [["publish", "A", "privatechoice", 1, "no peers"]])
    yield encode([["register", "A", "user" + str(i), 0, None] for i in range(65)])
    yield encode([["register", "A", "one", 0, None]] * 361)
    yield encode([["register", "A", "x", 0, None], ["register", "A", "y", 0, None],
                  ["register", "A", "z", 0, None]])
    yield encode(rows + [["withdraw", "B", "rookhand", 1, "1"]])
    yield encode(rows + [["withdraw", "C", "rookhand", 2, "1"]])
    yield encode(rows + [["transfer", "C", "rookhand", 2, "B"],
                         ["deposit", "B", "rookhand", 1, "1"]])
    for arg in ["", "\ufeff", "a\x7f", "s\x00", "🐦"*421, "\t \n", None, True, [], 1]:
        yield encode(rows + [["publish", "A", "nightjar", 1, arg]])
    for what in ["withdraw", "deposit", "stake", "unstake"]:
        for arg in ("-1", "+1", "1\n", "01", "0", 1, True, "9"*37, "2.3"):
            yield encode(rows + [[what, "A", "nightjar", 1, arg]])
    for kind in ["like", "recaw", "follow"]:
        for ref in ([False, 1], [1, 1], [2, True], [-1, 1], [0, 1], [2, 1], [2, 2],
                    ["rookhand", 2], ["rookhand", 1], ["nightjar", 1], []):
            yield encode(rows + [[kind, "A", "nightjar", 1, ref]])


def run():
    if not __debug__:
        sys.exit("Run without Python optimizations.")
    rows = rehearsal()
    inputs = [encode(rows[:i]) for i in range(len(rows)+1)]
    inputs += [encode([["register", "A", "a"*length, 0, None]]) for length in [1,2,3,4,5,6,7,8,9,64]]
    scripts = [many(j) for j in range(21)]
    for script in scripts:
        for k in (100, 201, 305, 359, 360):
            inputs.append(encode(script[:k]))
    total = len(inputs)
    inputs += list(invalid(rows))
    checked = 0
    for i in range(0, len(inputs), 10):
        block = inputs[i:i+10]
        js = json.loads(exercise(block))
        assert len(js) == len(block)
        for j, (test, expected) in enumerate(zip(block, js)):
            assert (expected is not None) == (i+j < total), ("browser", i+j)
            try:
                actual = statement(test.encode())
            except ValueError:
                actual = None
            assert actual == expected, ("different", i+j,
                [k for k in (expected or {}) if (actual or {}).get(k) != expected[k]])
            checked += 1
    data = encode(rows).encode()
    stats = call(data)
    result = call(data,"--statement")
    assert stats.returncode == result.returncode == 0
    assert not stats.stderr and not result.stderr and b"rookhand" not in stats.stdout
    assert json.loads(stats.stdout)["actions"] == 19
    data_out = json.loads(result.stdout)
    assert data_out["vault"] == amount(125700)
    assert [a["credit"] for a in data_out["accounts"]] == [amount(i) for i in (38900,0,86600)]
    old = data_out["accounts"][1]
    assert (old["owner"],old["epoch"]) == ("C",2)
    assert (old["direct"],old["rewards"]) == (amount(27600),amount(11700))
    assert data_out["posts"][1]["writer"] == "B"
    broken = [data+b"\n",data[:400], b"\xff", b"["*50000, b"\x00"*(LIMIT+1),
              data.replace(b"rookhand",b"PRIVATE",1), data.replace(b"rookhand",b"\\ud800",1),
              data.replace(b"rookhand",b"\x80",1), b'["caw.practice.actions/1",[[1e10]]]']
    for bad in broken:
        resp = call(bad,"--statement")
        assert resp.returncode == 2 and resp.stdout == b""
        assert resp.stderr.startswith(b"INCOMPLETE") and b"PRIVATE" not in resp.stderr
    print(json.dumps(dict(scope="INVENTED_PRACTICE_ONLY", browserSHA256=hashlib.sha256(BROWSER.read_bytes()).hexdigest(),
              acceptedViews=total, rejectedViews=checked-total, malformedCLI=len(broken),
              referenceActions=19, matchedVaultWholeUnits=125700,
              maximumNames=64, maximumActions=360, fullLengthRuns=len(scripts),
              usesNetwork=False, realFunds=False, verifiedOwnership=False, publicRelease=False),indent=2))


if __name__ == "__main__":
    run()
