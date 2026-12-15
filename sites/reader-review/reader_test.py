"""Compare both editions with the locally captured language readers. No network calls."""
import json
from pathlib import Path
import sys
from public_first import load_manifest, inventory, paired_inventory, check_js


def body(pages, key):
    root = pages / key
    reader = json.loads((root / 'index.json').read_bytes())['/i18n.js']
    assert reader['status'] == 200
    return (root / reader['file']).read_bytes()


def verify(first, pages, paired):
    manifest = load_manifest(first / 'separate.json')
    for code, version in [('tech', '13'), ('codes', '16')]:
        site = 'cawmmunity.' + code
        key = site + '/i18n.js'
        a = inventory(first / 'preview', manifest, site)[key]
        b = paired_inventory(paired / 'preview', manifest, site)[key]
        assert a != b
        for good, bad, expected in [('-A', version, a), (version, '-A', b)]:
            assert check_js(body(pages, code + good), expected) == expected
            try:
                check_js(body(pages, code + bad), expected)
            except ValueError as error:
                assert str(error) == 'language reader differs'
                print(code + good, 'matched and refused', code + bad)
            else:
                raise ValueError('mixed up versions')


if __name__ == '__main__':
    if not __debug__:
        raise RuntimeError('Run without -O')
    if len(sys.argv) != 4:
        raise SystemExit('Usage: reader_test.py FIRST PAGES PAIRED')
    verify(*map(Path, sys.argv[1:]))
