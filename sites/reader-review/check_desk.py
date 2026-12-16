"""Use only generated comments. Verify that the file works without any requests."""
import argparse
import hashlib
import json
import os
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

here=Path(__file__).resolve().parent
candidate=hashlib.sha256((here.parent/'reading/candidate.json').read_bytes()).hexdigest()
def check(browser,engine,url,width,out):
    requests,errors=[],[]
    page=browser.new_page(viewport={'width':width,'height':860},accept_downloads=True)
    page.on('pageerror',lambda e:errors.append(str(e)))
    def local(route):
        if route.request.url==url or route.request.url.startswith('blob:'):
            route.continue_()
        else:
            requests.append(route.request.url[:40])
            route.abort()
    page.route('**/*',local)
    page.goto(url)
    sel=page.locator('#language')
    scope=page.locator('#scope')
    key=page.locator('#key')
    change=page.locator('#change')
    reason=page.locator('#reason')
    keep=page.locator('#keep')
    q=page.locator('#query')
    expect(key).to_have_text('home.status')
    assert page.evaluate("ids.length===66 && ['globe.off','globe.walletOps','globe.explains'].every(k=>ids.includes(k))")
    for i,lang in enumerate(['ja','es','fa','en']):
        sel.select_option(lang)
        expect(page.locator('html')).to_have_attribute('dir','rtl' if lang=='fa' else 'ltr')
        expect(page.locator('html')).to_have_attribute('lang',lang)
        scope.select_option('all')
        assert page.evaluate("ids.length===960")
        page.locator('#next').click()
        expect(key).to_be_focused()
        page.locator('#prev').click()
        expect(key).to_be_focused()
        q.fill('review.adjust')
        expect(key).to_have_text('review.adjust')
        change.fill('Draft wording')
        reason.fill('Keep the amount separate from control.')
        keep.click()
        expect(page.locator('#issue')).not_to_be_empty()
        expect(page.locator('#list li')).to_have_count(i)
        change.fill('Draft {number}')
        q.fill('No such string in this review')
        expect(page.locator('#empty')).to_be_visible()
        q.fill('review.adjust')
        expect(change).to_have_value('Draft {number}')
        keep.click()
        expect(page.locator('#list li')).to_have_count(i+1)
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        if lang=='fa' and engine=='chromium':
            page.screenshot(path=out/('persian-'+str(width)+'.png'))
        q.fill('')
    page.locator('#list button').first.click()
    expect(sel).to_have_value('ja')
    expect(change).to_have_value('Draft {number}')
    page.locator('#list li').first.locator('button').last.click()
    expect(page.locator('#list li')).to_have_count(3)
    with page.expect_download(timeout=12000) as info:
        page.locator('#save').click()
    result=json.loads(info.value.path().read_text())
    assert set(result)=={'schema','candidate','approval','items'}
    assert result['candidate']==candidate and result['approval'] is False
    assert [n['lang'] for n in result['items']]==['es','fa','en']
    for row in result['items']:
        assert row['id']=='review.adjust' and row['proposed']=='Draft {number}'
        assert len(row['fingerprint'])==64
        assert '{number}' in row['draft'] and '{number}' in row['original']
    assert not requests and not errors,(requests,errors)
    page.reload()
    expect(page.locator('#list li')).to_have_count(0)
    expect(reason).to_have_value('')
    page.close()
    print(engine,browser.version,width,'PASS',flush=True)

if __name__=='__main__':
    ap=argparse.ArgumentParser()
    ap.add_argument('file',type=Path)
    ap.add_argument('new',type=Path)
    arg=ap.parse_args()
    arg.new.mkdir()
    with sync_playwright() as p:
        for engine in ('chromium','firefox','webkit'):
            browser=getattr(p,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
            try:
                for width in (320,1240):check(browser,engine,arg.file.resolve().as_uri(),width,arg.new)
            finally:browser.close()
