"""Check the actual four rendered catalogs. Local synthetic identities only."""
import argparse, contextlib, json, os, re, runpy, traceback
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
legacy = runpy.run_path(str(HERE.parent / 'access/test-browser.py'))
service, fixture, navigate, audit, submit = [legacy[k] for k in ('service','fixture','navigate','audit','submit')]
NAMES = dict((x[0],x[1]) for x in json.loads((HERE/'languages.json').read_text()))
LANGUAGES = ['en','ja','fa','es']
HOLD = json.loads((HERE/'wording.json').read_text())['home.status']
SCRIPTS = dict(zip(['en','ja','es','fa'],HOLD))

def switch(page,lang,opener='header .choose-language',q=None):
    trigger=page.locator(opener).first
    path=page.url
    calls=page.evaluate('window.calls || 0')
    trigger.click()
    dialog=page.locator('#language-sheet')
    expect(dialog).to_be_visible()
    field=dialog.locator('input')
    expect(field).to_be_focused()
    field.fill(q or NAMES[lang])
    choose=dialog.locator('[data-pick="'+lang+'"]')
    expect(choose).to_be_visible()
    choose.click()
    expect(dialog).to_be_hidden()
    expect(page.locator('html')).to_have_attribute('lang',lang)
    expect(page.locator('html')).to_have_attribute('dir','rtl' if lang=='fa' else 'ltr')
    expect(trigger).to_be_focused()
    assert (page.url==path or '/ledger.html' in path), (page.url,path)
    assert page.evaluate('window.calls || 0') == calls, 'Network call on language change'

def report(page):
    return page.evaluate(audit)

def read(page,issues):
    if issues:raise AssertionError(issues[:2])
    assert not page.evaluate('window.csp || []'),page.evaluate('window.csp')

def suite(browser,origin,out,engine,widths,quick=False):
    events=[]
    for width in widths:
        errors=[]
        page=fixture(browser,origin,width,errors)
        page.set_default_timeout(4800)
        def check(name):
            failed=report(page)
            if failed: errors.append((name,failed[:5]))
        def snap(name):
            if engine=='chromium' and width in (390,1440):
                page.screenshot(path=out/(name+'-'+str(width)+'.png'),caret='initial')
        for path in ('','codes.html','decisions.html#q10','ledger.html'):
            try:
                if path: page.goto(origin+'/'+path)
                page.locator('header .choose-language').first.wait_for()
                for lang in LANGUAGES:
                    switch(page,lang)
                    check((path,lang))
                    page.evaluate('window.scrollTo({top:0,behavior:"instant"})')
                    if path in ('','codes.html'):
                        expect(page.locator('[data-msg="home.status"]')).to_have_text(SCRIPTS[lang])
                        if not path or lang in ('ja','fa'):snap(('guide-' if path else 'home-')+lang)
                    if path=='decisions.html#q10':
                        assert page.url.endswith('#q10')
                        expect(page.locator('header h1')).to_have_text(re.compile('.+'))
                    if path=='ledger.html':expect(page.locator('#ledger')).to_be_visible()
                    if path in ('','codes.html'):
                        opener=page.locator('.trail button').first
                        opener.click()
                        page.locator('.guide-sheet[open]').wait_for()
                        check(('sheet',path,lang))
                        if not path and lang=='fa':snap('sheet-fa')
                        page.keyboard.press('Escape')
                        expect(opener).to_be_focused()
                if not path:
                    page.locator('header .choose-language').click()
                    search=page.locator('#language-search')
                    search.fill('فارسي')
                    expect(page.locator('[data-pick=fa]')).to_be_visible()
                    search.fill('العربية')
                    expect(page.locator('.planned-names bdi')).to_have_count(1)
                    search.fill('espanol')
                    expect(page.locator('[data-pick=es]')).to_be_visible()
                    search.fill('qqq-no-result')
                    expect(page.locator('.language-state')).not_to_be_empty()
                    search.fill('')
                    snap('picker-es')
                    page.keyboard.press('ArrowDown')
                    expect(page.locator('.language-list button').first).to_be_focused()
                    page.keyboard.press('Escape')
                    expect(page.locator('header .choose-language')).to_be_focused()
                read(page,errors)
                events.append([width,path,'PASS'])
            except Exception as e:
                try:snap('issue-'+(path.split('.')[0] or 'home'))
                except Exception:pass
                events.append([width,path,'FAIL',str(e)[:480],str(errors[:4])[:720],str(page.evaluate('window.csp||[]'))[:220]])
                errors.clear()
            print(events[-1],flush=True)
        page.close()
    return events

def main():
    a=argparse.ArgumentParser()
    a.add_argument('preview',type=Path)
    a.add_argument('out',type=Path)
    a.add_argument('engine',choices=['chromium','firefox','webkit'])
    a.add_argument('--widths',nargs='+',type=int,default=[320,390,768,1440])
    args=a.parse_args();args.out.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as p,service(args.preview) as url:
        b=getattr(p,args.engine).launch(executable_path=os.getenv('CAW_'+args.engine.upper()+'_BIN'))
        try:
            events=suite(b,url,args.out,args.engine,args.widths)
            (args.out/'screens.json').write_text(json.dumps({'engine':args.engine,'version':b.version,'events':events},indent=2)+'\n')
        finally:b.close()
        assert all(row[2]=='PASS' for row in events)
if __name__=='__main__':main()
