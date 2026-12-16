"""Signed-out placement and keyboard checks. The only network requests are reads."""
import json, os, sys, time, traceback
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

if not __debug__:
    raise SystemExit("Checks require assertions")
base, out = map(Path, sys.argv[1:3])
engines = sys.argv[3:] or ['chromium','webkit','firefox']
out.mkdir(mode=0o700)
local = os.getenv('CHECK_LOCAL') == '1'
extra = os.getenv('CHECK_PRESETS') == '1'
edition = json.loads((base.parent/'release.json').read_bytes())['stamp']
report = {'at':int(time.time()), 'live':not local, 'viewportEmulation':True,
          'physicalSafari':'NOT_RUN', 'edition':edition, 'checks':[]}


def run(br, row, host, width):
    phone = width < 500
    height = 844 if phone else 900
    ctx = br.new_context(viewport=dict(width=width,height=height), locale='en-US',
                         is_mobile=phone and br.browser_type.name != 'firefox', has_touch=phone,
                         service_workers='block', reduced_motion='reduce')
    assert not ctx.cookies()
    p = ctx.new_page()
    p.set_default_timeout(8000)
    p.set_default_navigation_timeout(40000)
    unwanted, errors = [], []
    p.on('pageerror', lambda e: errors.append(str(e)[:120]))
    def route(r):
        req = r.request
        dest = urlparse(req.url)
        if req.method not in ('GET','HEAD') or dest.scheme != 'https' or dest.hostname not in ['cawmmunity.codes','cawmmunity.tech']:
            unwanted.append([req.method,dest.hostname])
            return r.abort()
        if not local:
            return r.continue_()
        if dest.path == '/api/flock':
            return r.fulfill(json={'posts':[],'profiles':[],'me':None,'likes':[]})
        f = base/dest.hostname/(dest.path[1:] or 'index.html')
        if f.is_file() and f.parent == base/dest.hostname:
            return r.fulfill(path=f)
        return r.fulfill(status=404,body='')
    p.route('**/*',route)
    row.update(errors=errors,blocked=unwanted)
    key = p.keyboard.press
    seal = p.locator('#seal')
    tap = p.locator('#seal summary')
    nav = p.locator('#seal nav')
    root = p.locator('html')
    point = p.locator('#place-seal')
    def frames():
        p.evaluate('document.fonts.ready')
        p.evaluate('() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    def wake():
        expect(p.locator('#gate')).to_have_attribute('data-ready','true')
        expect(p.locator('#caw-intro')).to_be_hidden(timeout=18000)
        assert p.locator('meta[name=caw-version]').get_attribute('content') == edition
        frames()
    def screenshot(label):
        if br.browser_type.name == 'chromium' and width in (390,1440):
            p.screenshot(quality=86,animations='disabled',path=out/f'{host}-{width}-{label}.jpg')
    def assert_default():
        expect(seal).to_have_attribute('data-place-mode','art')
        frames()
        v = p.evaluate("""()=>{
          const a=document.querySelector('#seal summary').getBoundingClientRect();
          const b=document.querySelector('.hero .scene,.mast .scene').getBoundingClientRect();
          const c=document.querySelector('figcaption')?.getBoundingClientRect();
          return {right:Math.round(b.right-a.right),bottom:Math.round(b.bottom-a.bottom),
            y:a.top,x:a.left,width:a.width,height:a.height,overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
            layoutWidth:document.documentElement.clientWidth,visualWidth:innerWidth,
            caption:!c||!c.width||c.right<=a.left||c.bottom<=a.top||c.top>=a.bottom};
        }""")
        assert 15 <= v['right'] <= 82 and 27 <= v['bottom'] <= 60 and v['caption'], v
        assert v['overflow']<=1 and min(v['height'],v['width'])>=44, v
        assert v['x']>width/2-12, v
        return v
    def confirm_menu():
        expect(nav).to_be_visible()
        frames()
        inside=nav.evaluate("""e=>{let r=e.getBoundingClientRect();
            return [r.left,r.right-innerWidth,r.top,r.bottom-innerHeight,e.scrollWidth-e.clientWidth]}""")
        assert inside[0]>=1 and inside[1]<=-1 and inside[2]>=1 and inside[3]<=-1 and inside[4]<2, inside
    def move_action():
        tap.click()
        confirm_menu()
        p.locator('#seal .pin-move').click()
        expect(point).to_be_visible()
        expect(p.locator('#place-hint')).to_be_focused()
    def position():
        frames()
        expect(seal).to_have_attribute('data-place-mode','fixed')
        rect=tap.bounding_box()
        if rect['y']+rect['height']>p.viewport_size['height']+1:
            p.wait_for_function("document.querySelector('#seal summary').getBoundingClientRect().bottom <= "+str(p.viewport_size['height']+1), timeout=3000)
            rect=tap.bounding_box()
        assert 0<=rect['x'] and 0<=rect['y']
        assert rect['x']+rect['width']<=p.viewport_size['width']+1
        assert rect['y']+rect['height']<=p.viewport_size['height']+1
        return rect
    def reset():
        tap.click()
        confirm_menu()
        p.locator('#seal .pin-reset').click()
        expect(nav).to_be_hidden()
        expect(tap).to_be_focused()
        assert_default()
    try:
        res=p.goto('https://'+host+'/',wait_until='domcontentloaded')
        row.update(url=p.url,status=res.status)
        assert res.status==200
        wake()
        row['default']=d=assert_default()
        assert d['layoutWidth']<=width+1, d
        screenshot('default')
        tap.click()
        confirm_menu()
        key('Escape')
        expect(tap).to_be_focused()
        start=(d['x']+d['width']/2,d['y']+25)
        x,y=width*.3,height*.32
        if phone and br.browser_type.name=='chromium':
            dev=ctx.new_cdp_session(p)
            for action,pts in [('touchStart',[dict(x=start[0],y=start[1])]),
                               ('touchMove',[dict(x=x,y=y)]),('touchEnd',[])]:
                dev.send('Input.dispatchTouchEvent',{'type':action,'touchPoints':pts})
            row['drag']='touch'
            dev.detach()
        elif phone and br.browser_type.name=='firefox':
            move_action()
            y=height*.48
            p.touchscreen.tap(int(x),int(y+15))
            row['drag']='tap placement'
        else:
            p.mouse.move(*start)
            p.mouse.down()
            p.mouse.move(x,y,steps=6)
            p.mouse.up()
            row['drag']='mouse'
        a=position()
        assert abs(a['x']+a['width']/2-x)<3 and abs(a['y']+25-y)<3, a
        expect(nav).to_be_hidden()
        screenshot('moved')
        p.evaluate('scrollBy(0,440)')
        b=position()
        assert abs(a['y']-b['y'])<2
        tap.click()
        confirm_menu()
        key('Escape')
        p.evaluate("scrollTo({top:0,behavior:'instant'})")
        p.wait_for_function("scrollY==0")
        p.reload(wait_until='domcontentloaded')
        wake()
        h=position()
        assert abs(a['x']-h['x'])<2 and abs(a['y']-h['y'])<2, h
        row['saved']=True
        move_action()
        key('ArrowRight')
        key('ArrowDown')
        key('Escape')
        expect(point).to_be_hidden()
        expect(tap).to_be_focused()
        assert abs(position()['x']-h['x'])<2
        move_action()
        key('ArrowRight')
        key('ArrowDown')
        key('Enter')
        assert abs(position()['x']-h['x']-16)<2
        move_action()
        (p.touchscreen.tap if phone else p.mouse.click)(int(width*.72),int(height*.66))
        expect(point).to_be_hidden()
        a=position()
        assert abs(a['x']+a['width']/2-width*.72)<3,a
        p.set_viewport_size({'width':740,'height':360})
        position()
        tap.click()
        confirm_menu()
        key('Escape')
        p.set_viewport_size({'width':width,'height':height})
        position()
        p.locator('#plain-toggle').click()
        expect(root).to_have_attribute('data-reading','dark')
        expect(p.locator('#seal[data-place-mode]')).to_have_count(0)
        p.locator('#plain-toggle').click()
        position()
        reset()
        p.reload(wait_until='domcontentloaded')
        wake()
        assert_default()
        row.update(keyboard=True,cancel=True,placement=True,resize=True,reset=True)
        if extra:
            row['presets']=[]
            p.locator('#theme-toggle').click()
            for _ in range(5):
                p.locator('button[data-unlock="hunter"]').click()
            expect(root).to_have_attribute('data-theme','hunter')
            p.locator('#theme-toggle').click()
            presets=p.locator('button[data-preset]').evaluate_all('xs=>Array.from(new Set(xs.map(x=>x.dataset.preset)))')
            key('Escape')
            assert len(presets)==11,presets
            for slug in presets:
                p.locator('#theme-toggle').click()
                p.locator('button[data-preset="'+slug+'"]').first.click()
                expect(root).to_have_attribute('data-theme',slug)
                row['presets'].append([slug,assert_default()])
                if slug=='king': screenshot('king')
        for lang in ['ja','fa','ar']:
            p.locator('header .choose-language').click()
            p.locator('#language-sheet [data-pick="'+lang+'"]').click()
            expect(root).to_have_attribute('lang',lang)
            assert_default()
            tap.click()
            confirm_menu()
            assert p.locator('#seal .pin-move').inner_text()!='Move'
            if lang=='ja': screenshot('ja')
            key('Escape')
        assert not errors and not unwanted, (errors,unwanted)
        row.update(directions=True,passed=True)
    except Exception as e:
        row.update(passed=False,problem=str(e)[:320])
        print(br.browser_type.name,width,traceback.extract_tb(e.__traceback__)[0:2],str(e)[:200],flush=True)
        if p.locator('#seal summary').count():
            print(tap.evaluate('''el=>[innerWidth,innerHeight,visualViewport.width,visualViewport.height,visualViewport.offsetTop,visualViewport.offsetLeft,document.documentElement.clientHeight,document.documentElement.clientWidth,el.closest('details').style.cssText,
              el.getBoundingClientRect().toJSON(),el.closest('details').dataset.placeMode,scrollY]'''),flush=True)
        try: screenshot('issue')
        except Exception: pass
    finally:
        ctx.close()


with sync_playwright() as pw:
    for engine in engines:
        browser=getattr(pw,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
        for suffix in os.getenv('CHECK_SITES','codes tech').split():
            for width in map(int,os.getenv('WIDTHS','390 1440').split()):
                row={'engine':engine,'site':suffix,'width':width}
                report['checks'].append(row)
                run(browser,row,'cawmmunity.'+suffix,width)
                print(engine,suffix,width,row.get('passed'),flush=True)
                (out/'placement.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
        browser.close()
if not report['checks'] or any(not r.get('passed') for r in report['checks']):
    sys.exit(1)
