"""New release checks. Keep the R6 inventory and the R6 reader test unmodified."""
import argparse, hashlib, json, os, time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from qa import qa, screens, inventory, dimensions, check_landing, wake

def touch(browser,origin,reading,report):
    page=browser.new_page(viewport={'width':390,'height':844},has_touch=True,reduced_motion='reduce')
    errors=[]
    page.on('pageerror',lambda err: errors.append(str(err)[:250]))
    def local(route):
        if not route.request.url.startswith(origin+'/'):
            errors.append('nonlocal call')
            route.abort()
            return
        if route.request.url.endswith(('tools.js','reading.js','-king.webp')):time.sleep(.33)
        route.continue_()
    page.route('**/*',local)
    page.add_init_script("""window.walletCalls=0;
      Object.defineProperty(window,'ethereum',{get(){window.walletCalls++;throw Error('wallet unavailable')}});
      addEventListener('securitypolicyviolation',e=>(window.csp??=[]).push(e.violatedDirective));""")
    data=[]
    for path in ['','codes.html']:
        page.goto(origin+'/'+path+'?theme=king&wallet=1&activate=1&relay=true')
        wake(page)
        page.locator('#gate-more').tap()
        expect(page.locator('#gate-extra a').first).to_be_visible()
        page.locator('#gate-more').tap()
        expect(page.locator('#gate-extra a').first).to_be_hidden()
        for w,h in [(390,844),(844,390),(390,844)]:
            page.set_viewport_size(dict(width=w,height=h))
            g=dimensions(page)
            assert g['overflow']<=1 and not g['targets'],g
            data.append([path,w,h,g])
        if reading:
            page.locator('#gate .choose-language').tap()
            page.locator('[data-pick=fa]').tap()
            expect(page.locator('html')).to_have_attribute('dir','rtl')
            page.locator('#gate .choose-language').tap()
            page.locator('[data-pick=ja]').tap()
            expect(page.locator('html')).to_have_attribute('lang','ja')
        page.locator('#theme-toggle').tap()
        page.locator('button[data-preset=vale]').tap()
        expect(page.locator('html')).to_have_attribute('data-theme','vale')
        page.emulate_media(forced_colors='active')
        assert page.evaluate("matchMedia('(forced-colors: active)').matches")
        expect(page.locator('#gate a.brand')).to_be_visible()
        page.locator('#gate-more').tap()
        expect(page.locator('#gate-extra a').first).to_be_visible()
        page.locator('#gate-more').tap()
        page.emulate_media(forced_colors='none')
        if not path:
            for place in ('journal','boards','fees','status'):
                page.locator('#gate [data-sigil='+place+']').tap()
                if place in ('fees','status'):check_landing(page,place)
                else:expect(page.locator('#'+place)).to_be_visible()
        assert not page.evaluate('walletCalls')
        screens['read'](page,errors)
    page.close()
    report.append(data)

def extra(page,origin,reading,width,source,rows):
    def audit(name):
        value=page.evaluate(qa['scan'])
        assert value['version']=='4.11.0'
        rows.append(dict(state=name,width=width,**value))
        if value['violations']:
            print(width,name,value['lang'],[v['rule'] for v in value['violations']],flush=True)
    for path in ('','codes.html'):
        page.goto(origin+'/'+path+'?theme=king')
        wake(page)
        page.evaluate('() => { '+source+'\n }')
        for lang in (screens['LANGUAGES'] if reading else ['en']):
            if reading:screens['switch'](page,lang)
            audit((path or 'tech')+' Old King')
            if page.locator('#gate-more').is_visible():
                page.locator('#gate-more').click()
                audit(path+' expanded')
                page.keyboard.press('Escape')
            page.locator('.edition-row a[href="#changes"]').click()
            audit(path+' changes')
            page.keyboard.press('Escape')
            if lang=='en':
                page.locator('#theme-toggle').click()
                audit(path+' preset selection')
                page.locator('.customize summary').click()
                audit(path+' custom design')
                page.keyboard.press('Escape')
        if not reading and not path:
            for dest in ['explore','status','privacy','journal','boards','boards/messages']:
                page.goto(origin+'/#'+dest)
                wake(page)
                if not page.evaluate("window.axe!=null"):page.evaluate('() => { '+source+'\n }')
                if dest=='explore':check_landing(page,'fees')
                if dest=='boards/messages':
                    expect(page.locator('.reader-banner')).to_be_visible()
                    expect(page.locator('#boards .reader-aside[role="note"]').first).to_be_visible()
                    expect(page.locator('#boards aside:visible')).to_have_count(0)
                audit(dest)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('root',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--touch',action='store_true')
    p.add_argument('--engine',choices=['chromium','webkit','firefox'],default='chromium')
    args=p.parse_args()
    assert not args.out.exists()
    meta=inventory(args.root)
    lib=Path(os.environ['CAW_AXE'])
    assert qa['sha'](lib)==qa['axe_sha']
    source=lib.read_text()
    reading=meta['mode']!='english'
    rows,distinct,errors,rotations=[],[],[],[]
    with sync_playwright() as pw,screens['service'](args.root/'preview') as origin:
        b=getattr(pw,args.engine).launch(executable_path=os.getenv('CAW_'+args.engine.upper()+'_BIN'))
        try:
            if args.touch:touch(b,origin,reading,rotations)
            else:
                for width in [390,1440]:
                    if reading:
                        page=screens['fixture'](b,origin,width,errors)
                        qa['run'](page,origin,width,source,rows,screens['LANGUAGES'])
                        screens['legacy']['finish'](page,errors)
                    page=screens['fixture'](b,origin,width,errors)
                    extra(page,origin,reading,width,source,distinct)
                    screens['legacy']['finish'](page,errors)
        finally:
            data={'inventory':meta['inventory'],'engine':args.engine,'version':b.version,'physicalApple':False,
                  'reading':rows,'additional':distinct,'touch':rotations,'errors':errors}
            args.out.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')
            b.close()
    print('reader',len(rows),'extra',len(distinct),'touch',len(rotations),'violations',sum(len(x['violations']) for x in rows+distinct))
    assert not errors
    if args.touch:assert len(rotations)==1
    else:
        assert len(rows)==(104 if reading else 0)
        assert len(distinct)==(48 if reading else 30),len(distinct)
        assert not any(x['violations'] for x in rows+distinct)
