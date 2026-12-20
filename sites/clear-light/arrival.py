"""Loopback-only regression for Chrome scrolling to the material below a delayed feed."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit
import os, json, subprocess, re, sys, time

here=Path(__file__).resolve().parent
release=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2]).resolve()
engines=sys.argv[3:] or ['chromium','webkit','firefox']
if out.exists() or not engines or not __debug__: raise ValueError('Use a fresh report and active checks')
meta=json.loads((release/'release.json').read_text())
assert meta['edition'] in ('Reading 16 · In Clear Light','Reading 16.1 · In Clear Light','Reading 16.2 · In Clear Light','Reading 16.3 · In Clear Light')
report=dict(source=meta['revision'],edition=meta['edition'],scope='Local fictional guests and delayed public feed. Mobile dimensions only.',cases=[],complete=False)
out.parent.mkdir(exist_ok=True,parents=True)
def flush(): out.write_text(json.dumps(report,indent=2)+'\n')
def check(engine,br,origin,width,height,language,theme,fragment):
    ctx=br.new_context(viewport=dict(width=width,height=height),has_touch=width<1200,
         is_mobile=engine!='firefox' and width<1200,locale='en-US',reduced_motion='reduce',
         service_workers='block',accept_downloads=False)
    seen=[]
    errors=[]
    def handle(route):
        r=route.request
        if not r.url.startswith(origin+'/') or r.method!='GET':
            errors.append('unexpected request')
            return route.abort()
        if urlsplit(r.url).path=='/api/flock':
            if r.headers.get('x-caw-view')!='public' or 'x-caw-context' in r.headers:
                errors.append('unexpected personal request')
                return route.abort()
            seen.append(True)
            time.sleep(.45)
        return route.continue_()
    ctx.route('**/*',handle)
    page=ctx.new_page()
    page.on('pageerror',lambda err:errors.append(type(err).__name__))
    row=dict(engine=engine,version=br.version,width=width,height=height,lang=language,theme=theme,fragment=fragment,passed=False)
    report['cases'].append(row)
    try:
        marker='' if language=='en' else '~'+language+'/'
        assert page.goto(origin+'/?theme='+theme+'#'+marker+fragment,wait_until='domcontentloaded').status==200
        page.locator('#gate[data-ready=true]').wait_for()
        page.locator('#caw-intro').wait_for(state='hidden')
        page.locator('.commons .guest').first.wait_for(state='attached')
        page.locator('.commons .note').first.wait_for(state='attached')
        page.evaluate('document.fonts.ready')
        page.wait_for_timeout(400)
        assert page.locator('meta[name=caw-version]').get_attribute('content')==meta['stamp']
        assert page.locator('html').get_attribute('lang')==language
        assert page.locator('html').get_attribute('data-theme')==theme
        assert not page.locator('.profile-editor,#ink,[data-act=export],a[href^="/signout-with-chatgpt"]').count()
        dims=page.evaluate("""()=>{
          const panel=document.querySelector('#main.reading>.reader:not([hidden])')
          const top=panel.querySelector('h1').getBoundingClientRect()
          const bar=document.querySelector('#gate').getBoundingClientRect()
          const frame=document.querySelector('#folio-frame').getBoundingClientRect()
          return {scroll:Math.round(scrollY),header:Math.round(bar.top),title:Math.round(top.top),
              wholeTitle:top.top>=bar.bottom-1&&top.bottom<=innerHeight&&top.width>0&&top.height>0,
              overflow:document.documentElement.scrollWidth-innerWidth,
              frame:[frame.left,frame.top,innerWidth-frame.right,innerHeight-frame.bottom].map(Math.round)}
        }""")
        row.update(dims)
        row['requests']=len(seen)
        assert seen and not errors
        assert abs(row['scroll'])<=2 and row['header']>=-1 and row['wholeTitle'] and row['overflow']<=1
        assert all(3<=x<=10 for x in row['frame'])
        where=page.evaluate('()=>{scrollTo({top:323,behavior:"instant"});return scrollY}')
        page.wait_for_timeout(150)
        assert where>100 and abs(page.evaluate('scrollY')-where)<=2
        row['manualScrollPreserved']=True
        row['passed']=True
    except Exception as err:
        import traceback
        row['error']=type(err).__name__
        row['line']=[s.lineno for s in traceback.extract_tb(err.__traceback__) if Path(s.filename).name==Path(__file__).name][-1]
    finally:
        ctx.close()
        flush()
        print(engine,width,language,theme,fragment,row['passed'],row.get('scroll'),row.get('line'),flush=True)

sizes=[(390,844),(820,1180),(1180,820),(1440,900)]
themes='dream vale king ryoshi hunter xubu punk cipher eileen gilgamesh enkidu shiba'.split()
with subprocess.Popen(['node',str(here/'preview.mjs'),str(release),'0','tech'],stdout=subprocess.PIPE,text=True) as proc:
    try:
        origin=proc.stdout.readline().strip()
        assert re.fullmatch(r'http://127[.]0[.]0[.]1:[0-9]+',origin)
        with sync_playwright() as pw:
            for engine in engines:
                assert engine in ('chromium','webkit','firefox')
                browser=getattr(pw,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
                try:
                    for i,theme in enumerate(themes):
                        w,h=sizes[i%4]
                        lang=['ja','en','es','fa'][(i+i//4)%4]
                        check(engine,browser,origin,w,h,lang,theme,'journal' if i<8 else 'boards/feed')
                finally:
                    browser.close()
    finally:
        proc.terminate()
        proc.wait(timeout=15)
report['complete']=len(report['cases'])==12*len(engines)
flush()
assert report['complete'] and all(r['passed'] for r in report['cases'])
