"""Check a stopped Linux/WSL fixture on private copies, without starting Anvil."""
import argparse
import gzip
import importlib.util
import shutil
import sqlite3
import tempfile
from pathlib import Path

spec = importlib.util.spec_from_file_location('portal', Path(__file__).with_name('persistent-portal.py'))
portal = importlib.util.module_from_spec(spec)
spec.loader.exec_module(portal)


def rejected(home, error, reason):
    files = [home / 'ledger.gz', home / portal.DB]

    def contents():
        return [p.read_bytes() if p.exists() else None for p in files]

    before = contents()
    try:
        portal.load(home)
    except error:
        assert contents() == before, 'Failed load changed a file'
        print('PASS refused', reason, 'without replacing data')
    else:
        raise AssertionError('Accepted ' + reason)


def check(source, home):
    if not source.is_absolute() or (source / 'running.json').exists():
        raise ValueError('Pass an absolute path to a stopped test fixture')
    ledger, database = home / 'ledger.gz', home / portal.DB
    database.parent.mkdir(mode=0o700)

    def copy(path):
        shutil.copyfile(source / path.relative_to(home), path)
        path.chmod(0o600)

    copy(ledger)
    copy(database)
    loaded = portal.load(home)
    state, height = loaded['state'], int(loaded['tip']['number'], 16)
    assert height == state['best_block_number'] == len(state['blocks']) - 1
    assert len(state['historical_states']) >= height and state['transactions']
    print('PASS saved head', height, 'transactions', len(state['transactions']))

    ledger.unlink()
    rejected(home, FileNotFoundError, 'missing chain')
    copy(ledger)
    payload = gzip.decompress(ledger.read_bytes())
    ledger.write_bytes(gzip.compress(payload + b' '))
    rejected(home, RuntimeError, 'snapshot checksum mismatch')
    copy(ledger)
    database.unlink()
    rejected(home, FileNotFoundError, 'missing DM archive')
    database.write_bytes(b'invalid archive')
    database.chmod(0o600)
    rejected(home, sqlite3.DatabaseError, 'damaged DM archive')
    copy(database)
    db = sqlite3.connect(database)
    try:
        for table in ('messages', 'inheritances', 'device_backups'):
            count = db.execute('SELECT count(*) FROM ' + table).fetchone()[0]
            print('Saved', table, count)
        db.execute("UPDATE local_deployment SET binding='different-deployment'")
        db.commit()
    finally:
        db.close()
    rejected(home, RuntimeError, 'another deployment’s DM archive')
    copy(database)
    assert portal.load(home)['tip'] == loaded['tip']
    print('PASS original pair still loads on fresh copies')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--home', type=Path, required=True)
    with tempfile.TemporaryDirectory() as folder:
        check(parser.parse_args().home, Path(folder))
