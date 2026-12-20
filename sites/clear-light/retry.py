"""Local sign-in recovery. Only disposable pages and the invented host."""
import hashlib,json,os,re,subprocess,sys
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
if not __debug__: raise ValueError('Tests need assertions')
root=Path(__file__).resolve().parent
tree,report=map(Path,sys.argv[1:3])
if report.exists(): raise ValueError('Use a fresh report')
meta=json.loads((tree/'release.json').read_text())
assert meta['edition'] in ('Reading 16.2 · In Clear Light','Reading 16.3 · In Clear Light')
journal=tree/'cawmmunity.tech'
assert hashlib.sha256((journal/'dist/server/index.js').read_bytes()).hexdigest()==next(s['worker'] for s in meta['sites'] if s['domain']=='cawmmunity.tech')
report.parent.mkdir(parents=True,exist_ok=True)
results={'stamp':meta['stamp'],'scope':'Local fictional provider. No real accounts or physical device. Scripted clock changes.',
    'complete':False,'checks':[]}
def save():
    report.write_text(json.dumps(results,indent=2,ensure_ascii=False)+'\n',encoding='utf8')

def exercise(b,engine,origin,lang,scenario,action):
    width=(320 if lang=='es' else 390) if engine=='webkit' else 820 if engine=='firefox' else 1440
    mode='light' if lang=='es' else 'dark' if lang=='ar' else 'art'
    ctx=b.new_context(viewport={'width':width,'height':568 if width==320 else 844 if width==390 else 940},locale='en-US',
        reduced_motion='reduce',has_touch=width<1000,service_workers='block',**({'is_mobile':True} if width<=390 else {}))
    ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
    # Only a page's own clocks and a local test counter change. Never change
    # persistent machine time or introduce a second sign-in for production.
    ctx.add_init_script("""(()=>{
      const epoch=1797300000000,returned=location.search.includes('journal-entry=');
      const turn=Number(sessionStorage.getItem('qa-return-count')||0)+Number(returned);
      if(returned)sessionStorage.setItem('qa-return-count',String(turn));
      let delta=returned?(turn===1?FIRST:8200):0;
      Date.now=()=>epoch+delta;
      Object.defineProperty(performance,'timeOrigin',{get:()=>epoch+delta-100});
      Object.defineProperty(performance,'now',{value:()=>100});
      window.shiftBoth=ms=>{delta=ms};
    })()""".replace('FIRST',str({'back':-2301,'late':300000,'click':312}[scenario])))
    try:
        page=ctx.new_page()
        page.set_default_timeout(22000)
        errors=[];reads=[]
        page.on('pageerror',lambda e:errors.append(type(e).__name__))
        def watch(r):
            if urlsplit(r.url).path=='/api/flock':
                reads.append('write' if r.method!='GET' else 'entry' if r.headers.get('x-caw-view')=='enter' else
                             'guest' if r.headers.get('x-caw-view')=='public' else 'private')
        page.on('request',watch)
        page.goto(origin+'/#journal/profile')
        page.locator('.commons .guest').first.wait_for()
        if lang!='en':
            page.locator('#gate .choose-language').first.click()
            page.locator('[data-pick="'+lang+'"]').first.click()
            page.wait_for_function('s=>document.documentElement.lang===s',arg=lang)
        if mode!='art':
            page.locator('#plain-toggle').click()
            if mode=='light': page.locator('#paper-mode').click()
            page.wait_for_function("v=>document.documentElement.dataset.reading===v",arg=mode)
        page.locator('.commons a[href^="/signin-with-chatgpt"]').first.click()
        page.get_by_text('nightferry',exact=True).click()
        yes=page.locator('[data-local-continue]')
        if scenario=='click':
            yes.wait_for()
            page.evaluate('shiftBoth(-2301)')
            yes.click()
        modal=page.locator('dialog[data-sign-in-retry][open]')
        modal.wait_for()
        assert page.locator('html').get_attribute('lang')==lang
        assert (page.locator('html').get_attribute('data-reading') or 'art')==mode
        assert 'journal-entry' not in page.url and not page.evaluate("sessionStorage.getItem('caw.journal.return.2')")
        assert not page.locator('.profile-editor,#pen-name,#ink,[data-local-choice],[data-act=export],a[href^="/signout-with-chatgpt"]').count()
        assert all(x=='guest' for x in reads)
        text=modal.locator('p').inner_text()
        assert text and ((lang=='en')==text.startswith('Sign-in timed out'))
        rtl=lang in ('fa','ar','ur','he')
        assert modal.evaluate("""(d,rtl)=>{
          const r=d.getBoundingClientRect(), rect=q=>d.querySelector(q).getBoundingClientRect();
          const p=rect('p'),a=rect('a'),b=rect('button');
          return b.top-p.bottom>=12 && a.top-b.bottom>=10 && a.height>=44 && b.height>=44 &&
            r.top>=0&&r.bottom<=innerHeight+1&& (getComputedStyle(d).direction==='rtl')===rtl&&r.left>=0&&r.right<=innerWidth+1&&
            d.scrollWidth<=d.clientWidth+1&&d.querySelector('button')===document.activeElement
        }""",rtl)
        if lang in ('en','ja','fa','ar','es') and action!='signout':
            page.screenshot(path=report.with_name(report.stem+'-'+engine+'-'+lang+'.jpg'),quality=88)
        retry=modal.locator('a')
        retry.evaluate('e=>e.click()')
        assert modal.is_visible() and not page.evaluate("sessionStorage.getItem('caw.journal.return.2')")
        if action=='again':
            retry.click()
            page.get_by_text('nightferry',exact=True).click()
            yes.wait_for()
            assert 'journal-entry' not in page.url and all(x=='guest' for x in reads)
            assert not page.locator('#pen-name,[data-act=export],a[href^="/signout-with-chatgpt"]').count()
            yes.click()
            page.locator('#pen-name').wait_for()
            assert page.locator('#pen-name').input_value()=='nightferry'
            assert reads.count('entry')==1
        else:
            if action=='enter': page.keyboard.press('Enter')
            elif action=='cancel': modal.locator('button').click()
            elif action=='escape': page.keyboard.press('Escape')
            elif action=='signout':
                peer=ctx.new_page()
                peer.goto(origin+'/#journal/profile')
                peer.evaluate("localStorage.setItem('caw.journal.forget.1',crypto.randomUUID())")
                peer.close()
            else: raise ValueError(action)
            modal.wait_for(state='detached')
            page.reload()
            page.locator('.commons .guest').first.wait_for()
            assert not page.locator('#pen-name,[data-local-choice],[data-sign-in-retry]').count()
            assert all(x=='guest' for x in reads)
        assert 'write' not in reads and not errors
        results['checks'].append(dict(engine=engine,version=b.version,width=width,lang=lang,mode=mode,
            scenario=scenario,action=action,entries=reads.count('entry'),guest=action!='again'))
        print(engine,lang,scenario,action,'PASS',flush=True)
        save()
    finally:
        ctx.close()

languages='en ja es fa ar zh-Hans zh-Hant ko ru tr pt fr de it hi ur bn id vi th fil uk nl pl el he ro ms sw'.split()
engines=sys.argv[3:] or ['chromium','webkit','firefox']
assert all(engine in ('chromium','webkit','firefox') for engine in engines)
with sync_playwright() as pw:
    for engine in engines:
        with subprocess.Popen(['node',str(root/'preview.mjs'),str(tree),'0','tech'],stdout=subprocess.PIPE,text=True) as proc:
            try:
                origin=proc.stdout.readline().strip()
                assert re.fullmatch(r'http://127\.0\.0\.1:\d+',origin)
                b=getattr(pw,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
                try:
                    for lang,scenario,action in [('en','back','again'),('ja','click','again'),('fa','late','enter'),
                       ('ar','back','cancel'),('es','click','escape'),('en','late','signout')]:
                        exercise(b,engine,origin,lang,scenario,action)
                    if engine=='chromium':
                        for lang in languages[5:]:exercise(b,engine,origin,lang,'back','cancel')
                finally:
                    b.close()
            finally:
                proc.terminate()
                proc.wait(timeout=12)
results['complete']=True
save()
print('Passed',len(results['checks']))
