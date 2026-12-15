"""Make a CARv1 UnixFS directory from just the four exported read-only assets.
Never upload or pin. Run the independent reader before accepting an archive.
"""
from base64 import b32encode
from hashlib import sha256
from pathlib import Path
from collections import OrderedDict
from zipfile import ZipFile, ZipInfo, ZIP_STORED
import argparse
import json
import re


NAMES = ('entry.js', 'index.html', 'vale.webp', 'wallet.css')
CHUNK = 262144


def need(ok, reason):
    if not ok:
        raise ValueError(reason)


def digest(raw):
    return sha256(raw).hexdigest()


def text(cid):
    return 'b' + b32encode(cid).decode('ascii').lower().rstrip('=')


def u(n):
    need(0 <= n <= 1 << 30, 'invalid size')
    return bytes([n]) if n < 128 else bytes([(n & 127) | 128]) + u(n >> 7)


def field(key, value):
    return u(key * 8 + 2) + u(len(value)) + value


def pack(entries):
    blocks = OrderedDict()

    def block(codec, payload):
        cid = bytes([1, codec, 18, 32]) + sha256(payload).digest()
        need(len(payload) <= CHUNK, 'oversized block')
        blocks[cid] = payload
        return cid, len(payload)

    def node(data, children):
        links = []
        total = 0
        for name, (cid, size) in children:
            link = field(1, cid)
            if name is not None:
                link += field(2, name.encode('ascii'))
            links.append(field(2, link + u(24) + u(size)))
            total += size
        key, length = block(112, b''.join(links) + field(1, data))
        return key, length + total

    def file(payload):
        if len(payload) <= CHUNK:
            return block(85, payload)
        children = [(None, block(85, payload[i:i+CHUNK])) for i in range(0, len(payload), CHUNK)]
        sizes = b''.join(u(32) + u(size) for _, (_, size) in children)
        return node(u(8)+u(2)+u(24)+u(len(payload))+sizes, children)

    links = [(name, file(data)) for name, data in sorted(entries.items())]
    root, _ = node(u(8)+u(1), links)
    # Canonical DAG-CBOR. A single CID tagged 42 with multibase identity prefix.
    header = bytes.fromhex('a265726f6f747381d82a582500') + root + bytes.fromhex('6776657273696f6e01')
    car = u(len(header)) + header
    for cid in [root, *[k for k in blocks if k != root]]:
        body = cid + blocks[cid]
        car += u(len(body)) + body
    return car, dict(root=text(root), blocks=len(blocks),
                     files={name:dict(sha256=digest(entries[name]), size=len(entries[name]),
                                     cid=text(cid)) for name, (cid, _) in links})


def read(path, limit):
    need(path.is_file() and not path.is_symlink() and 0 < path.stat().st_size <= limit, path.name)
    body = path.read_bytes()
    need(0 < len(body) <= limit, path.name)
    return body


def ledger(folder):
    need(folder.is_dir() and not folder.is_symlink(), 'export folder')
    need(sorted(p.name for p in folder.iterdir()) == list(NAMES), 'expected only the four ledger assets')
    files = {name:read(folder/name, 4*1024*1024) for name in NAMES}
    need(sum(map(len, files.values())) <= 6*1024*1024, 'oversized export')
    for word in [b'eth_sendTransaction', b'eth_sendRawTransaction', b'eth_sign', b'personal_sign',
                 b'/fixture', b'/submit', b'/relays', b'caw.flights.', b'wallet_addEthereumChain']:
        need(word not in files['entry.js'], 'unexpected capability')
    need(b'./entry.js' in files['index.html'] and b'id="action"' not in files['index.html'],
         'expected read-only page')
    need(pack({})[1]['root'] == 'bafybeiczsscdsbs7ffqz55asqdf3smv6klcw3gofszvwlyarci47bgf354',
         'UnixFS empty directory control')
    return pack(files)


def companion(preview, dest):
    # An optional signed-out *local* reproduction. Never imported to IPFS.
    index = read(preview/'SHA256SUMS', 131072)
    items = {'sites/preview/SHA256SUMS':index}
    for line in index.decode('ascii').splitlines():
        m = re.fullmatch(r'([0-9a-f]{64})  (cawmmunity\.(?:tech|codes)/[a-z0-9][a-z0-9.-]*)', line)
        need(m, 'unexpected name')
        pin, name = m.groups()
        body = read(preview/name, 8*1024*1024)
        need(digest(body) == pin and 'sites/preview/'+name not in items, 'invalid entry')
        items['sites/preview/'+name] = body
    need(len(items) == 197, 'unexpected number of static files')
    home = Path(__file__).resolve().parent.parent
    parts = ['access/preview.mjs','test-host.mjs','build-worker.mjs','flock-api.mjs']
    parts.extend(str(p.relative_to(home).as_posix()) for p in (home/'drizzle').rglob('*')
                 if p.is_file() and p.suffix in ('.sql','.json'))
    for name in parts:
        items['sites/'+name] = read(home/name, 4*1024*1024)
    with ZipFile(dest, mode='x', compression=ZIP_STORED) as release:
        for name, body in sorted(items.items()):
            info = ZipInfo(name, (1980, 1, 1, 0, 0, 0))
            info.create_system = 3
            info.external_attr = 0o100644 << 16
            release.writestr(info, body)
    return {'sha256':digest(dest.read_bytes()),'files':len(items),'inventory':digest(index)}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('export', type=Path)
    parser.add_argument('destination', type=Path)
    parser.add_argument('--preview', type=Path)
    args = parser.parse_args()
    data, report = ledger(args.export)
    dst = args.destination
    dst.mkdir()
    with (dst/'ledger.car').open('xb') as stream:
        stream.write(data)
    report.update(carSha256=digest(data), bytes=len(data), profile='caw-ledger-unixfs-v1',
                  uploaded=False, pinned=False, independentOperator=False)
    if args.preview:
        report['companion'] = companion(args.preview, dst/'sites-local.zip')
    doc = json.dumps(report, sort_keys=True, indent=2)+'\n'
    (dst/'artifacts.json').write_text(doc, encoding='utf8', newline='\n')
    print(doc, end='')
