"""A missed language download cannot open an editor. Test only disposable local workers."""
import hashlib, json, os, re, subprocess, sys
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

if not __debug__:
    raise RuntimeError('Enable assertions')
root=Path(__file__).resolve().parent
tree,folder=map(Path,sys.argv[1:3])
folder.mkdir(parents=True,exist_ok=False)
meta=json.loads((tree/'release.json').read_text())
assert meta['edition']=='Reading 16.3 · In Clear Light'
for site in meta['sites']:
    worker=tree/site['domain']/'dist/server/index.js'
    assert hashlib.sha256(worker.read_bytes()).hexdigest()==site['worker']
out=dict(stamp=meta['stamp'],local=True,complete=False,
    scope='Loopback workers. One blocked catalog per visit. Fictional provider and account. Browser HTTP cache disabled by request routing.',
    cases=[])
def save():
    (folder/'blocked.json').write_text(json.dumps(out,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')

langs='en ja ar fa es zh-Hans zh-Hant ko ru tr pt fr de it hi ur bn id vi th fil uk nl pl el he ro ms sw'.split()
def exercise(engine,b,site,origin,lang,mode):
    w,h={'en':(390,844),'ja':(820,1180),'ar':(844,390),'fa':(1180,820),'es':(1440,900)}.get(lang,(320,568))
    is_mobile=engine!='firefox' and w<=844
    ctx=b.new_context(viewport={'width':w,'height':h},locale='en-US',has_touch=w<=1180,
        reduced_motion='reduce',service_workers='block',**({'is_mobile':True} if is_mobile else {}))
    armed=[mode=='first']
    errors=[]
    blocked=[]
    views=[]
    def route(r):
        u=urlparse(r.request.url)
        if not r.request.url.startswith(origin+'/'):
            errors.append('external')
            r.abort()
        elif armed[0] and u.path=='/i18n.js':
            blocked.append('language')
            armed[0]=False
            r.abort('failed')
        else:
            r.continue_()
    def read(req):
        if urlparse(req.url).path=='/api/flock':
            views.append('public' if req.method=='GET' and req.headers.get('x-caw-view')=='public' else 'other')
    ctx.route('**/*',route)
    ctx.on('request',read)
    p=ctx.new_page()
    p.on('pageerror',lambda error:errors.append(error.name))
    p.set_default_timeout(25000)
    profile=origin+'/?theme=xubu#journal/profile'
    try:
        if mode=='first':
            ctx.add_init_script('if(location.origin==='+json.dumps(origin)+')localStorage.setItem("caw.language.v1",'+json.dumps(lang)+')')
            p.goto(profile if site=='tech' else origin+'/?theme=xubu')
        else:
            assert site=='tech'
            p.goto(profile)
            p.locator('.commons .guest').first.wait_for()
            if lang!='en':
                p.locator('#gate .choose-language').first.click()
                p.locator('[data-pick="'+lang+'"]').first.click()
                p.wait_for_function('s=>document.documentElement.lang===s',arg=lang)
            p.locator('.commons a[href^="/signin-with-chatgpt"]').first.click()
            choice=p.get_by_text('nightferry',exact=True)
            choice.wait_for()
            armed[0]=True
            views.clear()
            choice.click()
        panel=p.locator('main.load-recovery')
        panel.wait_for()
        assert len(blocked)==1 and not errors and not views, (errors,views)
        assert not p.locator('#pen-name,#ink,.profile-editor,[data-local-choice],a[href^="/signout-with-chatgpt"]').count()
        assert 'journal-entry' not in p.url
        assert not p.evaluate('sessionStorage.getItem("caw.journal.return.2")')
        assert p.locator('html').get_attribute('lang')==lang
        assert panel.locator('small').count()==int(lang!='en')
        assert panel.locator('h1').inner_text().strip() and panel.locator('button').inner_text().strip()
        if mode!='first':
            assert any(c['name']=='loopback_only' and c['httpOnly'] for c in ctx.cookies(origin))
        rtl=lang in ('fa','ar','ur','he')
        assert panel.evaluate("""(panel,rtl)=>{
            const button=panel.querySelector('button'),r=button.getBoundingClientRect();
            return r.width>=44&&r.height>=44&&r.left>=0&&r.right<=innerWidth+1&&
                document.activeElement===button&&document.documentElement.scrollWidth<=innerWidth+1&&
                (getComputedStyle(panel).direction==='rtl')===rtl
        }""",rtl)
        if lang in ['ja','en','ar','es'] and engine=='webkit':
            p.screenshot(path=str(folder/(site+'-'+engine+'-'+lang+'.jpg')),quality=88)
        if lang in ['ja','fa']:
            p.keyboard.press('Enter')
        else:
            panel.locator('button').click()
        p.locator('#gate .choose-language').first.wait_for(state='attached')
        if site=='tech':
            p.locator('.commons .guest').first.wait_for(state='attached')
            assert p.locator('.commons a[href^="/signin-with-chatgpt"]').count()
            assert views and p.url==profile
        assert not p.locator('#pen-name,#ink,.profile-editor,[data-local-choice],a[href^="/signout-with-chatgpt"],[data-sign-in-retry]').count()
        assert not errors and all(v=='public' for v in views),(errors,views)
        assert p.locator('html').get_attribute('lang')==lang
        out['cases'].append(dict(site=site,engine=engine,version=b.version,lang=lang,mode=mode,width=w,height=h,
            requestsBeforeRefresh=0,guestReadsAfterRefresh=len(views),personalRequests=0))
        print(engine,site,lang,mode,'PASS',flush=True)
        save()
    finally:
        ctx.close()

with sync_playwright() as pw:
    for engine in sys.argv[3:] or ['webkit','firefox','chromium']:
        assert engine in ['webkit','firefox','chromium']
        b=getattr(pw,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
        try:
            for site in ['tech','codes']:
                with subprocess.Popen(['node',str(root/'preview.mjs'),str(tree),'0',site],stdout=subprocess.PIPE,text=True) as proc:
                    try:
                        url=proc.stdout.readline().strip()
                        assert re.fullmatch(r'http://127\.0\.0\.1:\d+',url)
                        for lang in langs[:5]:
                            exercise(engine,b,site,url,lang,'return' if site=='tech' else 'first')
                        if engine=='chromium':
                            for lang in langs[5:]:
                                exercise(engine,b,site,url,lang,'first')
                    finally:
                        proc.terminate()
                        proc.wait(timeout=12)
        finally:
            b.close()
out['complete']=True
save()
print('Passed',len(out['cases']))
