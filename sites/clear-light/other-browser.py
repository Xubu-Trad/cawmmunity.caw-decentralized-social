"""A phone-sized WebKit signs in first. Another engine visits the same host.
All names are fictional. Nothing reaches an external server or browser profile.
"""
import json, os, re, subprocess, sys
from pathlib import Path
from playwright.sync_api import sync_playwright

if not __debug__: raise ValueError('Enable assertions for this check')
base=Path(__file__).resolve().parent
bundle,folder=map(Path,sys.argv[1:3])
meta=json.loads((bundle/'release.json').read_text())
folder.mkdir(exist_ok=False,parents=True)
report={'stamp':meta['stamp'],'scope':'One disposable loopback server. Two different browser processes per run. Fictional people only. No physical devices or provider sessions.','pairs':[],'complete':False}
def save():
    (folder/'pairs.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')

def pair(pw,origin,second):
    out={'runs':[],'checks':[],'errors':0,'passed':False}
    report['pairs'].append(out)
    browsers=[]
    def start(engine):
        phone=engine=='webkit'
        b=getattr(pw,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
        browsers.append(b)
        ctx=b.new_context(viewport={'width':390,'height':844} if phone else {'width':1366,'height':900},
            reduced_motion='reduce',locale='en-US',has_touch=phone,service_workers='block',
            **({'is_mobile':True} if phone else {}))
        ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
        assert not ctx.cookies(origin)
        r={'engine':engine,'version':b.version,'width':390 if phone else 1366,'guest':0,'entry':0,'otherReads':0,'writes':0}
        out['runs'].append(r)
        def visit(req):
            if not req.url.startswith(origin+'/api/flock?'):
                return
            if req.method!='GET':
                r['writes']+=1
                return
            view=req.headers.get('x-caw-view')
            r['guest' if view=='public' else 'entry' if view=='enter' else 'otherReads']+=1
        ctx.on('request',visit)
        return ctx
    def new(ctx):
        p=ctx.new_page()
        p.set_default_timeout(28000)
        def error(_):
            out['errors']+=1
        p.on('pageerror',error)
        return p
    def step(condition,title):
        assert condition,title
        out['checks'].append(title)
        save()
    def guest(p):
        p.locator('.commons .guest').first.wait_for(state='attached')
        return p.locator('.commons a[href^="/signin-with-chatgpt"]').count()>0 and not p.locator(
            '.profile-editor, #pen-name, #ink, [data-act=export], [data-local-continue], a[href^="/signout-with-chatgpt"], a[data-msg="profile.edit"]').count()
    def editor(p,who):
        p.locator('#pen-name').wait_for()
        return (p.locator('#pen-name').input_value()==who and
            bool(p.locator('a[href^="/signout-with-chatgpt"]').count()) and not p.locator('html[data-caw-check]').count())
    def signin(p,who):
        p.bring_to_front()
        p.wait_for_function('!document.hidden')
        p.locator('.commons a[href^="/signin-with-chatgpt"]').first.click()
        p.get_by_text(who,exact=True).click()
        p.locator('[data-local-continue]').wait_for()
        assert not p.locator('.profile-editor,#pen-name,[data-act=export],a[href^="/signout-with-chatgpt"]').count()
        p.locator('[data-local-continue]').click()
        assert editor(p,who) and 'journal-entry' not in p.url
    def signout(p):
        p.locator('a[href^="/signout-with-chatgpt"]').first.click()
        p.wait_for_url(origin+'/')
    try:
        phone=start('webkit')
        a=new(phone)
        address=origin+'/#journal/profile'
        a.goto(address)
        step(guest(a),'The phone layout starts in public mode')
        signin(a,'nightferry')
        step(a.url==address and editor(a,'nightferry'),'WebKit has a confirmed editor, without the marker in the URL')
        # Start the second engine only after confirmation on the first.
        desktop=start(second)
        b=new(desktop)
        b.goto(a.url)
        step(guest(b),'Opening the exact same address after the first login shows no editor')
        b.reload()
        step(guest(b),'A reload in the other browser stays public')
        b.goto(origin+'/#journal')
        step(guest(b),'Reading the Journal does not enter an account')
        b.goto(address)
        logs=out['runs'][1]
        step(guest(b) and not logs['entry'] and not logs['otherReads'] and logs['guest']>=4,
             'The second browser has made only public reads')
        step(not desktop.cookies(origin),'The second browser has no local provider session')
        signin(b,'willowink')
        step(editor(a,'nightferry') and editor(b,'willowink'),'Both editors belong to the people who opened them')
        c=new(phone)
        c.goto(address)
        step(guest(c),'A new WebKit tab with a valid local host session opens as a guest')
        c.close()
        a.bring_to_front()
        a.wait_for_function('!document.hidden && !document.documentElement.hasAttribute("data-caw-check")')
        signout(a)
        a.goto(address)
        step(guest(a) and not phone.cookies(origin),'After sign-out WebKit opens as a guest')
        b.bring_to_front()
        b.evaluate("location.hash='journal'")
        b.locator('#ink').wait_for(state='attached')
        b.evaluate("location.hash='journal/profile'")
        step(editor(b,'willowink'),'The unrelated account survives the first sign-out and a new read')
        signout(b)
        b.goto(address)
        step(guest(b) and not desktop.cookies(origin),'The second profile also closes locally')
        step(not out['errors'] and all(x['entry']==1 and not x['writes'] for x in out['runs']),
             'Exactly one entry per explicit confirmation, no writes or script errors')
        out['passed']=True
    finally:
        for b in reversed(browsers):
            b.close()
        save()

with sync_playwright() as pw:
    for engine in sys.argv[3:] or ['chromium','firefox']:
        assert engine in ['chromium','firefox']
        with subprocess.Popen(['node',str(base/'preview.mjs'),str(bundle),'0','tech'],
            stdout=subprocess.PIPE,text=True) as proc:
            try:
                origin=proc.stdout.readline().strip()
                assert re.fullmatch(r'http://127\.0\.0\.1:\d+',origin)
                pair(pw,origin,engine)
                print('WebKit and',engine,len(report['pairs'][-1]['checks']),'PASS',flush=True)
            finally:
                proc.terminate()
                proc.wait(timeout=12)
report['complete']=True
save()
