"""Repeat the existing local theme exercise, recording the topic on a timeout."""
import argparse
import json
import os
import sys
from pathlib import Path
from time import monotonic
from hashlib import sha256
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'reading'))
import flow
from check_access import inventory
from check_first import load_manifest


def observe(browser, base, width, result):
    tracked = []
    requests = []
    original_fixture,original_navigate = flow.fixture,flow.navigate
    def fixture(browser,origin,size,issues):
        page = original_fixture(browser,origin,size,issues)
        def report(response):
            if urlsplit(response.url).path == '/api/flock':
                requests.append(response.status)
        page.on('response',report)
        return page
    def timed(page,origin,path):
        start = monotonic()
        cursor = len(requests)
        item = {'target': path}
        tracked.append(item)
        try:
            original_navigate(page,origin,path)
            item['ms'] = round((monotonic()-start)*1000)
            item['loaded'] = True
            if path.startswith('#boards/'):
                assert page.locator('.commons:visible .flock-message').count() == 1, path
                assert page.locator('.commons:visible [role=alert]').count() == 0, path
                assert requests[cursor:] == [200], (path, requests[cursor:])
        except Exception as exc:
            item['firstFailure'] = type(exc).__name__
            item['ms'] = round((monotonic()-start)*1000)
            try:
                item['state'] = page.evaluate("""() => ({
                  ready:document.readyState, at:location.hash, busy:!!document.querySelector('.commons [data-msg="feed.loading"]'),
                  status:!!document.querySelector('.commons .flock-message'),
                  alert:!!document.querySelector('.commons [role=alert]'),
                  commons:!!document.querySelector('.commons'),
                  policy:(window.csp||[]).length
                })""")
            except Exception:
                item['state']='UNAVAILABLE'
            raise
        finally:
            item['responseCodes'] = requests[cursor:]
    flow.fixture,flow.navigate=fixture,timed
    entry={'width':width,'navigation':tracked,'result':'INCOMPLETE'}
    result['runs'].append(entry)
    try:
        flow.themes(browser,base,width,lambda *_: None)
        assert len(tracked)>=30 and len(set(x['target'] for x in tracked))>=30
        entry['result']='PASS_WITHIN_SCOPE'
    finally:
        flow.fixture,flow.navigate=original_fixture,original_navigate


def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('preview',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('engine',choices=['chromium','firefox','webkit'])
    p.add_argument('--widths',nargs='+',type=int,default=[390,1440])
    args=p.parse_args()
    if not __debug__ or args.out.exists():raise ValueError('Use assertions and a new output file')
    pin=sha256((args.preview/'SHA256SUMS').read_bytes()).hexdigest()
    if pin!=inventory:
        first=load_manifest(args.preview.parent/'separate.json')
        assert first['inventory']==pin and first['sourceInventory']==inventory
    for line in (args.preview/'SHA256SUMS').read_text().splitlines():
        digest, name=line.split('  ')
        assert sha256((args.preview/name).read_bytes()).hexdigest()==digest
    report={'inventory':pin,'engine':args.engine,'runs':[],'local':True}
    try:
        with sync_playwright() as pw:
            browser=getattr(pw,args.engine).launch(executable_path=os.getenv('CAW_'+args.engine.upper()+'_BIN'))
            report['version']=browser.version
            try:
                for width in args.widths:
                    with flow.service(args.preview) as base:
                        observe(browser,base,width,report)
            finally:
                browser.close()
    finally:
        with args.out.open('x',encoding='utf-8') as dest:
            json.dump(report,dest,indent=2)
            dest.write('\n')
    for row in report['runs']:
        samples=row['navigation']
        print(args.engine,row['width'],len(samples),max(r['ms'] for r in samples),row['result'])

if __name__=='__main__':main()
