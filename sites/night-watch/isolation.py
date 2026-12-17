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
    page.screenshot(path=str(out/(engine+'-'+name+'.jpg')),quality=86,timeout=9000)
def guest(page):
    page.locator('.commons .guest').first.wait_for(state='attached')
    assert not page.locator('.commons :is(.profile-editor,#ink,[data-act=export],[data-act=remove],[href^="/signout-with-chatgpt"])').count()
    assert not page.locator('a[data-msg="profile.edit"]').count()
    assert page.locator('.commons [href^="/signin-with-chatgpt"]').count()>0
def login(page,name):
    page.goto(origin+'/#journal/profile')
    guest(page)
    page.locator('.commons a[href^="/signin-with-chatgpt"]').first.click()
    page.get_by_text(name,exact=True).click()
    page.locator('#pen-name').wait_for()
    if name!='inkstone':
        assert page.locator('#pen-name').input_value()==name
        page.locator('[data-act=export]').wait_for()
    assert 'journal-entry' not in page.url
    assert page.locator('a[href^="/signout-with-chatgpt"]').count()
def exit_site(page):
    page.locator('a[href^="/signout-with-chatgpt"]').first.click()
    page.wait_for_url(origin+'/')
def write(page):
    page.goto(origin+'/#journal')
    page.locator('#ink').wait_for(state='attached')
    if not page.locator('#ink').is_visible():
        page.locator('.lf-expand-desk').first.click()
    page.locator('#ink').wait_for()
def blocked(page):
    return page.evaluate("()=>document.documentElement.hasAttribute('data-caw-check')")
def check_engine(browser,engine,w,h):
    errors=[]
    def tab(c):
        page=c.new_page()
        page.set_default_timeout(16000)
        def script_error(err):
            print('Script error:',str(err)[:130],str(err.stack)[:190],flush=True)
            errors.append(str(err)[:130])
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
    new=tab(a)
    new.goto(origin+'/?journal-entry=1#journal/profile')
    guest(new)
    check('Uninitiated tab stays public even with an active host login',True)
    login(new,'nightferry')
    write(pa)
    pa.locator('#ink').fill('Fictional browser check '+engine)
    with pa.expect_response(lambda r:r.url.startswith(origin+'/api/flock') and r.request.method=='POST') as receipt:
        pa.locator('[data-act=publish]').click()
    check('An intentional post is accepted from the active fictional author',receipt.value.status==200)
    pa.locator('.notes article').filter(has_text='Fictional browser check '+engine).first.wait_for()
    write(pa)
    pa.locator('#ink').fill('Private draft sentinel / '+engine)
    record('fictional-author',pa)
    pa.goto(origin+'/#journal/threads')
    pa.locator('#ink').wait_for(state='attached')
    write(pa)
    check('Draft survives same-owner navigation',pa.locator('#ink').input_value()=='Private draft sentinel / '+engine)
    exit_site(new)
    pa.bring_to_front()
    guest(pa)
    check('Sign-out removes prior owner controls and draft on an open sibling tab',
          'Private draft sentinel' not in pa.locator('body').text_content() and
          not pa.locator('.lf-surface[open]').count() and not blocked(pa))
    pa.reload()
    guest(pa)
    pb.reload()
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
    pa.evaluate("()=>window.dispatchEvent(new PageTransitionEvent('pagehide',{persisted:true}))")
    check('Cached page masks account content',blocked(pa) and not pa.locator('#ink').is_visible())
    pa.evaluate("()=>window.dispatchEvent(new PageTransitionEvent('pageshow',{persisted:true}))")
    pa.locator('.session-retry').wait_for()
    check('A failed recheck remains masked',blocked(pa) and not pa.locator('#ink').is_visible())
    pa.unroute('**/api/flock*',unplug)
    pa.locator('.session-retry button').click()
    pa.locator('#ink').wait_for()
    check('Same verified user can resume after reconnect',pa.locator('#ink').input_value()=='Keep this draft while the network is offline')
    pa.keyboard.press('Escape')
    check('Closing the restored editor returns to its action',pa.locator('.lf-expand-desk').is_visible() and not pa.locator('#ink').is_visible())
    exit_site(pa)
    fresh=tab(a)
    fresh.goto(origin+'/#journal')
    guest(fresh)
    pc.goto(origin+'/#journal/profile')
    guest(pc)
    check('Fresh tab and third browser are still guests',True)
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
        result={'browser':engine,'version':br.version,'width':width,'height':height,'checks':tests,'ok':False}
        report['tests'].append(result)
        try:
            check_engine(br,engine,width,height)
            result['ok']=True
        finally:
            br.close()
            print(engine,len(tests),tests[-1:] if not result['ok'] else 'PASS',flush=True)
            (out/'isolation.json').write_text(json.dumps(report,indent=2)+'\n')
