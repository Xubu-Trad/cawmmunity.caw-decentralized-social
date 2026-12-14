"""Both production origins intercepted in a sealed Playwright context.
Every request is fulfilled from the candidate folders or aborted. No DNS or sign-in.
"""
from pathlib import Path
import argparse
import mimetypes
import os
import re
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

origins=('cawmmunity.tech','cawmmunity.codes')
mimetypes.add_type('application/javascript','.js')
mimetypes.add_type('image/webp','.webp')

def check(browser,preview,width,disable):
    page=browser.new_page(viewport={'width':width,'height':838},reduced_motion='reduce',
                          service_workers='block')
    page.set_default_timeout(12000)
    issues=[]
    visited=[]
    page.on('pageerror',lambda e:issues.append(str(e)))
    def route_request(route):
        url=urlsplit(route.request.url)
        permitted=url.scheme=='https' and url.netloc in origins and route.request.method=='GET'
        if permitted and url.netloc==origins[0] and url.path=='/api/flock':
            # Test navigation with the feed unavailable. Signed-in and
            # signed-out worker tests use actual SQL instead of this stub.
            return route.fulfill(status=503,content_type='application/json',body='{}')
        filename=url.path[1:] or 'index.html'
        if permitted and re.fullmatch(r'[a-z0-9][a-z0-9._-]*',filename):
            target=preview/url.netloc/filename
            if target.is_file():
                mime=mimetypes.guess_type(filename)[0] or 'application/octet-stream'
                if route.request.is_navigation_request():
                    visited.append((url.netloc,filename))
                    assert all(key not in url.query for key in ('lang=','~ja','~en','address=','user='))
                return route.fulfill(path=target,content_type=mime)
        issues.append(route.request.url)
        route.abort()
    page.context.route('**/*',route_request)
    if disable:
        page.add_init_script("""Object.defineProperty(window,'localStorage',{get(){throw Error('storage disabled')}})""")
    page.add_init_script("""Object.defineProperty(window,'ethereum',{get(){throw Error('wallet')}})""")
    def verify(domain,selector,lang):
        expect(page.locator(selector).first).to_be_visible()
        expect(page.locator('html')).to_have_attribute('lang',lang)
        assert urlsplit(page.url).netloc==domain,page.url
        assert '~' not in urlsplit(page.url).fragment
        assert not issues,issues
    def anchors():
        for href in page.locator('a[href]').evaluate_all('aa=>aa.map(a=>a.href)'):
            url=urlsplit(href)
            if url.netloc not in origins:
                assert url.scheme=='https',href
                continue
            target=preview/url.netloc/(url.path[1:] or 'index.html')
            assert target.is_file(),href
            part=url.fragment
            if part and not part.startswith(('journal','boards','~')):
                body=target.read_text(encoding='utf8')
                assert ('id="'+part+'"') in body or (
                  target.name=='decisions.html' and re.fullmatch(r'q(0[1-9]|1[0-4])',part)), href
    try:
        tech,guide=origins
        page.goto('https://'+tech+'/?theme=xubu')
        for lang,other in [('ja','en'),('en','ja')]:
            page.locator('header [data-language='+lang+']').click()
            verify(tech,'.hero',lang)
            anchors()
            page.locator('header a.switch').click()
            verify(guide,'.mast',lang)
            expect(page.locator('html')).to_have_attribute('data-theme','xubu')
            anchors()
            page.locator('a[data-msg="decision.link"]').first.click()
            verify(guide,'header .language a',lang)
            page.locator('header .language a').click()
            verify(guide,'#sources',lang)
            expect(page.locator('html')).to_have_attribute('data-theme','xubu')
            page.locator('header [data-language='+other+']').click()
            page.locator('a[data-msg="nav.report"]').first.click()
            verify(tech,'#journal .commons',other)
            assert urlsplit(page.url).fragment=='journal/general',page.url
            page.locator('header .brand').click()
            verify(tech,'.hero',other)
            page.locator('summary[data-msg="home.more"]').click()
            page.locator('a[data-msg="guide.money"]').first.click()
            verify(guide,'#account-proof',other)
            assert urlsplit(page.url).fragment=='account-proof',page.url
            page.locator('a[data-msg="nav.fees"]').first.click()
            verify(tech,'#explore',other)
        assert (tech,'index.html') in visited and (guide,'index.html') in visited
        assert not issues,issues
    finally:
        page.context.close()

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('preview',type=Path)
    parser.add_argument('engine',choices=['chromium','webkit'])
    args=parser.parse_args()
    with sync_playwright() as tools:
        browser=getattr(tools,args.engine).launch(executable_path=os.getenv('CAW_WEBKIT_BIN') if args.engine=='webkit' else None)
        try:
            for width in (375,1280):
                for blocked in (False,True):
                    check(browser,args.preview.resolve(),width,blocked)
                    print('PASS_WITHIN_SCOPE',args.engine,width,'storage disabled' if blocked else 'storage enabled')
        finally:
            browser.close()
