"""Exercise the real routes, without login or posting. Pass the paired preview path."""
from pathlib import Path
import json,hashlib,sys,os,traceback
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright,expect

def run(browser,engine,width):
    ctx=browser.new_context(viewport={'width':width,'height':844 if width<500 else 960},is_mobile=width<500 and engine!='firefox',has_touch=width<500,service_workers='block',reduced_motion='reduce')
    page=ctx.new_page()
    page.set_default_timeout(8500)
    page.set_default_navigation_timeout(40000)
    log={'engine':engine,'width':width,'scope':'preview' if local else 'signed-out','result':'FAIL','images':{},'shots':[]}
    rows.append(log)
    forbidden=[]
    faults=[]
    def gate(route):
        r=route.request
        u=urlparse(r.url)
        if r.method not in ('GET','HEAD') or u.scheme!='https' or u.hostname not in ('cawmmunity.tech','cawmmunity.codes'):
            forbidden.append((r.method,u.hostname))
            return route.abort()
        if not local:return route.continue_()
        if u.path=='/api/flock':
            return route.fulfill(json={'posts':[],'profiles':[],'me':None,'likes':[]})
        f=base/u.hostname/(u.path.lstrip('/') or 'index.html')
        if f.parent==base/u.hostname and f.is_file():return route.fulfill(path=f)
        return route.fulfill(status=404,body='')
    page.route('**/*',gate)
    page.on('pageerror',lambda x:faults.append(str(x)[:130]))
    def shot(name):
        assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1
        if engine=='chromium' and width in (390,1440):
            dest=out/f'{name}-{width}.jpg'
            page.wait_for_timeout(115)
            page.screenshot(path=dest,quality=91,animations='disabled')
            log['shots'].append(dest.name)
    def check(selector,item):
        im=page.locator(selector).first
        expect(im).to_have_attribute('data-scene-preset','king')
        expect(im).to_have_attribute('src',origin+item['file'])
        im.scroll_into_view_if_needed()
        size=im.evaluate("""async e=>{await e.decode();return [e.naturalWidth,e.naturalHeight,e.parentElement.offsetWidth,e.parentElement.offsetHeight]}""")
        assert size[:2]==[1080,400] and min(size[2:])>10,size
        log['images'][item['topic']]=size
    try:
        origin='https://cawmmunity.tech/'
        page.goto(origin+'?theme=king#journal',wait_until='domcontentloaded')
        expect(page.locator('html')).to_have_attribute('data-theme','king',timeout=16000)
        expect(page.locator('#caw-intro')).to_be_hidden(timeout=18000)
        page.evaluate('document.fonts.ready')
        check('.reader-banner img.reader-cell',parts[0])
        page.evaluate('window.scrollTo(0,0)')
        shot('journal')
        button=page.locator('.reader-banner .illuminate')
        expect(button).to_have_accessible_name(__import__('re').compile('.+'))
        button.click()
        check('dialog.reader-plate[open] img.reader-cell',parts[0])
        shot('opened')
        page.keyboard.press('Escape')
        expect(page.locator('dialog.reader-plate')).to_have_count(0)
        page.evaluate("location.hash='#boards'")
        expect(page.locator('a[data-topic=following]').first).to_be_visible()
        for item in parts[:29]:
            check('a[data-topic="'+item['topic']+'"] img.reader-cell',item)
        if len(parts)>=35:
            check('.reader-banner img.reader-cell',parts[34])
            for i,item in enumerate(parts[29:34]):
                chapter=page.locator('.reader-chapter').nth(i)
                check('.reader-chapter h2 [data-plate="'+item['file'].split('.')[0]+'"] img',item)
                chapter.locator('h2 .reader-zoom').click()
                check('dialog.reader-plate[open] img.reader-cell',item)
                page.locator('dialog.reader-plate[open] button').click()
                expect(page.locator('dialog.reader-plate')).to_have_count(0)
        page.evaluate('window.scrollTo(0,0)')
        shot('boards')
        page.locator('a[data-topic=following]').first.click()
        check('.reader-banner img.reader-cell',parts[1])
        page.evaluate('window.scrollTo(0,0)')
        shot('following')
        page.locator('header .choose-language').click()
        page.locator('#language-sheet [data-pick="fa"]').click()
        expect(page.locator('html')).to_have_attribute('dir','rtl')
        check('.reader-banner img.reader-cell',parts[1])
        shot('persian')
        page.locator('#plain-toggle').click()
        expect(button).to_be_hidden()
        page.locator('#plain-toggle').click()
        expect(button).to_be_visible()
        for domain,items in [('tech',parts[35:41]),('codes',parts[41:47])]:
            if not items:continue
            home='https://cawmmunity.'+domain+'/'
            page.goto(home+'?theme=king',wait_until='domcontentloaded')
            expect(page.locator('html')).to_have_attribute('data-theme','king',timeout=16000)
            expect(page.locator('#caw-intro')).to_be_hidden(timeout=18000)
            expect(page.locator('button.folio-print')).to_have_count(len(items)+len(parts[47:]))
            for index,item in enumerate(items+parts[47:]):
                topic=item['topic']
                poster=page.locator('button.folio-print[data-plate="'+topic+'"]')
                if topic=='changes':
                    page.locator('.edition-row a[href="#changes"]').first.click()
                poster.evaluate("e=>{for(let p=e;p;p=p.parentElement) if(p.matches('details'))p.open=true}")
                expect(poster).to_be_visible()
                expect(poster).to_have_accessible_name(__import__('re').compile('.+'))
                im=poster.locator('img')
                expect(im).to_have_attribute('src',home+item['file'])
                poster.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})")
                size=im.evaluate("""async e=>{await e.decode();return [e.naturalWidth,e.naturalHeight,e.parentElement.offsetWidth,e.parentElement.offsetHeight]}""")
                assert size[:2]==[1080,400] and min(size[2:])>10,size
                assert page.evaluate('document.documentElement.scrollWidth-innerWidth')<=1
                log['images'][topic]=size
                if index==0:shot('folio-'+domain)
                poster.click()
                dialog=page.locator('dialog.folio-view[open]')
                expect(dialog).to_be_visible()
                expect(dialog.locator('img')).to_have_attribute('src',home+item['file'])
                expect(dialog.locator('button')).to_be_focused()
                if index==1:shot('zoom-'+domain)
                if index%2:dialog.locator('button').click()
                else:page.keyboard.press('Escape')
                expect(dialog).to_have_count(0)
                expect(poster).to_be_focused()
                if topic=='changes':page.keyboard.press('Escape')
            if page.locator('dialog[open]').count():page.keyboard.press('Escape')
            page.evaluate("window.scrollTo({top:0,behavior:'instant'})")
            page.locator('#plain-toggle').click()
            expect(page.locator('button.folio-print:visible')).to_have_count(0)
            page.locator('#plain-toggle').click()
            expect(page.locator('button.folio-print').first).to_be_visible()
        assert len(log['images'])==len(parts)
        assert not faults and not forbidden,(faults,forbidden)
        log['result']='PASS'
    except Exception as ex:
        log.update(error=str(ex)[:420],line=traceback.extract_tb(ex.__traceback__)[0].lineno,faults=faults,forbidden=forbidden)
        if engine=='chromium':page.screenshot(path=out/f'issue-{width}.jpg',quality=88)
    finally:
        print(width,engine,log['result'],len(log['images']),log.get('line',''),str(log.get('error',''))[:155],faults[:2],flush=True)
        ctx.close()

if __name__=='__main__':
    base,out=map(Path,sys.argv[1:3])
    parts=json.loads(Path(__file__).with_name('paintings.json').read_text())
    local=os.getenv('CHECK_LOCAL')=='1'
    out.mkdir(parents=True)
    rows=[]
    with sync_playwright() as pw:
        for engine in sys.argv[3:] or ['chromium','webkit','firefox']:
            browser=getattr(pw,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
            for width in map(int,os.getenv('WIDTHS','390 1440').split()):
                run(browser,engine,width)
                (out/'art.json').write_text(json.dumps(rows,indent=2)+'\n')
            browser.close()
    assert all(v['result']=='PASS' for v in rows)
