"""Offline rechecks against the six separately supplied public inputs."""
from pathlib import Path
from tempfile import TemporaryDirectory
import json
import sys
import unittest

import peer


class TestRecord(unittest.TestCase):
    def test_observation(self):
        note = 'two prerequisite failures and 12 skipped cases'
        self.assertEqual(peer.parse_observation('ahdmesh', note),
                         dict(prerequisiteFailure=2, skipped=12))
        amount = 'wholeTrial.measured` was 12,345 against your 101'
        self.assertEqual(peer.parse_observation('WD-27', amount),
                         dict(wholeTrialGas=12345, comparisonGas=101))
        for login, report in [('ahdmesh', note+' '+note), ('ahdmesh', note.replace('two', '-1')),
                              ('ahdmesh', note.replace('two', 'unknown')), ('WD-27', amount+' '+amount),
                              ('WD-27', amount.replace('12,345', '1,2')), ('WD-27', amount+'.1')]:
            with self.assertRaises(ValueError):
                peer.parse_observation(login, report)

    def test_public(self):
        value = peer.check(folder, dimensions)
        data = (json.dumps(value, indent=2) + '\n').encode()
        self.assertEqual(Path(__file__).with_name('checked-peer.json').read_bytes(), data)
        self.assertFalse(value['archive']['privateHarnessRerun'])
        self.assertFalse(value['trustedReviewerKeysSupplied'])
        self.assertFalse(value['reviewRoundSubmitted'])

    def test_both_comments(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp)/'comment.json'
            for n in peer.COMMENTS:
                raw = json.loads(peer.take(folder/(str(n)+'.json'), 1000000))
                raw['body'] += '.'
                path.write_text(json.dumps(raw), encoding='utf-8')
                with self.assertRaisesRegex(ValueError, 'changed'):
                    peer.comment(path,n)
                raw['user']['login'] = 'different'
                path.write_text(json.dumps(raw), encoding='utf-8')
                with self.assertRaisesRegex(ValueError, 'identity'):
                    peer.comment(path,n)

    def test_zip_and_order(self):
        data = peer.take(folder/'peer.zip',13143)
        result = json.loads(peer.take(dimensions,50000,peer.LINKED))
        with self.assertRaisesRegex(ValueError, 'archive'):
            peer.receipt_record(data[:-1], result)
        for row in result['blocks']:
            if row['block'] == 12332195:
                row['receipts']['orderedSha256'] = '0'*64
        with self.assertRaisesRegex(ValueError, '12332195 order'):
            peer.receipt_record(data, result)

    def test_controls(self):
        from io import BytesIO
        from zipfile import ZipFile
        with ZipFile(BytesIO((folder/'peer.zip').read_bytes())) as z:
            roots, v, tx = (json.loads(z.read(f+'.json')) for f in ('roots', 'vectors', 'tx'))
            text = z.read('independent-results.txt').decode()
        controls = peer.check_controls(roots, v, tx, text)
        self.assertEqual(len(controls['paired']), 14)
        for bad in (text.replace('paired 1 ', 'paired 0 ', 1), text.replace('bytes ', 'order ', 1)):
            with self.assertRaises(ValueError):
                peer.check_controls(roots, v, tx, bad)
        with self.assertRaises(ValueError):
            peer.check_controls(roots, {**v, '1': v['2']}, tx, text)
        with self.assertRaises(ValueError):
            peer.check_controls(roots, v, tx[:-1], text)

    def test_primary(self):
        with TemporaryDirectory() as tmp:
            for filename in ['manifesto', 'cipher', 'origin']:
                out = Path(tmp)/filename
                original = peer.take(folder/filename, 20000)
                out.write_bytes(original[1:] + original[:1])
                with self.assertRaisesRegex(ValueError, 'digest'):
                    peer.primary(Path(tmp))
                out.write_bytes(original)


if __name__ == '__main__':
    folder, dimensions = map(Path,sys.argv[1:])
    unittest.main(argv=[sys.argv[0]])
