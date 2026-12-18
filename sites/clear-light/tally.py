"""Recalculate coverage from a complete set of first-screen reports, in any file order."""
import json, sys, itertools, math
from pathlib import Path
from collections import Counter
def require(ok):
    if not ok:
        raise ValueError('Missing, duplicated or inconsistent input')
def tally(inputs,pair):
    domains=['tech','codes']
    widths=[390,795,796,800,801,1024,1440,1920]
    themes='vale king dream hunter xubu eileen ryoshi punk cipher gilgamesh enkidu shiba'.split()
    languages=['en','ja','fa','es']
    expected=set(itertools.product(domains,widths,themes,languages))
    workers={row['domain'].split('.')[-1]:row['worker'] for row in pair['sites']}
    require(len(workers)==2 and set(workers)==set(domains))
    cases={}
    engines=None
    for data in inputs:
        require(data['complete'] is True and data['workers']==workers and not data['errors'])
        require(not data['large'] and data['results'] and list(data['engines'])==['chromium'])
        if engines is None: engines=data['engines']
        require(data['engines']==engines)
        for row in data['results']:
            key=tuple(row[k] for k in ('site','width','theme','lang'))
            require(key in expected and key not in cases)
            require(row['measuredRuns']>0 and row['pixels']>0 and math.isfinite(row['min']) and 1<=row['min']<=21.0001)
            require(isinstance(row['skipped'],dict) and isinstance(row['review'],list))
            cases[key]=row
    require(set(cases)==expected)
    grouped=[]
    for site,width in itertools.product(domains,widths):
        block=[cases[site,width,k,l] for k,l in itertools.product(themes,languages)]
        exempt=Counter(reason for row in block for reason in row['skipped'])
        grouped.append(dict(site=site,width=width,views=len(block),viewsFlagged=sum(bool(c['review']) for c in block),
            runs=sum(c['measuredRuns'] for c in block),flaggedRuns=sum(len(c['review']) for c in block),
            glyphSamples=sum(c['pixels'] for c in block),lowestSampledRatio=round(min(c['min'] for c in block),4),
            viewsWithExclusions=dict(sorted(exempt.items()))))
    return dict(revision=pair['revision'],workers=workers,engines=engines,
        scope='Local published bytes, initial viewport, selected opaque text only. See HOSTED.md for coverage and limitations.',
        widths=widths,themes=themes,languages=languages,views=len(cases),
        runs=sum(g['runs'] for g in grouped),flaggedRuns=sum(g['flaggedRuns'] for g in grouped),
        flaggedViews=sum(g['viewsFlagged'] for g in grouped),
        viewsWithExclusions=sum(bool(r['skipped']) for r in cases.values()),rows=grouped)
if __name__=='__main__':
    read=lambda path:json.loads(Path(path).read_text(encoding='utf8'))
    summary=tally((read(path) for path in sys.argv[2:]),read(Path(sys.argv[1])/'release.json'))
    print(json.dumps(summary,ensure_ascii=True,indent=2))
    if summary['flaggedRuns']:
        raise SystemExit('Inspect flagged runs')
