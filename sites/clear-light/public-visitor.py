"""Signed-out HTTPS reads with Playwright WebKit & Firefox. Never follows auth links."""
from pathlib import Path
from playwright.sync_api import sync_playwright
from urllib.parse import urlsplit
import sys,os,json,datetime,re
home=Path(sys.argv[1])
out=Path(sys.argv[2])
out.mkdir(parents=True,exist_ok=False)
target=json.loads((home/'release.json').read_text())
assert target['revision']!='preview' and target['edition'] in ('Reading 16 · In Clear Light','Reading 16.1 · In Clear Light','Reading 16.2 · In Clear Light','Reading 16.3 · In Clear Light')
assert re.fullmatch('[0-9a-f]{40}',target['revision'])
day='2026-12-20' if target['edition'].startswith(('Reading 16.2 ','Reading 16.3 ')) else '2026-12-18'
assert target['stamp']==target['edition']+' · '+target['revision'][:10]+' · '+day
report=dict(stamp=target['stamp'],utc=datetime.datetime.now(datetime.timezone.utc).isoformat(),
            source='Fresh contexts, HTTPS only, no login. Emulated sizes, no physical device or Safari claim.',views=[],complete=False)
modes={'phone':('webkit',390,844),'tablet':('webkit',820,1180),'landscape':('webkit',1180,820),'desktop':('firefox',1440,900)}
def flush():
    (out/'views.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
def test(browser,engine,w,h,mode,suffix):
    origin='https://cawmmunity.'+suffix+'/'
    mobile=engine=='webkit'
    row=dict(site=origin,engine=engine,version=browser.version,viewport=[w,h],checks=[],errors=0,violations=0,activeRequests=0,passed=False)
    report['views'].append(row)
    ctx=browser.new_context(viewport=dict(width=w,height=h),locale='en-US',has_touch=mobile,is_mobile=mobile,
        reduced_motion='reduce',accept_downloads=False,service_workers='block')
    assert ctx.cookies()==[]
    def guard(route):
        r=route.request; path=urlsplit(r.url).path
        if r.method!='GET' or path.startswith(('/signin','/signout','/auth')):
            row['violations']+=1
            return route.abort()
        if not r.url.startswith(origin):return route.abort()
        if path=='/api/flock':
            if r.headers.get('x-caw-view')!='public' or 'x-caw-context' in r.headers:
                row['violations']+=1
                return route.abort()
        route.continue_()
    ctx.route('**/*',guard)
    p=ctx.new_page()
    p.set_default_timeout(60000)
    p.set_default_navigation_timeout(85000)
    p.on('pageerror',lambda error:row.update(errors=row['errors']+1))
    personal='.profile-editor,#ink,[data-act=export],[data-act=remove],a[href^="/signout-with-chatgpt"],a[data-msg="profile.edit"],[data-local-continue]'
    def ok(k,t):
        assert t,k
        row['checks'].append(k);flush()
    def snap(k):
        assert p.locator(personal+',.commons .note').count()==0
        p.screenshot(path=str(out/(suffix+'-'+mode+'-'+k+'.jpg')),quality=88,animations='disabled')
    def position(k,scroll):
        p.evaluate('x=>scrollTo({top:x,behavior:"instant"})',scroll)
        p.wait_for_timeout(430)
        pos=p.evaluate("""()=>{const f=document.querySelector('#folio-frame'),v=visualViewport,b=f.getBoundingClientRect(),d=document.documentElement;return {
          margins:[b.left-v.offsetLeft,b.top-v.offsetTop,v.offsetLeft+v.width-b.right,v.offsetTop+v.height-b.bottom].map(Math.round),
          width:d.clientWidth,overflow:d.scrollWidth-d.clientWidth,offset:Math.round(scrollY),
          fixed:getComputedStyle(f).position==='fixed'&&getComputedStyle(f).pointerEvents==='none'&&f.parentNode===document.body&&document.querySelectorAll('#folio-frame').length===1}}""")
        row.setdefault('frames',[]).append(pos)
        m=pos['margins']
        ok(k,pos['fixed'] and pos['width']==w and pos['overflow']<=1 and 1<=min(m)<=max(m)<=9 and max(m)-min(m)<=1)
    def visit(r):
        a=p.goto(origin+r,wait_until='domcontentloaded')
        row['status']=a.status
        assert a.status==200 and p.url.startswith(origin)
        ok(target['edition'],p.locator('meta[name="caw-version"]').get_attribute('content')==target['stamp'])
        p.locator('#gate[data-ready=true]').wait_for()
        p.locator('#caw-intro').wait_for(state='hidden')
        p.evaluate('document.fonts.ready')
    try:
        visit('')
        p.locator('[data-scene-art]').first.evaluate('async e=>{await e.decode()}')
        position('home frame',0)
        snap('home')
        position('scroll frame',420)
        p.evaluate('scrollTo({top:0,behavior:"instant"})')
        p.locator('#seal summary').click()
        p.locator('#seal[open]').wait_for()
        ok('Explore open',True)
        p.keyboard.press('Escape')
        if p.locator('#seal[open]').count():p.locator('#seal summary').click()
        p.locator('#theme-toggle').click()
        ok('12 presets',p.locator('.visions [data-preset]').count()==12)
        p.locator('.visions [data-preset="king"]').first.click()
        p.wait_for_function("document.documentElement.dataset.theme==='king'")
        p.locator('[data-scene-art]').first.evaluate('async e=>{await e.decode()}')
        ok('Old King',True)
        p.locator('#gate .choose-language').first.click()
        p.locator('[data-pick="ja"]').first.click()
        p.wait_for_function("document.documentElement.lang==='ja'")
        position('Japanese frame',0)
        snap('ja')
        if suffix=='tech':
            for route in ['#journal/profile','#journal','#boards/feed']:
                with p.expect_response(lambda res:res.url.split('?')[0]==origin+'api/flock' and res.request.method=='GET') as obs:
                    p.evaluate("x=>{location.hash=x}",route)
                response=obs.value
                body=response.json()
                flags=response.headers
                ok('signed out '+route,response.status==200 and body.get('signedIn') is False and body.get('me') is None and
                   'private' in flags.get('cache-control','') and 'no-store' in flags['cache-control'] and 'x-caw-context' not in flags and
                   bool(flags.get('x-caw-request')) and flags['x-caw-request']==response.request.headers.get('x-caw-request'))
                del body
                row['activeRequests']+=1
                p.locator('.commons .guest').first.wait_for(state='attached')
                ok('guest controls '+route,p.locator(personal).count()==0 and p.locator('.commons [href^="/signin-with-chatgpt"]').count()>0)
                position('full display '+route,0)
                if route=='#journal/profile' and not p.locator('.commons .note').count():snap('guest')
                position('after scroll '+route,400)
        ok('GET only and no script errors',row['violations']==0 and row['errors']==0)
        row['passed']=True
    except Exception as e:
        import traceback
        row['failure']=type(e).__name__
        row['line']=[s.lineno for s in traceback.extract_tb(e.__traceback__) if Path(s.filename).name==Path(__file__).name][-1]
    finally:
        flush();ctx.close()
        print(suffix,mode,row['passed'],row['checks'][-1:],row.get('failure',''),row.get('line',''),flush=True)

with sync_playwright() as pw:
    for mode in sys.argv[3:] or modes:
        engine,w,h=modes[mode]
        browser=getattr(pw,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
        try:
            for suffix in ['tech','codes']:test(browser,engine,w,h,mode,suffix)
        finally:browser.close()
report['complete']=bool(report['views']) and all(x['passed'] for x in report['views'])
flush()
assert report['complete']
