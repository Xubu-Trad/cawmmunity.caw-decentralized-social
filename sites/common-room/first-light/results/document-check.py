"""Read public homepages against a separately built pair, without executing scripts.
Use a checkout containing the existing transport checker. No cookies or redirects.
The checker records only comparisons and fixed digests. Never store a challenge.
"""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import runpy

check = runpy.run_path(str(Path(__file__).resolve().parents[2] / 'transport' / 'check-delivery.py'))
parse = argparse.ArgumentParser()
parse.add_argument('build', type=Path)
parse.add_argument('--only', choices=('codes', 'tech'))
args = parse.parse_args()
zones = (args.only,) if args.only else ('codes', 'tech')
build = json.loads((args.build / 'build.json').read_bytes())
expected = {}
for z in zones:
    doc = (args.build / ('cawmmunity.' + z) / 'public' / 'index.html').read_bytes()
    expected[z] = sha256(doc).hexdigest()
    if expected[z] != build['builds'][z]['files']['index.html']:
        raise SystemExit('Check the local build before comparing pages.')
rows = []
for turn in range(1, 4):
    for z in zones:
        try:
            row = check['get'](z, expected[z])
        except Exception as error:
            row = {'recognized': False, 'errorClass': type(error).__name__}
        rows.append(dict(site=z, at=check['now'](), turn=turn, **row))
print(json.dumps({'source': build['revision'], 'checks': rows}, indent=2))
if not all(r['recognized'] for r in rows):
    raise SystemExit(1)
