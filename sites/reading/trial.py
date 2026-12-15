"""Exercise the original pilot's full synthetic Anvil fixture with the reading UI.
This is a separate local test. No code from this harness goes into either site.
"""
from pathlib import Path
import argparse
from tempfile import TemporaryDirectory
import sys, os, hashlib
from ledger import BROWSER, build
from playwright.sync_api import sync_playwright, expect

sys.path.insert(0, str(BROWSER/'pilot'))
import check as pilot

def switch(p, key):
    def record():
        return p.evaluate("""() => [window.recordHash(),
          ...['digest','rawReview','hash'].map(id=>document.getElementById(id).textContent),
          ...['route','op','recipient','amount','body'].map(id=>document.getElementById(id).value)]""")
    before=record()
    # Visit both additional languages on each side of the signing boundary.
    for lang in (('es','fa',key) if key=='ja' else (key,)):
        p.locator('.choose-language:visible').first.click()
        p.locator('button[data-pick="'+lang+'"]').click()
        expect(p.locator('html')).to_have_attribute('lang',lang)
        expect(p.locator('html')).to_have_attribute('dir','rtl' if lang=='fa' else 'ltr')
        assert before==record(), (key,lang,'transaction, raw review or digest changed')
        assert not p.locator('#summary [data-msg="review.failed"]').count()
        if p.locator('#variation').is_visible():
            expect(p.locator('#beforeMove')).to_be_visible()
            assert p.locator('#beforeMove strong').count()==5
            expect(p.locator('#variation')).to_have_attribute('data-msg','review.amounts')
            assert p.locator('#summary [data-msg="review.adjust"] bdi[dir="ltr"]').count()==1, p.locator('#summary').evaluate("e=>Array.from(e.children,n=>n.dataset.msg)")
        pilot.fit(p)

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('engine',choices=['chromium','webkit','firefox'])
    parser.add_argument('artifacts',type=Path)
    parser.add_argument('--widths',type=int,nargs='+',default=[390,1440])
    parser.add_argument('--shots',type=Path)
    args=parser.parse_args()
    assert hashlib.sha256(args.artifacts.read_bytes()).hexdigest()=='7b4032920e82582ff5d5e5cf5957e4f9ead8396e96101a94d823b900efd59bb7'
    if args.shots:
        args.shots.mkdir(exist_ok=False,parents=True)
    pilot.lang=switch
    with TemporaryDirectory(prefix='reading-',dir=BROWSER) as t,sync_playwright() as pw:
        target=Path(t)
        build(target)
        pilot.edit(target,'dispatch.mjs',[("const clear=()=>", """window.recordHash=()=>keccak256(new TextEncoder().encode(
          JSON.stringify(pending,(_,x)=>typeof x==='bigint'?String(x):x)));
        const clear=()=>""")])
        browser=getattr(pw,args.engine).launch(executable_path=os.getenv('CAW_'+args.engine.upper()+'_BIN'))
        print(args.engine,browser.version,flush=True)
        try:
            for width in args.widths:
                pilot.trial(browser,width,target,args.artifacts.resolve(),args.shots)
        finally:
            browser.close()
if __name__=='__main__':
    main()
