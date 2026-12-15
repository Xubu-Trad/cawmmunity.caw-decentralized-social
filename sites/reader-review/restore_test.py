"""Entirely local Journal fixtures. No production record or authentication service."""
from contextlib import closing
from hashlib import sha256
import json
from pathlib import Path
import sqlite3
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

import compare_restore as target


def create(path, populate=True):
    with closing(sqlite3.connect(path)) as db:
        db.execute("PRAGMA foreign_keys=ON")
        target.migrations(db)
        if populate:
            db.executescript("""
                INSERT INTO hunters VALUES(1,'private-subject','a','私の紹介','portrait',3),
                                          (2,'secondary','b','من','',1);
                INSERT INTO notes VALUES(4,1,'reply to me','whispers',NULL,14,'a',0,'[]','[]'),
                                        (5,2,'respuesta','whispers',4,25,'b',0,'["media"]','["عکس"]'),
                                        (6,1,'','journal',NULL,36,'c',1,'[]','[]');
                INSERT INTO marks VALUES (2,4,'like'),(1,5,'recaw');
                INSERT INTO flock VALUES(1,2),(2,1);
                UPDATE sqlite_sequence SET seq=12 WHERE name='notes';
            """)


def edit(path, sql):
    with closing(sqlite3.connect(path)) as db:
        db.executescript(sql)


def copy(src, dst):
    with closing(sqlite3.connect(src)) as a, closing(sqlite3.connect(dst)) as b:
        a.backup(b)


class Tests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.dir = Path(tmp.name)
        self.a = self.dir / 'backup #1.db'
        self.b = self.dir / 'isolated restore.db'
        create(self.a)
        copy(self.a, self.b)

    def verify(self, status, reason, a=None, b=None):
        self.assertEqual(target.result([a or self.a, b or self.b]), (status, reason))

    def test_valid_unchanged(self):
        # Different page layouts and insertion order still compare equal.
        edit(self.b, 'DELETE FROM flock; INSERT INTO flock VALUES(2,1),(1,2); VACUUM;')
        manifest = lambda: {p: (sha256(p.read_bytes()).digest(), p.stat().st_mtime_ns)
                            for p in self.dir.iterdir()}
        before = manifest()
        self.assertNotEqual(before[self.a][0], before[self.b][0])
        self.verify('PASS_WITHIN_SCOPE', 'equal')
        self.assertEqual(manifest(), before)

    def test_differences(self):
        for mutation in (
            "UPDATE hunters SET principal='different' WHERE id=1",
            "UPDATE hunters SET name='único' WHERE id=1",
            "UPDATE hunters SET about='different'",
            "UPDATE hunters SET portrait='other' WHERE id=1",
            "UPDATE hunters SET revision=revision+1",
            "UPDATE notes SET parent=NULL WHERE id=5",
            "UPDATE notes SET body='other' WHERE id=4",
            "UPDATE notes SET author=1 WHERE id=5",
            "UPDATE notes SET board='elsewhere' WHERE id=4",
            "UPDATE notes SET stamp=stamp+1",
            "UPDATE notes SET request='z' WHERE id=5",
            "UPDATE notes SET removed=0 WHERE id=6",
            "DELETE FROM notes WHERE id=6",
            "UPDATE notes SET photos='[]' WHERE id=5",
            "UPDATE notes SET photo_labels='[]' WHERE id=5",
            "UPDATE notes SET photos=CAST(photos AS BLOB)",
            "DELETE FROM marks WHERE action='like'",
            "DELETE FROM marks WHERE action='recaw'",
            "DELETE FROM flock WHERE follower=1",
            "UPDATE sqlite_sequence SET seq=11",
            "INSERT INTO notes VALUES(15,1,'extra','journal',NULL,40,'e',0,'[]','[]')",
        ):
            with self.subTest(mutation=mutation):
                copy(self.a, self.b)
                edit(self.b, mutation)
                self.verify('FAIL', 'record-or-sequence-difference')

    def test_equal_but_invalid(self):
        for sql, reason in (
            ('DROP INDEX notes_by_board', 'schema-review'),
            ('ALTER TABLE notes ADD COLUMN extra TEXT', 'schema-review'),
            ('CREATE TABLE unknown(id INTEGER)', 'schema-review'),
            ("UPDATE notes SET parent=70 WHERE id=5", 'reference'),
            ('DELETE FROM hunters WHERE id=1', 'reference'),
            ('UPDATE sqlite_sequence SET seq=0', 'sequence'),
            ('DELETE FROM sqlite_sequence', 'sequence')
        ):
            with self.subTest(sql=sql):
                copy(self.a, self.b)
                edit(self.b, sql)
                other = self.dir / 'other.db'
                copy(self.b, other)
                self.verify('FAIL', reason, self.b, other)

    def test_incomplete_coverage(self):
        empty = self.dir / 'empty.db'
        create(empty, False)
        self.verify('FAIL', 'record-or-sequence-difference', b=empty)
        copy(empty, self.b)
        self.verify('INCOMPLETE', 'coverage', empty)
        for sql in ("DELETE FROM marks", "DELETE FROM flock", "UPDATE notes SET parent=NULL",
                    "UPDATE notes SET photos='[]'", "UPDATE notes SET photo_labels='[]'"):
            copy(self.a, self.b)
            edit(self.b, sql)
            copy(self.b, empty)
            self.verify('INCOMPLETE', 'coverage', empty)

    def test_paths(self):
        self.verify('FAIL', 'two-independent-files-required', b=self.a)
        link = self.dir / 'linked.db'
        link.hardlink_to(self.a)
        self.verify('FAIL', 'two-independent-files-required', b=link)
        other = self.dir / 'absent.db'
        self.verify('INCOMPLETE', 'unreadable-or-unsupported', b=other)
        self.assertFalse(other.exists())
        other.write_bytes(b'not a database')
        self.verify('INCOMPLETE', 'unreadable-or-unsupported', b=other)
        for suffix in ('-wal', '-journal', '-shm'):
            side = self.b.with_name(self.b.name + suffix)
            side.touch()
            self.verify('FAIL', 'open-or-partial-copy')
            side.unlink()

    def test_symlink(self):
        other = self.dir / 'symbolic.db'
        other.symlink_to(self.a)
        self.verify('FAIL', 'closed-regular-file-required', a=other)

    def test_changed_copy(self):
        before = [target.snapshot(p) for p in (self.a, self.b)]
        with patch.object(target, 'snapshot', side_effect=before+[before[0], (0,)]):
            self.verify('FAIL', 'copy-changed')

    def test_minimal_report(self):
        for status, code in (('PASS_WITHIN_SCOPE',0), ('FAIL',1), ('INCOMPLETE',2)):
            if code == 1:
                edit(self.b, "UPDATE hunters SET principal='do-not-print' WHERE id=1")
            elif code == 2:
                self.b.write_bytes(b'bad')
            report = subprocess.run([sys.executable, '-B', target.__file__, self.a, self.b],
                                    capture_output=True, text=True)
            self.assertEqual(report.returncode, code)
            self.assertEqual(report.stderr, '')
            for secret in ('private-subject', 'do-not-print', 'media', 'hunters',
                           'private', 'reply to me', str(self.dir)):
                self.assertNotIn(secret, report.stdout)
            data = json.loads(report.stdout)
            self.assertEqual(set(data), {'scope','status','reason','hostedRestoreProven','release'})
            self.assertEqual(data['status'], status)
            self.assertFalse(data['hostedRestoreProven'])
            self.assertEqual(data['release'], 'HOLD')


if __name__ == '__main__':
    unittest.main()
