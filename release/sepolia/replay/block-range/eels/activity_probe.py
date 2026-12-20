"""Private test bridge to the second reader. Never supply expected values."""
from hashlib import sha256
import json
from pathlib import Path
import runpy
import sys

reader = runpy.run_path(str(Path(__file__).with_name("activity_reader.py")))
need = reader["need"]
hx = reader["hx"]


def trace():
    # Compare 46 public toy names, large integer balances, indivisible
    # rewards, stake resizing, owner changes and moving the last leaf.
    pool = reader["accounts"]["Earners"]()
    names = [reader["accounts"]["Name"]() for _ in range(46)]
    for i, name in enumerate(names):
        name.owner = i % 13
    digest = sha256()
    raw = sys.stdin.buffer.read(131073)
    need(len(raw) <= 131072, "test size")
    events = json.loads(raw)
    need(len(events) <= 2048, "test count")
    steps = 0
    for op, index, number in events:
        value = int(number)
        need(0 <= index < len(names) and 0 <= value < 2**95, "trace input")
        a = names[index]
        if op == "stake":
            pool.resize(a, value)
        elif op == "holder":
            a.owner = value
        elif op == "reward":
            weight = sum(b.stake for b in names if b.owner != a.owner)
            pool.allocate(a.owner, value, weight)
        elif op == "spend":
            need(a.credit >= value > 0, "spend")
            a.credit -= value
            a.pending = 0
        else:
            raise ValueError("operation")
        current = [[str(b.credit), str(b.rewards), str(b.pending), str(b.stake)] for b in names]
        digest.update(json.dumps(current, separators=(",", ":")).encode()+b"\n")
        need(sum(b.rewards for b in names) == pool.paid, "reward coverage")
        steps += 1
    return {"steps": steps, "names": len(names), "observations": steps * len(names), "sha256": digest.hexdigest()}


def examine(values):
    end, tip, binding, indices, *files = values
    points = [int(v) for v in indices.split(",")]
    rows = reader["archive"]["raw_records"](files)
    views = reader["rebuild"](rows, int(end), tip, binding, points)
    status, earlier = {}, {}
    for height in sorted(views):
        view = views[height]
        records = {}
        for key in view.names:
            info = view.activity(key)
            observations = view.inbox(key, earlier.get(key))
            earlier[key] = view.inbox(key)["cursor"]
            records[hx(key)] = [info, observations]
        links = []
        for post_id in view.posts:
            value = view.bookmark(post_id)
            links.append([value, view.resolve(value)])
        status[height] = dict(summary=view.summary, records=records, links=links)
    return status


if __name__ == "__main__":
    try:
        need(not sys.flags.optimize and not sys.stdout.isatty(), "local test pipe")
        result = trace() if sys.argv[1:] == ["--weights"] else examine(sys.argv[1:])
        print(json.dumps(result, ensure_ascii=True, separators=(",", ":")))
    except Exception:
        print("INCOMPLETE. Check the receiver inputs.", file=sys.stderr)
        sys.exit(2)
