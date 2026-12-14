"""Measure original files, then optionally fetch each public copy over HTTPS."""
import argparse
import hashlib
import json
import re
import ssl
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from xml.etree import ElementTree as ET

from PIL import Image

ROOT = Path(__file__).resolve().parents[2]
PIN = 'f9a2f9c2152f52fcfe6c98f8ac791d0b0e241216db7e4d807093308651aea3dc'
DOMAINS = ['cawmmunity.tech', 'cawmmunity.codes']


def measure(path):
    if path.is_symlink() or not path.is_file():
        raise ValueError(path)
    if path.suffix == '.svg':
        view = ET.parse(path).getroot().attrib['viewBox']
        size = [int(v) for v in re.split(r'[, ]+', view)[2:]]
    else:
        with Image.open(path) as im:
            size = list(im.size)
            im.verify()
    return hashlib.sha256(path.read_bytes()).hexdigest(), size


def inventory(dist):
    records = {}
    for key in ['integration/local-console/registration/web-art', 'sites',
                *('dist/' + site for site in DOMAINS)]:
        folder = dist / key[5:] if key.startswith('dist/') else ROOT / key
        for path in sorted(folder.iterdir()):
            if path.suffix.lower() in {'.png', '.webp', '.svg', '.avif', '.jpg', '.jpeg'}:
                records[key + '/' + path.name] = measure(path)
    data = ''.join(f'{records[k][0]}  {k}\n' for k in sorted(records))
    if hashlib.sha256(data.encode()).hexdigest() != PIN:
        raise RuntimeError('Original artwork path or bytes changed')
    return records


class Direct(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args):
        raise ValueError('Origin redirected')


def check(path):
    url = 'https://' + path[5:]
    for delay in [0, 1, 3]:
        time.sleep(delay)
        try:
            client = urllib.request.build_opener(Direct, urllib.request.HTTPSHandler(context=ssl.create_default_context()))
            req = urllib.request.Request(url, headers={'User-Agent': 'CAW-artwork-integrity/1'})
            with client.open(req, timeout=25) as res:
                if res.status != 200 or res.url != url:
                    raise ValueError('URL or status')
                return hashlib.sha256(res.read(16 * 1024 * 1024 + 1)).hexdigest()
        except (OSError, ValueError) as err:
            problem = type(err).__name__ + ' ' + str(getattr(err, 'code', ''))
    return problem.strip()


if __name__ == '__main__':
    cli = argparse.ArgumentParser()
    cli.add_argument('output', type=Path)
    cli.add_argument('--dist', type=Path, default=ROOT / 'sites' / 'dist')
    cli.add_argument('--live', action='store_true')
    args = cli.parse_args()
    records = inventory(args.dist)
    rows = [dict(path=k, sha256=v[0], dimensions=v[1]) for k, v in sorted(records.items())]
    print(len(rows), 'paths,', len({r['sha256'] for r in rows}), 'distinct, SHA-256', PIN, flush=True)
    if args.live:
        copies = [r for r in rows if r['path'].startswith('dist/')]
        with ThreadPoolExecutor(max_workers=4) as pool:
            for r, result in zip(copies, pool.map(check, (row['path'] for row in copies))):
                r['observed'] = result
        failures = [r['path'] for r in copies if r['sha256'] != r['observed']]
        print(len(copies) - len(failures), '/', len(copies), 'public matches. Differences', failures)
    args.output.write_text(json.dumps(rows, indent=2) + '\n')
    if args.live and failures:
        raise SystemExit(1)
