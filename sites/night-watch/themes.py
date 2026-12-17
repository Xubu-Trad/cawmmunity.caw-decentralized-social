"""Exercise real controls in the paired release Workers. Uses no remote accounts."""
import os,re,json,sys
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlparse
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
host=os.environ['TEST_URL']
assert re.fullmatch(r'http://127\.0\.0\.1:[0-9]+',host)
themes=['vale','king','dream','hunter','xubu','eileen','ryoshi','punk','cipher','gilgamesh','enkidu','shiba']
report={'origin':'Disposable local release worker, no public account or provider access.','runs':[]}
def go(s):
    page.goto(host+'/'+s,wait_until='domcontentloaded')
    page.locator('#theme-toggle').wait_for()
    page.evaluate('document.fonts.ready')
def click(s):page.locator(s).first.click()
def val(s):return page.locator('#design-'+s).input_value()
def setv(s,v):page.locator('#design-'+s).fill(v)
def pick(s,v):page.locator('#design-'+s).select_option(v)
def test(txt,ok,detail=''):
    if not ok:raise AssertionError((engine,w,txt,detail))
    res['checks'].append(txt)
def theme():return page.locator('html').get_attribute('data-theme')
def loaded(s):page.wait_for_function('s=>{const e=document.querySelector(s);return !!(e&&e.complete&&e.naturalWidth)}',arg=s)
def visit(hash):
    page.evaluate('x=>location.hash=x',hash)
    if hash: page.locator('.reader-banner').first.wait_for()
    else:page.locator('#main.reading').wait_for(state='detached')
    page.wait_for_timeout(190)
    page.evaluate('window.scrollTo(0,0)')
def open_theme():
    click('#theme-toggle');page.locator('.theme-picker[open]').wait_for()
def editor():
    open_theme()
    if not page.locator('.customize[open]').count(): click('.customize>summary')
    page.locator('#design-art').wait_for()
def shot(name):
    page.wait_for_timeout(150)
    page.screenshot(path=str(out/(engine+'-'+name+'.jpg')),quality=88)
def width(tag):
    q=page.evaluate("""()=>{const d=document.documentElement,m=document.querySelector('dialog[open]');return [d.clientWidth,d.scrollWidth,m?.scrollWidth-m?.clientWidth||0]}""")
    test(tag+' fits',abs(q[0]-w)<2 and q[1]<=q[0]+1 and q[2]<=1,q)
def choose(lang):
    click('.choose-language')
    menu=page.locator('[data-pick="'+lang+'"]').first
    if lang!='en':
        test(lang+' provisional label',menu.locator('[data-msg="globe.draft"]').is_visible())
    menu.click()
    page.wait_for_function('l=>document.documentElement.lang===l',arg=lang)
    page.wait_for_timeout(180)
def geometry():
    return page.evaluate("""()=>{const rect=s=>document.querySelector(s).getBoundingClientRect(),
    d=document.documentElement, a=rect(d.dataset.reading?'.hero,.mast':'.hero .scene,.mast .scene'),s=rect('#seal summary'),f=rect('#folio-frame');
    return {right:a.right-s.right,bottom:a.bottom-s.bottom,size:s.height,mode:d.dataset.reading||'art',w:d.clientWidth,over:d.scrollWidth-d.clientWidth,
    frame:Math.max(...['left','right','bottom','top'].map(k=>Math.abs(f[k]-a[k])))}}""")
def check_bounds(key):
    page.wait_for_timeout(140)
    g=geometry()
    test(key+' seal and painting',g['over']<=1 and abs(g['w']-w)<2 and 9<=g['right']<=74 and 11<=g['bottom']<=57 and g['size']>=43 and (g['mode']!='art' or g['frame']<=9),g)
def run():
    go('')
    guide=page.locator('body').get_attribute('data-entrance')=='codes'
    res['site']='codes' if guide else 'tech'
    test('Default Vale',theme()=='vale')
    # A browser with a previous design and only two previously seen themes.
    page.evaluate("""()=>{
      const c={name:"Lake archive",tint:"#EBD2B1",paper:"ink",motion:"rain",art:"xubu",focus:29};
      localStorage.setItem('caw.studio.v1',JSON.stringify({designs:[c],current:c.name}));
      localStorage.setItem('caw.illustrations.v1',JSON.stringify({active:c.art,found:['dream','vale']}));
    }""")
    go('')
    test('Saved artwork preserved',theme()=='xubu' and page.locator('.scene figcaption').first.text_content()=='Lake archive')
    open_theme()
    test('Twelve selectable presets',page.locator('.visions [data-preset]').count()==12 and not page.locator('[data-unlock]').count())
    click('[data-preset="hunter"]')
    test('Hunter II on first click',theme()=='hunter' and 'sigil' not in page.url and not page.locator('.theme-picker[open]').count())
    page.reload();loaded('[data-scene-art]')
    test('Single press saved',theme()=='hunter')
    for key in themes:
        open_theme()
        click('[data-preset="'+key+'"]')
        loaded('[data-scene-art]')
        src=page.locator('[data-scene-art]').first.get_attribute('src')
        test(key+' art',theme()==key and (key+'.webp' in src if key!='ryoshi' else ('ryoshi-desk' if guide else 'ryoshi-lake') in src),src[-48:])
        check_bounds(key)
    open_theme();click('[data-preset="ryoshi"]')
    loaded('[data-scene-art]')
    page.evaluate('scrollTo(0,0)')
    shot('ryoshi')
    if not guide:
        for hash,asset in [('#journal','desk'),('#boards/feed','shrine')]:
            visit(hash)
            loaded('.reader-banner img')
            src=page.locator('.reader-banner img').first.get_attribute('src')
            test(hash+' original art','ryoshi-'+asset in src,src)
            width(hash)
            shot('journal' if asset=='desk' else 'board')
        visit('')
    editor()
    test('Every base and blank',set(page.locator('#design-art option').evaluate_all('o=>o.map(e=>e.value)'))==set(themes+['blank']))
    width('Theme settings')
    pick('art','blank')
    test('Blank base',page.locator('#design-preview').is_hidden())
    setv('name','Evening bells')
    setv('hex','eeee')
    test('Invalid HEX rejected',page.locator('#design-hex').get_attribute('aria-invalid')=='true' and page.locator('#design-save').is_disabled())
    setv('hex','FaECed')
    test('HEX, spectrum and RGB stay in sync',val('panel')=='#faeced' and [val(i) for i in 'rgb']==['250','236','237'])
    test('Contrast hint',page.locator('#design-warn').is_visible())
    setv('g','286')
    test('Invalid RGB rejected',page.locator('#design-save').is_disabled())
    setv('g','224')
    test('RGB updates HEX',val('hex')=='#FAE0ED')
    setv('opacity','0')
    test('Transparency',page.locator('#design-value').inner_text()=='0%')
    setv('opacity','78')
    page.locator('#design-swatch').evaluate("e=>e.scrollIntoView({block:'center'})")
    shot('studio')
    page.keyboard.press('Escape');editor()
    test('Draft after reopening picker',val('art')=='blank' and val('name')=='Evening bells' and val('hex')=='#FAE0ED')
    click('#reset-opacity')
    test('One setting reset',val('opacity')=='94' and val('hex')=='#FAE0ED')
    click('#design-save')
    test('Blank design saved',theme()=='blank')
    page.reload()
    page.locator('html[data-custom-panel]').wait_for(state='attached')
    test('Blank design after reload',theme()=='blank' and page.locator('html').get_attribute('data-lantern')=='custom')
    open_theme()
    test('Saved design and legacy design',page.locator('.design-item').count()==2)
    click('.design-item:first-child button:nth-child(3)')
    test('Duplicate retains panel',val('hex')=='#FAE0ED' and val('name')!='Evening bells')
    pick('art','ryoshi')
    click('#design-restore')
    test('Restore preset',val('panel')=='#0a1814' and val('opacity')=='94' and val('art')=='ryoshi')
    setv('hex','#f7e3cc')
    setv('name','Rain')
    click('#design-save')
    loaded('[data-scene-art]')
    open_theme()
    test('Distinct copies',page.locator('.design-item').count()==3)
    click('.design-item:first-child button:nth-child(2)')
    setv('name','Spring rain');click('#design-save')
    test('Edited name',page.locator('.scene figcaption').first.text_content()=='Spring rain')
    if not guide:
        visit('#journal')
        page.locator('.note').first.wait_for()
        test('Custom appearance propagated',page.locator('.note').first.evaluate("e=>getComputedStyle(e).backgroundColor.includes('247, 227, 204')"))
        page.locator('.note').first.evaluate("e=>e.scrollIntoView({block:'center'})")
        shot('custom-post')
        visit('')
    open_theme()
    page.once('dialog',lambda d:d.accept())
    click('.design-item:first-child button:last-child')
    test('Delete own design only',page.locator('.design-item').count()==2 and page.locator('.design-item:first-child button').first.text_content()=='Evening bells')
    page.locator('#lf-color').select_option('green')
    click('[data-preset="ryoshi"]')
    test('Lantern preference restored',page.locator('html').get_attribute('data-lantern')=='green' and theme()=='ryoshi')
    click('#plain-toggle')
    page.wait_for_function('document.documentElement.dataset.reading==="dark"')
    page.evaluate('scrollTo(0,0)')
    check_bounds('Dark')
    shot('dark')
    click('#paper-mode')
    page.wait_for_function('document.documentElement.dataset.reading==="light"')
    check_bounds('Light')
    shot('light')
    page.reload()
    page.locator('#theme-toggle').wait_for()
    test('Plain light persists',page.locator('html').get_attribute('data-reading')=='light')
    if not guide:
        visit('#journal');page.locator('.note').first.wait_for();width('Light feed')
        shot('light-feed')
        visit('')
    for language in ['ja','fa','ar','en']:
        choose(language)
        test(language+' direction',page.evaluate("getComputedStyle(document.documentElement).direction")==('rtl' if language in ('ar','fa') else 'ltr'))
        check_bounds(language+' paper')
        if language=='ja':shot('japanese-light')
        click('#plain-toggle')
        check_bounds(language+' art')
        editor()
        width(language+' theme maker')
        test(language+' custom color labels',len(page.locator('label span[data-msg="watch.panel"]').first.inner_text())>0)
        page.keyboard.press('Escape')
        if language!='en':click('#plain-toggle')
    test('No unhandled errors',not errors,errors)
    res['ok']=True
with sync_playwright() as p:
 for engine in (sys.argv[2:] or ['chromium','webkit','firefox']):
    b=getattr(p,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
    w,h={'chromium':(1440,900),'webkit':(390,844),'firefox':(820,1180)}[engine]
    c=b.new_context(viewport={'width':w,'height':h},locale='en-US',reduced_motion='reduce',has_touch=w<1000,**({'is_mobile':True} if engine=='webkit' else {}))
    errors=[]
    page=c.new_page();page.set_default_timeout(30000);page.set_default_navigation_timeout(60000)
    page.on('pageerror',lambda e:errors.append(str(e)[:150]))
    res={'browser':engine,'version':b.version,'width':w,'height':h,'checks':[],'ok':False}
    report['runs'].append(res)
    try:
        run()
    except Exception:
        print(engine,res['checks'][-2:],errors,flush=True);shot('at-failure');raise
    finally:
        print(engine,len(res['checks']),'PASS' if res['ok'] else 'STOP',flush=True)
        (out/'themes.json').write_text(json.dumps(report,indent=2)+'\n')
        b.close()
