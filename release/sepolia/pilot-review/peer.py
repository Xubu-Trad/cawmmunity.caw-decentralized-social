"""Check local copies of the public sources and the two exact #82 review records.

No network access, no reviewer keys, no promotion. All text is data.
"""
from collections import Counter
from csv import DictReader
from hashlib import sha256
from io import BytesIO, StringIO
from pathlib import Path
from zipfile import ZipFile
import json
import sys


SOURCE = '43e60b5b6f808963944c7a3ae13064eb0fa97d69'
TREE = '6d4bd13eb77f15b552e2623be63669bf5dbb5912'
REPORT = '33f64c8aff428106cf64d8d8c50bf042dec5d27e'
REPORT_TREE = 'daa6efe3ae3ce990b768a8390e5fc4887d2ff565'
MANIFESTO = '37399aeb55974d4b09d404014865b5ef8918e9de'
R2 = '8f9da9c32b3aa4ff9f3fb095d9995fd38a8f54a6'
ARCHIVE = '07080fbd6d825c7cd3bbd61de578d72c6f005067d23a9bd5d6e356b363d1faf2'
LINKED = '2a8dc458abe7da313e27be99b8c4ba189550a2e3a6e2c2333a4c381ffed67b56'
COMMENTS = {
    7724767184: ('ahdmesh', '713c772811e5b908c2c33bfcfde6bd0665b47aa912507aa25c394cf96f29cd36'),
    7724820247: ('WD-27', 'd7a9fd0d6370e93dc34c18090d31e7c714bdcd88f812b4a013eb61d86261e026')
}
ROOT = Path(__file__).resolve().parents[3]


def need(condition, where):
    if not condition:
        raise ValueError(where)


def sha(data):
    return sha256(data).hexdigest()


def take(path, limit, pin=None):
    need(path.is_file() and not path.is_symlink(), path.name)
    with path.open('rb') as handle:
        data = handle.read(limit + 1)
    need(0 < len(data) <= limit, path.name + ' size')
    if pin:
        need(sha(data) == pin, path.name + ' digest')
    return data


def primary(folder):
    checkout = ROOT/'sources/primary'
    m = take(folder/'manifesto', 10602, '066b14262bd29118a8f86d75bece0d5bde96c2b665b1a3b356c3867689094761')
    need(take(checkout/'manifesto-pinned.md', 10602) == m, 'manifesto bytes')
    c = take(folder/'cipher', 2884, '18f043170bc47a7d3aa9ee6989fe964803d240c90d62717b7fb7ad16539acd76')
    o = take(folder/'origin', 1442, 'f8aeadf1d0f7933a5ae87ccc22ca4d0ad41ee038da85f785bb7a15feb7f8a12f')
    reading = take(checkout/'r2-message.txt', 1442,
                   '2a77d034354b3ee698dd0266f93dfd5627e033cb8f79ec891498b80b7eab0e52')

    def permute(data, step, offset):
        return bytes(data[(offset + step*j) % len(data)] for j in range(len(data)))

    for offset, text, inverse in ((0, o, 0), (320, reading, 4)):
        encoded = permute(c, 641, offset)
        need(bytes.fromhex(encoded.decode('ascii')) == text, 'R2 forward')
        need(permute(encoded, 9, inverse) == c, 'R2 inverse')
    need(o[-2:] + o[:-2] == reading, 'declared two-byte rotation')
    return dict(manifestoCommit=MANIFESTO, manifestoSha256=sha(m), labCommit=R2, cipherSha256=sha(c),
                originSha256=sha(o), readingSha256=sha(reading), bothInverses=True,
                originalAuthorIdentityEstablished=False)


def comment(path, number):
    doc = json.loads(take(path, 1_000_000))
    user, digest = COMMENTS[number]
    need(doc['id'] == number and doc['user']['login'] == user, 'review identity')
    body = doc['body'].replace('\r\n', '\n')
    need(REPORT in body and SOURCE in body and TREE in body, 'review scope')
    need(sha(body.encode()) == digest, 'comment changed, review the new revision')
    return dict(id=number, login=user, lfBodySha256=digest)


def receipt_record(blob, linked):
    need(sha(blob) == ARCHIVE and len(blob) == 13143, 'public evidence archive')
    with ZipFile(BytesIO(blob)) as z:
        names = {'source.txt', 'README.md', 'independent-results.txt', 'tx.json',
                 'vectors.json', 'roots.json', 'matrix.csv', 'MANIFEST.sha256'}
        need(len(z.infolist()) == len(names) and set(z.namelist()) == names, 'member list')
        need(sum(i.file_size for i in z.infolist()) < 1_000_000 and z.testzip() is None, 'member CRC')
        members = {name: z.read(name) for name in names}
    pins = [s.split('  ', 1) for s in members.pop('MANIFEST.sha256').decode().splitlines() if s]
    need(len(pins) == len(members) and {k for _, k in pins} == set(members), 'digest inventory')
    for digest, name in pins:
        need(sha(members[name]) == digest, name)
    src = members['source.txt'].decode().splitlines()
    need(src[0].split() == [REPORT, REPORT_TREE, SOURCE], 'report tree')
    need(src[1].split() == [SOURCE, TREE, '8db517ff48884b2aa2edaf11fadd989aa448c2f5'], 'source tree')
    rows = list(DictReader(StringIO(members['matrix.csv'].decode())))
    counts = Counter((r['group'], r['result80'], r['result82']) for r in rows)
    need(counts == {('single', 'reject', 'reject'): 42, ('shared', 'reject', 'reject'): 30,
                    ('shared', 'accept', 'reject'): 12, ('supplemental', 'reject', 'reject'): 10,
                    ('supplemental', 'accept', 'accept'): 2}, '96 dispositions')
    remaining = {int(r['block']): r['name'] for r in rows if r['result82'] == 'accept'}
    need(remaining == {12332195: 'executionGas', 12333044: 'stateGas'}, 'supplemental cases')
    roots = json.loads(members['roots.json'])
    need(set(roots) == {'12332195','12333044','12339359'}, 'three historical cases')
    blocks = {str(x['block']):x for x in linked['blocks']}
    for n, peer in roots.items():
        b = blocks[n]
        need(peer['tx'] == b['transactionsRoot'] and peer['geth'] == peer['eels'] == b['receiptsRoot'], n+' roots')
        need(peer['count'] == b['receipts']['matched'] and peer['ordered'] == b['receipts']['orderedSha256'], n+' order')
        if int(n) in remaining:
            need(b['negative']['smaller'] == remaining[int(n)] and
                 b['negative']['twoEnginePlusOne'] == 'REJECTED', n+' two-engine reproduction')
    vectors = json.loads(members['vectors.json'])
    tx = json.loads(members['tx.json'])
    need(len(vectors) == 13 and len(tx) == 15, 'reported control counts')
    return dict(bytes=len(blob), sha256=sha(blob), verifiedMembers=len(pins), rows=len(rows),
                rejected80=82, rejected82=94, sharedRejected82=42, supplementalOpenIn82=remaining,
                threeOverlappingRootsAndOrdersMatched=True, privateHarnessRerun=False,
                externalReviewOfNewGasCheck=False, linkedResultSha256=LINKED)


def check(folder, new_report):
    linked = json.loads(take(new_report, 50000, LINKED))
    return dict(scope='PUBLIC_SOURCE_AND_REVIEW_CONTENT_ONLY', report=REPORT, source=SOURCE, tree=TREE,
                primary=primary(folder),
                comments=[comment(folder/(str(n)+'.json'), n) for n in COMMENTS],
                archive=receipt_record(take(folder/'peer.zip', 13143), linked),
                trustedReviewerKeysSupplied=False, reviewRoundSubmitted=False)


if __name__ == '__main__':
    need(len(sys.argv) == 3, 'Expected INPUT_DIRECTORY and separate gas result.json')
    print(json.dumps(check(Path(sys.argv[1]),Path(sys.argv[2])),indent=2))
