"""Offline release checks for navigation, original art, the Old King and free local threads."""
import base64, argparse, hashlib, json, os, runpy, traceback
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import expect, sync_playwright

HERE=Path(__file__).resolve().parent
qa=runpy.run_path(str(HERE.parent/'reader-review/check_access.py'))
screens=qa['screens']
art=screens['legacy']['themes']+['king']
widths=[320,375,390,820,1280,1440]

def inventory(root):
    meta=json.loads((root/'release.json').read_bytes())
    folder=root/'preview'
    table=folder/'SHA256SUMS'
    assert qa['sha'](table)==meta['inventory']
    entries={}
    for line in table.read_text().splitlines():
        digest,key=line.split('  ')
        f=folder/key
        assert f.resolve()==folder.resolve()/key and f.resolve().is_relative_to(folder.resolve())
        assert key not in entries and qa['sha'](f)==digest, key
        entries[key]=digest
    assert set(entries)=={str(f.relative_to(folder)) for f in folder.glob('*/*')}
    assert len(entries)==(155 if meta['mode']=='english' else 204)
    for site in meta['sites']:
        base=root/site['domain']
        assert site['worker']==qa['sha'](base/'dist/server/index.js')
        assert site['builder']==qa['sha'](base/'build-worker.mjs')
        assets=list((base/'public').iterdir())
        assert len(assets)==site['assets']
        for f in assets:assert qa['sha'](f)==entries[site['domain']+'/'+f.name]
    return meta

def dimensions(page):
    return page.evaluate("""async()=>{
      await document.fonts.ready;
      const gate=document.querySelector('#gate');
      const r=gate.getBoundingClientRect();
      const marks=[];
      for(const a of gate.querySelectorAll('a,button')){
        if(!a.getClientRects().length)continue;
        const b=a.getBoundingClientRect();
        if(b.width<43.9 || b.height<43.9 || b.right>innerWidth+1 || b.left < -1 ||
           a.scrollWidth>a.clientWidth+1 || a.scrollHeight>a.clientHeight+1)
          marks.push([a.id||a.dataset.sigil||a.className,Math.round(b.width),Math.round(b.height),a.scrollWidth,a.clientWidth]);
      }
      return {height:Math.ceil(r.height),overflow:document.documentElement.scrollWidth-innerWidth,targets:marks}
    }""")

def no_faults(page,errors):
    screens['read'](page,errors)
    assert not page.evaluate('window.walletCalls||0')
    assert not page.locator('#connect,#switch,#action,#sign').count()

def wake(page):
    expect(page.locator('#gate[data-ready=true]')).to_be_visible()
    expect(page.locator('#caw-intro')).to_be_hidden()
    page.evaluate("()=>document.fonts.ready")

def goto(page,url):
    page.goto(url)
    wake(page)

def keyboard(page):
    more=page.locator('#gate-more')
    if more.is_visible():
        more.focus()
        page.keyboard.press('Enter')
        expect(more).to_have_attribute('aria-expanded','true')
        extra=page.locator('#gate-extra a').first
        page.keyboard.press('Tab')
        expect(extra).to_be_focused()
        g=dimensions(page)
        assert not g['targets'] and g['overflow']<=1,g
        page.keyboard.press('Escape')
        expect(more).to_be_focused()
        expect(extra).to_be_hidden()
    change=page.locator('.edition-row a[href="#changes"]')
    before=page.url
    change.focus()
    page.keyboard.press('Enter')
    expect(page.locator('.field-close')).to_be_focused()
    expect(page.locator('dialog[open] #changes .stamp')).to_contain_text('2026-12-')
    page.keyboard.press('Escape')
    expect(change).to_be_focused()
    assert page.url==before

def preview(page,origin,reading,width,errors,events):
    for name,path in [('tech',''),('codes','codes.html')]:
        goto(page,origin+'/'+path)
        assert page.locator('#gate a.brand').inner_text().lower().replace('\n','')=='cawmmunity.'+name
        expect(page.locator('#gate [data-sigil="globe"]')).to_be_visible()
        expect(page.locator('#theme-toggle')).to_be_visible()
        expect(page.locator('.edition-row [data-sigil=lock]')).to_be_visible()
        for lang in screens['LANGUAGES'] if reading else ['en']:
            if reading:screens['switch'](page,lang)
            g=dimensions(page)
            events.append([name,width,lang,g])
            assert g['overflow']<=1 and not g['targets'],(width,lang,g)
            assert g['height']<=149,(width,lang,g)
            for place in (['project','journal','boards','release'] if path else ['journal','boards','fees','status']):
                expect(page.locator('#gate [data-sigil='+place+']')).to_be_visible()
            keyboard(page)
            page.evaluate("document.documentElement.style.fontSize='200%'")
            zoom=dimensions(page)
            events[-1].append(zoom)
            assert zoom['overflow']<=1 and not zoom['targets'],(width,lang,zoom)
            page.evaluate("document.documentElement.style.fontSize=''")
            no_faults(page,errors)
        if not reading:
            link=page.locator('a.language-link')
            link.click()
            expect(page.locator('dialog[open] #language-notes')).to_be_visible()
            page.keyboard.press('Escape')
            expect(link).to_be_focused()

def enter(page,place):
    label=page.locator('#gate [data-sigil="'+place+'"]')
    if not label.is_visible():page.locator('#gate-more').click()
    label.click()

def check_landing(page,place):
    fragment='explore' if place=='fees' else place
    target=page.locator('#explore fieldset.fees' if place=='fees' else '#'+fragment)
    expect(page.locator('#gate a[data-place='+fragment+']')).to_have_attribute('aria-current','location')
    expect(target).to_be_visible()
    expect(target).to_be_in_viewport()
    assert urlsplit(page.url).fragment==fragment
    if place=='fees':
        expect(target.locator('input').first).to_be_visible()
        assert target.locator('details.fee-table:not([open])').count()==0

def routes(page,origin,width,errors,events):
    path='#journal/profile'
    goto(page,origin+'/'+path)
    page.locator('#pen-name').fill('quill'+str(width))
    page.locator('#bio').fill('Example · نمونه · 例')
    submit=screens['submit']
    submit(page,page.locator('[data-act=profile]'),'profile')
    expect(page.locator('.person h2')).to_contain_text('quill'+str(width))
    goto(page,origin+'/#journal/general')
    msg='Local thread '+str(width)
    page.locator('#ink').fill(msg)
    submit(page,page.locator('[data-act=publish]'),'publish')
    # Widths share the local Journal. Wait for this post's response to render.
    article=page.locator('article.note').filter(has=page.get_by_text(msg,exact=True))
    expect(article).to_have_count(1)
    item=article.locator('.note-actions a[href^="#journal/post/"]')
    expect(item).to_be_visible()
    thread=item.get_attribute('href')
    item.click()
    # The feed already has #ink. Wait for the clicked URL and the thread's own composer.
    expect(page).to_have_url(origin+'/'+thread)
    expect(page.locator('.writing-desk label small')).to_contain_text('@quill'+str(width))
    expect(page.locator('#ink')).to_be_visible()
    for place in ('fees','status'):
        for route in ('','#boards','#boards/messages',thread):
            goto(page,origin+'/'+route)
            if route.startswith('#boards'):expect(page.locator('.reader-banner')).to_be_visible()
            if route==thread:expect(page.locator('.writing-desk label small')).to_contain_text('@quill'+str(width))
            enter(page,place)
            check_landing(page,place)
            enter(page,place)
            check_landing(page,place)
            page.go_back()
            expect(page).to_have_url(origin+'/'+route)
            if route==thread:expect(page.locator('.writing-desk label small')).to_contain_text('@quill'+str(width))
            no_faults(page,errors)
            events.append(['return',place,width,route])
        goto(page,origin+'/#'+('explore' if place=='fees' else place))
        check_landing(page,place)
        events.append(['bookmark',place,width])
    enter(page,'privacy')
    expect(page.locator('#privacy')).to_be_visible()
    goto(page,origin+'/codes.html')
    for sigil,target in [('release','release'),('glossary','words'),('proof','account-proof')]:
        enter(page,sigil)
        expect(page.locator('#'+target)).to_be_visible()
        expect(page.locator('#gate [data-place='+target+']')).to_have_attribute('aria-current','location')
    no_faults(page,errors)

def jewel(page):
    return page.locator('#gate .brand').evaluate("""a=>{
      const css=getComputedStyle(a,'::before');
      return [css.maskImage||css.webkitMaskImage,css.backgroundImage,css.getPropertyValue('--enamel').trim(),
        getComputedStyle(document.documentElement).getPropertyValue('--neon').trim()]
    }""")

def gallery(page,origin,reading,width,errors,events):
    for path in ('','codes.html'):
        for theme in art:
            goto(page,origin+'/'+path+'?theme='+theme+('&sigil=5' if theme=='hunter' else ''))
            expect(page.locator('html')).to_have_attribute('data-theme',theme)
            page.locator('[data-scene-art]').evaluate('img=>img.decode()')
            image=page.locator('[data-scene-art]')
            mask,paint,color,accent=jewel(page)
            shape=mask.split('data:image/svg+xml;base64,',1)[1].rstrip('")\\\'')
            assert hashlib.sha256(base64.b64decode(shape,validate=True)).hexdigest()==\
                '28d42c79683aa9115c0365ef79baf04c4f04d07f32ea55a07497067d51fa2431'
            assert 'gradient(' in paint and color and color==accent,(theme,mask,color,accent)
            assert image.get_attribute('alt')
            if theme=='king':
                assert image.evaluate('x=>x.naturalWidth')==2060
                assert (('codes' if path else 'tech')+'-king.webp') in image.get_attribute('src')
            events.append(['art',path,width,theme,color])
            if not path:
                enter(page,'boards')
                expect(page.locator('.reader-banner img')).to_have_attribute('data-scene-preset',theme)
                page.locator('.reader-banner img').evaluate('img=>img.decode()')
            no_faults(page,errors)
        goto(page,origin+'/'+path)
        if reading:screens['switch'](page,'ja')
        toggle=page.locator('#theme-toggle')
        toggle.click()
        page.locator('button[data-preset=king]').click()
        expect(page.locator('html')).to_have_attribute('data-theme','king')
        expect(toggle).to_be_focused()
        original=jewel(page)
        toggle.click()
        page.locator('details.customize summary').click()
        page.locator('#design-name').fill('Tide '+str(width)+path.split('.')[0])
        color='#009bdb'
        page.locator('#design-tint').fill(color)
        page.locator('#design-save').click()
        expect(page.locator('.theme-picker')).to_be_hidden()
        assert jewel(page)[2]==color and jewel(page)[1]!=original[1]
        page.reload()
        wake(page)
        assert jewel(page)[2]==color
        toggle.click()
        page.locator('button[data-preset=vale]').click()
        reset=jewel(page)
        assert reset[2]!=color and reset[2]==reset[3]
        no_faults(page,errors)
        events.append(['custom',path,width,color])

def run(args):
    release=inventory(args.root)
    reading=release['mode']!='english'
    out={'edition':release['edition'],'inventory':release['inventory'],'mode':release['mode'],'engine':args.engine,
         'events':[],'failures':[],'physicalApple':False,'syntheticJournalOnly':True}
    with sync_playwright() as pw, screens['service'](args.root/'preview') as origin:
        b=getattr(pw,args.engine).launch(executable_path=os.getenv('CAW_'+args.engine.upper()+'_BIN'))
        out['version']=b.version
        for width in args.widths:
            for test in args.checks:
                if width not in (390,1440) and test in ('routes','gallery'):continue
                issues=[]
                page=screens['fixture'](b,origin,width,issues,('amber' if width==390 else 'indigo') if test=='routes' else None)
                page.set_default_timeout(8500)
                try:
                    if test=='preview':preview(page,origin,reading,width,issues,out['events'])
                    if test=='routes':routes(page,origin,width,issues,out['events'])
                    if test=='gallery':gallery(page,origin,reading,width,issues,out['events'])
                    print('PASS',width,test,flush=True)
                except Exception:
                    info=[width,test,traceback.format_exc()[-2300:],issues[:2]]
                    print('FAIL',info,flush=True)
                    out['failures'].append(info)
                finally:
                    page.close()
                    args.output.write_text(json.dumps(out,ensure_ascii=False,indent=2)+'\n')
        b.close()
    if out['failures']:raise SystemExit(1)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('root',type=Path)
    p.add_argument('output',type=Path)
    p.add_argument('engine',choices=['chromium','firefox','webkit'])
    p.add_argument('--widths',nargs='+',type=int,default=widths)
    p.add_argument('--checks',nargs='+',choices=['preview','routes','gallery'],default=['preview','routes','gallery'])
    run(p.parse_args())
