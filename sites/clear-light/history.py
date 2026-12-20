"""Navigate actual session history, without request routing or simulated events."""
import json,os,re,sys,subprocess
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
if not __debug__:
    raise RuntimeError("Run with assertions")
suite=Path(__file__).resolve().parent
bundle=Path(sys.argv[1]).resolve()
folder=Path(sys.argv[2])
folder.mkdir(exist_ok=False,parents=True)
report=dict(stamp=json.loads((bundle/'release.json').read_text())['stamp'],local=True,
    scope='Disposable engines on loopback. No real owners, provider access or physical device claims.',
    runs=[],complete=False)
def save():
    (folder/'returns.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf-8')

def journey(engine,pw,origin):
    size={'webkit':(390,844),'firefox':(820,1180),'chromium':(1440,900)}[engine]
    opts={'executable_path':os.getenv('CAW_'+engine.upper()+'_BIN')}
    if engine=='chromium':
        opts['ignore_default_args']=['--disable-back-forward-cache']
    browser=getattr(pw,engine).launch(**opts)
    ctx=browser.new_context(viewport=dict(zip(('width','height'),size)),locale='en-US',
        has_touch=engine!='chromium',reduced_motion='reduce',service_workers='block',
        **({'is_mobile':True} if engine=='webkit' else {}))
    record=dict(engine=engine,version=browser.version,size=size,visits=[],errors=[],entries=0,
        privateReads=0,writes=0,guestReads=0,responses=0,privateNoStore=0,ok=False)
    report['runs'].append(record)
    address=origin+'/?theme=xubu#journal/profile'
    home=origin+'/?theme=vale'
    sign_in='.commons a[href^="/signin-with-chatgpt"]'
    sign_out='a[href^="/signout-with-chatgpt"]'
    controls='.profile-editor, #pen-name, #ink, [data-act=export], [data-act=remove], [data-act=erase], [data-local-continue], [data-sign-in-retry], '+sign_out
    def request(r):
        url=urlparse(r.url)
        if url.scheme not in ('http','https'):
            return
        if not r.url.startswith(origin+'/'):
            record['errors'].append('external')
        if url.path!='/api/flock':
            return
        if r.method!='GET':
            record['writes']+=1
        view=r.headers.get('x-caw-view')
        record['guestReads' if view=='public' else 'entries' if view=='enter' else 'privateReads']+=1
    def reply(r):
        if urlparse(r.url).path!='/api/flock':
            return
        record['responses']+=1
        policy={part.strip().lower() for part in r.headers.get('cache-control','').split(',')}
        if {'private','no-store'}<=policy:
            record['privateNoStore']+=1
        if r.status!=200:
            record['errors'].append('api')
    ctx.on('request',request)
    ctx.on('response',reply)
    # Observe the first pageshow before the site's own handler and check
    # again after its public view has loaded. Never record field contents.
    ctx.add_init_script("""(()=>{
      addEventListener('pageshow',e=>{
        const nav=performance.getEntriesByType('navigation')[0];
        const reasons=(nav?.notRestoredReasons?.reasons||[]).map(r=>r.reason);
        window.returnObservation={
          restored:e.persisted, event:e.isTrusted, type:nav?.type||'unknown',
          editor:!!document.querySelector('.profile-editor,#pen-name,#ink,[data-act=export],a[href^="/signout-with-chatgpt"]'),
          modal:!!document.querySelector('[data-local-continue]'), reasons
        };
      },true);
    })()""")
    p=ctx.new_page()
    p.on('pageerror',lambda error:record['errors'].append('page'))
    p.set_default_timeout(40000)
    def public():
        p.locator(sign_in).first.wait_for(state='attached')
        assert p.locator(controls).count()==0
        assert not p.evaluate("()=>[...document.querySelectorAll('input,textarea')].some(x=>x.value==='Unsaved in the first visit')")
    def login():
        p.locator(sign_in).first.click()
        p.get_by_text('nightferry',exact=True).click()
        p.locator('[data-local-continue]').click()
        p.locator('#pen-name').wait_for()
        assert p.locator('#pen-name').input_value()=='nightferry'
        p.locator('#bio').fill('Unsaved in the first visit')
    def back():
        p.go_back(wait_until='commit')
        p.wait_for_url(address,wait_until='commit')
        public()
        p.wait_for_function('!!window.returnObservation')
        view=p.evaluate("()=>window.returnObservation")
        record['visits'].append(view)
        save()
        assert view['event'] and not view['editor'] and not view['modal']
        assert record['entries']==1 and record['privateReads']==before
    try:
        p.goto(address)
        public()
        login()
        p.evaluate("""(selectors)=>{
      // Observe the real departure after the reader's own handlers. Only
      // flags cross the navigation, never input values or account details.
      sessionStorage.removeItem('departure-check');
      addEventListener('pagehide',e=>{
        const flags={trusted:e.isTrusted,retentionAttempt:e.persisted,
          controls:Boolean(document.querySelector(selectors)),
          draft:[...document.querySelectorAll('textarea,input')].some(x=>x.value==='Unsaved in the first visit')};
        sessionStorage.setItem('departure-check',JSON.stringify(flags));
      },{once:true});
    }""",controls)
        p.goto(home)
        p.wait_for_url(home)
        leaving=record['leaving']=p.evaluate("""()=>{
      const value=sessionStorage.getItem('departure-check');
      sessionStorage.removeItem('departure-check');
      return value===null?null:JSON.parse(value);
    }""")
        save()
        assert leaving and leaving['trusted'] and not leaving['controls'] and not leaving['draft']
        before=record['privateReads']
        assert any(c['name']=='loopback_only' and c['httpOnly'] for c in ctx.cookies(origin))
        back()
        p.go_forward(wait_until='commit')
        p.wait_for_url(home,wait_until='commit')
        back()
        assert len(record['visits'])==2
        assert not record['errors'] and record['writes']==0
        assert record['privateNoStore']==record['responses']>0
        assert record['guestReads']>0
        record['ok']=True
        print(engine,'back twice, native restoration flags',[v['restored'] for v in record['visits']],flush=True)
    finally:
        browser.close()
        save()

with sync_playwright() as pw:
    for engine in sys.argv[3:] or ['webkit','firefox','chromium']:
        assert engine in ['webkit','firefox','chromium']
        with subprocess.Popen(['node',str(suite/'preview.mjs'),str(bundle),'0','tech'],
            stdout=subprocess.PIPE,text=True) as proc:
            try:
                origin=proc.stdout.readline().strip()
                assert re.fullmatch(r'http://127\.0\.0\.1:\d+',origin)
                journey(engine,pw,origin)
            finally:
                proc.terminate()
                proc.wait(timeout=12)
report['complete']=True
save()
