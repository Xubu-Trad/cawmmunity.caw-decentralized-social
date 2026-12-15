"""Compare two private, closed Journal-only files on the owner's machine.

No network, restore commands, row-level report, per-record digests or result files.
Use only on trusted, access-controlled local copies, never a running database.
"""
from contextlib import closing
from hashlib import sha256
from itertools import zip_longest
import json
from pathlib import Path
import sqlite3
import stat
import sys

MIGRATIONS = {
    '0000_flock.sql': 'fcf7f9898aa39d15987d0b7a5b01be2adb213c0b12f1706db0edd51aa36313dd',
    '0001_note_photos.sql': 'cf31439f76a722e3faf82c0ed74e2fe297791ce38b743c9632d743e568f9d4c5',
}
# Fixed columns and order, including internal author links, idempotency and media.
TABLES = {
    'hunters': ('id principal name about portrait revision', 'id'),
    'notes': ('id author body board parent stamp request removed photos photo_labels', 'id'),
    'flock': ('follower author', 'follower,author'),
    'marks': ('hunter note action', 'note,action,hunter'),
    'sqlite_sequence': ('name seq', 'name'),
}


class Refused(Exception):
    pass


def require(test, reason):
    if not test:
        raise Refused(reason)


def migrations(db):
    folder = Path(__file__).resolve().parents[1] / 'drizzle'
    for filename, digest in MIGRATIONS.items():
        raw = (folder / filename).read_bytes().replace(b'\r\n', b'\n')
        require(sha256(raw).hexdigest() == digest, 'reference-schema')
        db.executescript(raw.decode('utf8'))


def snapshot(path):
    for end in ('-wal', '-shm', '-journal'):
        other = path.with_name(path.name + end)
        require(not other.exists() and not other.is_symlink(), 'open-or-partial-copy')
    s = path.lstat()
    require(stat.S_ISREG(s.st_mode) and s.st_size > 0, 'closed-regular-file-required')
    return s.st_dev, s.st_ino, s.st_size, s.st_mtime_ns, s.st_ctime_ns


def read(path):
    db = sqlite3.connect(path.resolve(strict=True).as_uri() + '?mode=ro&immutable=1', uri=True)
    try:
        db.execute('PRAGMA trusted_schema=OFF')
        db.execute('PRAGMA temp_store=MEMORY')
        db.execute('PRAGMA query_only=ON')
        require(db.execute('PRAGMA query_only').fetchone() == (1,), 'read-only-required')
        require(db.execute('PRAGMA temp_store').fetchone() == (2,), 'memory-only-required')
        require(db.execute('PRAGMA trusted_schema').fetchone() == (0,), 'version-required')
        return db
    except Exception:
        db.close()
        raise


def schema(db):
    # Do not silently ignore other objects or accept new triggers on a current schema.
    return db.execute('SELECT type,name,tbl_name,sql FROM sqlite_schema ORDER BY type,name').fetchall()


def inspect(db, expected):
    require(schema(db) == expected, 'schema-review')
    require(db.execute('PRAGMA integrity_check').fetchone() == ('ok',), 'integrity')
    require(db.execute('PRAGMA foreign_key_check').fetchone() is None, 'reference')
    require(db.execute('PRAGMA encoding').fetchone() == ('UTF-8',), 'encoding')
    seq = db.execute('SELECT name,seq FROM sqlite_sequence').fetchall()
    high = db.execute('SELECT max(id) FROM notes').fetchone()[0]
    require((not seq and high is None) or (
        len(seq) == 1 and seq[0][0] == 'notes' and type(seq[0][1]) is int
        and seq[0][1] >= max(0, high or 0)), 'sequence')


def rows(db, name, columns, order):
    items = ','.join('typeof(' + c + '),' + c for c in columns.split())
    return db.execute('SELECT ' + items + ' FROM ' + name + ' ORDER BY ' + order)


def compare(original, restored):
    before = snapshot(original), snapshot(restored)
    require(not original.samefile(restored), 'two-independent-files-required')
    with closing(sqlite3.connect(':memory:')) as template:
        migrations(template)
        expected = schema(template)
    missing = object()
    with closing(read(original)) as a, closing(read(restored)) as b:
        for db in (a, b):
            inspect(db, expected)
            db.text_factory = bytes
        represented = True
        for name, (columns, order) in TABLES.items():
            present = False
            for left, right in zip_longest(rows(a, name, columns, order),
                                          rows(b, name, columns, order), fillvalue=missing):
                require(left == right, 'record-or-sequence-difference')
                present = True
            represented = represented and present
        for condition in ('parent IS NOT NULL', "photos != '[]' AND photo_labels != '[]'"):
            represented = represented and a.execute(
                'SELECT 1 FROM notes WHERE ' + condition + ' LIMIT 1').fetchone() is not None
    require(before == (snapshot(original), snapshot(restored)), 'copy-changed')
    return ('PASS_WITHIN_SCOPE', 'equal') if represented else ('INCOMPLETE', 'coverage')


def result(paths):
    if len(paths) != 2:
        return 'INCOMPLETE', 'two-file-paths-required'
    try:
        return compare(*map(Path, paths))
    except Refused as error:
        return 'FAIL', str(error)
    except (OSError, sqlite3.Error, ValueError, RuntimeError, OverflowError):
        return 'INCOMPLETE', 'unreadable-or-unsupported'


if __name__ == '__main__':
    status, reason = result(sys.argv[1:])
    print(json.dumps({'scope': 'two-offline-files', 'status': status, 'reason': reason,
                      'hostedRestoreProven': False, 'release': 'HOLD'}))
    sys.exit({'PASS_WITHIN_SCOPE': 0, 'FAIL': 1, 'INCOMPLETE': 2}[status])
