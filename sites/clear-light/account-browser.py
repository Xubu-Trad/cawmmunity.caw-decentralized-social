"""Fresh browser contexts against the disposable loopback worker, never live accounts."""
import json,os,sys,time,re
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

origin=os.environ['TEST_URL']
assert re.fullmatch(r'http://127\.0\.0\.1:[0-9]+',origin)
out=Path(sys.argv[1]);out.mkdir(exist_ok=True,parents=True)
tests=[]
def check(name,b):
    assert b,name
    tests.append(name)
def record(name,page):
    page.screenshot(path=str(out/(engine+'-'+name+'.jpg')),quality=86,timeout=30000)
def guest(page):
    page.locator('.commons .guest').first.wait_for(state='attached')
    assert not page.locator('.commons :is(.profile-editor,#ink,[data-act=export],[data-act=remove],[href^="/signout-with-chatgpt"])').count()
    assert not page.locator('a[data-msg="profile.edit"]').count()
    assert page.locator('.commons [href^="/signin-with-chatgpt"]').count()>0
def wait_return(page):
    try:
        page.locator('[data-local-continue]').wait_for(timeout=27000)
    except Exception:
        print('arrival state',page.evaluate("""()=>({visible:!document.hidden,
          guest:!!document.querySelector('.guest'),pending:!!document.querySelector('[data-local-choice]'),
          complete:document.readyState,masked:document.documentElement.hasAttribute('data-caw-check'),
          local:!!sessionStorage.getItem('caw.journal.return.2'),auth:location.pathname==='/signin-with-chatgpt',
          starts:performance.getEntriesByType('navigation').map(e=>[e.type,e.name.includes('journal-entry')]),
          hud:document.querySelector('dialog[open]')?.className,commons:!!document.querySelector('.commons'),
          profile:location.hash==='#journal/profile',events:window.navEvents})"""),flush=True)
        raise
if not __debug__:
    raise RuntimeError('Assertions must be enabled')
# The ordinary run fails at the first refused invitation. In the separate
# user journey, one visible restart is allowed after proving the previous
# request is dead. Never alter the clocks, markers or response here.
manual=os.getenv('CAW_CONFIRM_RESTART','0')
assert manual in ('0','1')
def login(page,name):
    page.bring_to_front()
    page.wait_for_function("!document.hidden")
    page.goto(origin+'/#journal/profile')
    guest(page)
    button=page.locator('.commons a[href^="/signin-with-chatgpt"]').first
    retry='dialog[data-sign-in-retry][open]'
    entries=[]
    def inspect(req):
        if req.url.startswith(origin+'/api/flock') and req.headers.get('x-caw-view')=='enter':
            entries.append(1)
    page.on('request',inspect)
    try:
        for attempt in range(2):
            button.click()
            page.get_by_text(name,exact=True).click()
            page.locator(retry+', [data-local-continue]').first.wait_for(timeout=27000)
            assert not page.locator('.profile-editor,#ink,[data-act=export],[href^="/signout-with-chatgpt"]').count()
            assert 'journal-entry' not in page.url
            assert not page.evaluate("()=>sessionStorage.getItem('caw.journal.return.2')||sessionStorage.getItem('caw.journal.choice.1')")
            assert not entries
            page.wait_for_function("!document.hidden")
            stage='arrival'
            if not page.locator(retry).count():
                wait_return(page)
                page.locator('[data-local-continue]').click()
                page.locator('#pen-name, '+retry).first.wait_for()
                stage='confirmation'
            if not page.locator(retry).count():
                page.locator('#pen-name').wait_for()
                assert len(entries)==1
                break
            guest(page)
            assert not entries and not page.locator('[data-local-continue]').count()
            result['refusals'].append(dict(stage=stage,checks=len(tests),entries=len(entries)))
            print('Time refusal',stage,'after',len(tests),'checks. Guest only. Zero entry requests.',flush=True)
            assert manual=='1' and attempt==0,'First attempt needed a visible restart'
            result['restarts']+=1
            button=page.locator(retry+' a[href^="/signin-with-chatgpt"]')
        else:
            raise AssertionError('No valid confirmation')
    finally:
        page.remove_listener('request',inspect)
    if name not in ('inkstone','riverbell'):
        assert page.locator('#pen-name').input_value()==name
        page.locator('[data-act=export]').wait_for()
    assert 'journal-entry' not in page.url
    assert page.locator('a[href^="/signout-with-chatgpt"]').count()
def exit_site(page):
    page.locator('a[href^="/signout-with-chatgpt"]').first.click()
    page.wait_for_url(origin+'/')
def write(page):
    page.evaluate("location.hash='journal'")
    page.locator('#ink').wait_for(state='attached')
    if not page.locator('#ink').is_visible():
        page.locator('.lf-expand-desk').first.click()
    page.locator('#ink').wait_for()
def blocked(page):
    return page.evaluate("()=>document.documentElement.hasAttribute('data-caw-check')")
def check_engine(browser,engine,w,h):
    errors=[]
    npage=0
    def tab(c):
        nonlocal npage
        npage+=1
        label='context'+str(npage)
        page=c.new_page()
        page.add_init_script("""()=>{
          window.navEvents=[['initial',!!sessionStorage.getItem('caw.journal.return.2'),location.search.includes('journal-entry')]]
          for (const event of ['hashchange','load','pageshow','DOMContentLoaded','close','cancel','visibilitychange']) {
            window.addEventListener(event,()=>window.navEvents.push([event,!!document.querySelector('.commons'),!!document.querySelector('[data-local-continue]')]),true)
          }
        }""".join(['(',')()']))
        def track(req):
            if '/api/flock' in req.url:
                print('request-failed',label,req.method,req.failure,tests[-1:],flush=True)
        page.on('requestfailed',track)
        page.on('response',lambda r:print('HTTP',label,r.status,flush=True) if '/api/flock' in r.url and r.status!=200 else None)
        page.set_default_timeout(75000)
        page.set_default_navigation_timeout(60000)
        def script_error(err):
            print('Script error:',label,tests[-1:],str(err)[:130],str(err.stack)[:300],flush=True)
            errors.append(str(err)[:130])
            result.setdefault('pageErrors',[]).append({'message':str(err)[:160],'where':str(err.stack)[:250].replace(origin,'local'),'last':tests[-1:]})
        page.on('pageerror',script_error)
        return page
    def isolated():
        context=browser.new_context(viewport={'width':w,'height':h},locale='en-US',has_touch=w<1050,
            reduced_motion='reduce',service_workers='block',**({'is_mobile':True} if w<1050 and engine!='firefox' else {}))
        context.route('**/*',lambda route: route.continue_() if urlparse(route.request.url).netloc==urlparse(origin).netloc else route.abort())
        return context
    a,b,c=isolated(),isolated(),isolated()
    pa,pb,pc=tab(a),tab(b),tab(c)
    login(pa,'nightferry')
    login(pb,'willowink')
    pc.goto(origin+'/#journal/profile')
    guest(pc)
    record('visitor',pc)
    check('Two distinct profiles and a third signed-out browser',pa.locator('#pen-name').input_value()=='nightferry'
          and pb.locator('#pen-name').input_value()=='willowink')
    check('Guest account heading is a sign-in invitation','Sign in' in pc.locator('.reader:not([hidden]) h1').inner_text())
    pc.goto(origin+'/#boards/feed')
    guest(pc)
    check('Public boards remain available',pc.locator('.note').count()>0)
    pc.goto(origin+'/#journal/u/nightferry')
    guest(pc)
    check('Public profile has attribution without private controls',pc.locator('.person').count()>0 and not pc.locator('[data-act=erase], [data-msg="profile.edit"]').count())
    new=tab(a)
    new.goto(origin+'/?journal-entry=1#journal/profile')
    guest(new)
    check('Uninitiated tab stays public even with an active host login',True)
    # Old non-secret preference from an upgraded browser, never an auth cookie.
    new.evaluate("sessionStorage.setItem('caw.journal.choice.1', JSON.stringify({view:'1',end:''}))")
    new.reload()
    guest(new)
    check('Old saved preference is removed and cannot reopen the editor',not new.evaluate("sessionStorage.getItem('caw.journal.choice.1')"))
    # A valid native provider visit alone must never select a personal view.
    new.locator('.commons a[href^="/signin-with-chatgpt"]').first.click()
    new.get_by_text('nightferry',exact=True).click()
    wait_return(new)
    record('permission',new)
    check('A return with a valid host login has no editor before a local choice',not new.locator('.profile-editor,#ink,[data-act=export],[href^="/signout-with-chatgpt"]').count())
    new.keyboard.press('Escape')
    guest(new)
    new.reload()
    guest(new)
    check('Dismissing the choice stays public across reload',not new.locator('[data-local-continue]').count())
    login(new,'nightferry')
    pa.bring_to_front()
    pa.locator('#pen-name').wait_for()
    write(pa)
    pa.locator('#ink').fill('Fictional browser check '+engine)
    with pa.expect_response(lambda r:r.url.startswith(origin+'/api/flock') and r.request.method=='POST') as receipt:
        pa.locator('[data-act=publish]').click()
    check('An intentional post is accepted from the active fictional author',receipt.value.status==200)
    pa.locator('.notes article').filter(has_text='Fictional browser check '+engine).first.wait_for()
    write(pa)
    pa.locator('#ink').fill('Private draft sentinel / '+engine)
    record('fictional-author',pa)
    pa.evaluate("location.hash='journal/threads'")
    pa.locator('#ink').wait_for(state='attached')
    write(pa)
    check('Draft survives same-owner navigation',pa.locator('#ink').input_value()=='Private draft sentinel / '+engine)
    activity=[]
    def watch(request):
        if request.url.startswith(origin+'/api/flock'):
            activity.append(request.method)
    def slow_signout(route):
        time.sleep(.5)
        route.continue_()
    new.route('**/signout-with-chatgpt*',slow_signout)
    new.bring_to_front()
    new.on('request',watch)
    exit_site(new)
    new.remove_listener('request',watch)
    new.unroute('**/signout-with-chatgpt*',slow_signout)
    check('A delayed native sign-out does not start another feed request',activity==[])
    pa.bring_to_front()
    guest(pa)
    check('Sign-out removes prior owner controls and draft on an open sibling tab',
          'Private draft sentinel' not in pa.locator('body').text_content() and
          not pa.locator('.lf-surface[open]').count() and not blocked(pa))
    pa.reload()
    guest(pa)
    pb.bring_to_front()
    pb.locator('#pen-name').wait_for()
    check('Other independent browser stays signed in',pb.locator('#pen-name').input_value()=='willowink')
    login(pa,'nightferry')
    write(pa)
    check('Returning visitor never inherits a previous draft',pa.locator('#ink').input_value()=='')
    pa.locator('#ink').fill('Must not post from another account')
    login(new,'willowink')
    pa.bring_to_front()
    pa.wait_for_timeout(250)
    if pa.locator('[data-act=publish]').is_visible():
        pa.locator('[data-act=publish]').click(timeout=2000)
    guest(pa)
    pc.reload()
    guest(pc)
    check('Account change on the same device removes the stale editor',
          'Must not post from another account' not in pc.locator('body').text_content())
    pc.goto(origin+'/#journal')
    guest(pc)
    check('Old draft could not publish as the replacement user','Must not post from another account' not in pc.locator('.commons').inner_text())
    exit_site(new)
    login(pa,'nightferry')
    write(pa)
    pa.locator('#ink').fill('Keep this draft while the network is offline')
    def unplug(route):
        if 'presence=1' in route.request.url: route.abort()
        else: route.continue_()
    pa.route('**/api/flock*',unplug)
    pa.evaluate("()=>window.dispatchEvent(new Event('focus'))")
    pa.wait_for_function("document.documentElement.hasAttribute('data-caw-check')")
    check('Pending presence check masks member controls',blocked(pa) and not pa.locator('#ink').is_visible())
    pa.locator('.session-retry').wait_for()
    check('A failed recheck remains masked',blocked(pa) and not pa.locator('#ink').is_visible())
    pa.unroute('**/api/flock*',unplug)
    pa.locator('.session-retry button').click()
    pa.locator('#ink').wait_for()
    check('Same verified user can resume after reconnect',pa.locator('#ink').input_value()=='Keep this draft while the network is offline')
    pa.keyboard.press('Escape')
    check('Closing the restored editor returns to its action',pa.locator('.lf-expand-desk').is_visible() and not pa.locator('#ink').is_visible())
    pa.evaluate("()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))")
    check('Removed editors and drafts before storing a history entry',not pa.locator('#ink,.lf-surface[open],.profile-editor,[data-act=export]').count())
    pa.evaluate("()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
    guest(pa)
    check('A restored page starts as a guest without reopening the editor',not pa.locator('dialog[open]').count())
    login(pa,'nightferry')
    exit_site(pa)
    fresh=tab(a)
    fresh.goto(origin+'/#journal')
    guest(fresh)
    pc.goto(origin+'/#journal/profile')
    guest(pc)
    check('Fresh tab and third browser are still guests',True)
    pb.bring_to_front()
    pb.locator('#pen-name').wait_for()
    logout=pb.locator('a[href^="/signout-with-chatgpt"]').first
    logout.evaluate("a=>a.addEventListener('click',e=>e.preventDefault(),{once:true})")
    activity.clear()
    pb.on('request',watch)
    logout.click()
    pb.locator('.guest-return').first.wait_for()
    pb.wait_for_timeout(550)
    pb.remove_listener('request',watch)
    check('Canceled sign-out clears the page and stays quiet',activity==[] and not blocked(pb)
        and not pb.locator('.profile-editor,#ink,#pen-name,[data-act=export],.lf-surface[open]').count())
    pb.locator('.guest-return').first.click()
    guest(pb)
    check('Explicit return after cancellation opens the public view',True)
    # A synthetic account change at the loopback provider deliberately skips
    # all document notifications. Both people still have viewer number zero.
    pa.bring_to_front()
    login(pa,'inkstone')
    pa.locator('#pen-name').fill('ferry'+engine)
    pa.locator('#bio').fill('Discard when the person changes')
    def switch_local():
        response=a.request.get(origin+'/signin-with-chatgpt?fixture=riverbell&return_to=%2F')
        assert response.status==200
        response.dispose()
    switch_local()
    with pa.expect_response(lambda r:r.url.startswith(origin+'/api/flock') and r.request.method=='POST') as write_attempt:
        pa.locator('[data-act=profile]').click()
    guest(pa)
    check('Unannounced switch between two people without a profile stops a save',write_attempt.value.status==409)
    login(pa,'riverbell')
    check('The second newcomer received neither the name nor the unfinished bio',
          pa.locator('#pen-name').input_value()=='' and pa.locator('#bio').input_value()=='')
    exit_site(pa)
    login(pa,'inkstone')
    pa.locator('#bio').fill('Discard before revealing the screen')
    switch_local()
    pa.evaluate("()=>window.dispatchEvent(new Event('focus'))")
    guest(pa)
    check('A recheck closes the first visitor’s blank profile after an identity change',not blocked(pa))
    login(pa,'inkstone')
    pa.locator('#pen-name').fill('ferry'+engine)
    with pa.expect_response(lambda r:r.url.startswith(origin+'/api/flock') and r.request.method=='POST') as accepted:
        pa.locator('[data-act=profile]').click()
    assert accepted.value.status==200
    pa.wait_for_url(origin+'/#journal/u/ferry'+engine)
    pa.locator('a[data-msg="profile.edit"]').click()
    pa.locator('[data-act=export]').wait_for()
    check('The same newcomer can register and keep using their own profile',accepted.value.status==200 and pa.locator('#pen-name').input_value()=='ferry'+engine)
    check('No view comparison persisted on the client',not pa.evaluate("()=>/[0-9a-f-]{36}\\.[a-f0-9]{64}/.test(JSON.stringify(localStorage)+JSON.stringify(sessionStorage))"))
    exit_site(pa)
    for page in (pa,pb,pc):
        check('No profile, provider identifier, bio or draft written to persistent browser storage',
              not page.evaluate("()=>/nightferry|willowink|fictional-loopback-|Private draft sentinel|wind chimes|Drawing the towers/i.test(JSON.stringify(localStorage)+JSON.stringify(sessionStorage))"))
    check('No browser script errors',not errors)
    for ctx in (a,b,c):ctx.close()
    return len(tests)
report={'environment':'Isolated loopback. Fictional identities. In-memory SQLite. No external account access.','physical':False,'tests':[]}
with sync_playwright() as p:
    for engine in (sys.argv[2:] or ['chromium','webkit','firefox']):
        width,height={'chromium':(1440,900),'webkit':(390,844),'firefox':(820,1180)}[engine]
        br=getattr(p,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
        tests=[]
        result={'browser':engine,'version':br.version,'width':width,'height':height,'checks':tests,'ok':False,'allowRestart':manual=='1','restarts':0,'refusals':[]}
        report['tests'].append(result)
        try:
            check_engine(br,engine,width,height)
            result['ok']=True
        finally:
            br.close()
            print(engine,len(tests),tests[-1:] if not result['ok'] else 'PASS',flush=True)
            (out/'isolation.json').write_text(json.dumps(report,indent=2)+'\n')
