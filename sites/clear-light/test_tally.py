"""Exercise failure modes with synthetic labels only. No browser or network needed."""
from itertools import product
import unittest
from tally import tally


class Coverage(unittest.TestCase):
    def setUp(self):
        workers = {'tech':'a'*64, 'codes':'b'*64}
        self.pair = dict(revision='0'*40, sites=[
            dict(domain='cawmmunity.'+site,worker=sha) for site,sha in workers.items()])
        cases = product(workers, (390,795,796,800,801,1024,1440,1920),
            'vale king dream hunter xubu eileen ryoshi punk cipher gilgamesh enkidu shiba'.split(),
            ('en','ja','fa','es'))
        self.rows = [dict(site=site,width=w,theme=theme,lang=lang,measuredRuns=4,
            pixels=24,min=7.0,skipped={},review=[]) for site,w,theme,lang in cases]
        self.data = dict(complete=True,workers=workers,errors=[],large=[],
            engines={'chromium':'simulated'},results=self.rows)

    def test_order_and_batch_size(self):
        expected = tally([self.data],self.pair)
        other = [dict(self.data,results=self.rows[i::2]) for i in (1,0)]
        self.assertEqual(expected,tally(other,self.pair))
        self.assertEqual(expected['views'],768)

    def test_omitted_width(self):
        with self.assertRaises(ValueError):
            tally([dict(self.data,results=[r for r in self.rows if r['width']!=801])],self.pair)

    def test_duplicate_cannot_fill_a_gap(self):
        self.rows[-1] = self.rows[0]
        with self.assertRaises(ValueError):
            tally([self.data],self.pair)

    def test_unfinished_failed_or_other_build(self):
        for fault in (dict(complete=False), dict(errors=['interrupted']), dict(large=['other']),
                      dict(workers={**self.data['workers'],'tech':'c'*64})):
            with self.subTest(fault=fault),self.assertRaises(ValueError):
                tally([dict(self.data,**fault)],self.pair)

    def test_zero_coverage(self):
        self.rows[21]['pixels'] = 0
        with self.assertRaises(ValueError):
            tally([self.data],self.pair)

    def test_version_mismatch(self):
        first = dict(self.data,results=self.rows[:16])
        second = dict(self.data,results=self.rows[16:],engines={'chromium':'other'})
        with self.assertRaises(ValueError):
            tally([first,second],self.pair)

    def test_flags_and_skips_survive(self):
        self.rows[-1].update(min=2.8,review=[{'below':1},{'below':2}],skipped={'paint':['span']})
        result = tally([self.data],self.pair)
        self.assertEqual((result['flaggedViews'],result['flaggedRuns'],result['viewsWithExclusions']),(1,2,1))


if __name__=='__main__':
    unittest.main()
