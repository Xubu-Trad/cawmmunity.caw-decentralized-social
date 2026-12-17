"""Illustrated acceptance walk. Local fictional readers only."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from urllib.parse import urlparse
import sys,os,re,json
origin=os.environ['TEST_URL']
assert re.fullmatch(r'http://127\.0\.0\.1:[0-9]+',origin)
out=Path(sys.argv[1])
out.mkdir(parents=True,exist_ok=True)
here=Path(__file__).resolve().parent
record={'source':'Compiled local pair. In-memory profiles and drafts. No live accounts.','physical':False,'runs':[]}
def take(name):
    page.evaluate('document.fonts.ready')
    page.wait_for_timeout(270)
    size=page.evaluate("""()=>[document.documentElement.clientWidth,document.documentElement.scrollWidth,
      ...[...document.querySelectorAll('dialog[open]')].map(n=>n.scrollWidth-n.clientWidth)]""")
    assert size[0]==w and size[1]<=w+1 and not any(v>1 for v in size[2:]),(name,size)
    path=f'{engine}-{w}-{name}.jpg'
    page.screenshot(path=str(out/path),quality=92,timeout=45000)
    run['screens'].append(path)
def check(name,b):
    if not b:raise AssertionError(name)
    run['checks'].append(name)
def el(css):return page.locator(css).first
def go(where,css):
    page.goto(origin+'/'+where,wait_until='domcontentloaded')
    el(css).wait_for()
    page.evaluate('document.fonts.ready.then(()=>scrollTo(0,0))')
    page.wait_for_timeout(250)
def y():return page.evaluate('scrollY')
def opened():
    el('.lf-surface[open]').wait_for()
    page.wait_for_timeout(120)
def close():
    page.keyboard.press('Escape')
    el('.lf-surface[open]').wait_for(state='detached')
    page.wait_for_timeout(180)
def tap(css):el(css).click()
def run_cases():
    route='#journal'
    go(route,'.note[data-note="13"] .lf-open')
    take('journal')
    item='.note[data-note="13"]'
    trigger=item+' .lf-open'
    el(item).evaluate("(n)=>n.scrollIntoView({block:'center'})")
    page.wait_for_timeout(220)
    take('latest')
    # Occupying a box or selecting the text must not force an expanded view.
    el(item+' .note-copy').first.dblclick(position={'x':17,'y':8})
    check('Post text remains readable inline',not page.locator('.lf-surface[open]').count())
    page.evaluate("window.getSelection().removeAllRanges()")
    el(trigger).focus()
    page.wait_for_timeout(100)
    prev=y()
    page.keyboard.press('Enter')
    opened()
    check('A keyboard selection opens a single post',page.locator('.lf-surface[open] '+item).count()==1)
    take('expanded')
    if el('.lf-next').is_enabled():
        tap('.lf-next')
        check('Next changes the selected post',not page.locator('.lf-surface[open] '+item).count())
        tap('.lf-previous')
        check('Previous returns to the first post',page.locator('.lf-surface[open] '+item).count()==1)
    close()
    check('Escape restores the exact feed position and focus',abs(y()-prev)<=1 and el(trigger).evaluate('n=>document.activeElement===n'))
    about=el('details.about-journal')
    if not about.evaluate('n=>n.open'):tap('details.about-journal>summary')
    tap('.lf-message')
    opened()
    private=el('#lf-draft')
    private.fill('A line for the next keeper of the lamp.')
    tap('.lf-surface .lf-review')
    take('message')
    check('The private sketch offers no send action or public form',not page.locator('.lf-surface[open] :is(form,[data-act=publish],button[type=submit])').count())
    close()
    tap('.lf-message')
    check('Sketch survives close and reopen',el('#lf-draft').input_value().startswith('A line'))
    close()
    go('#boards/feed','.commons .note .lf-open')
    take('boards')
    go('#journal/post/9','.note[data-note="10"] .lf-open')
    take('thread')
    tap('.note[data-note="10"] .lf-open')
    opened()
    take('reply')
    tap('.lf-surface[open] .lf-close')
    el('.lf-surface[open]').wait_for(state='detached')
    tap('.lf-thread')
    opened()
    take('conversation')
    check('Expanded conversation retains the replies',page.locator('.lf-surface[open] .note').count()>=2)
    close()
    go('#boards/messages','.commons .note')
    take('whispers')
    check('Public Whispers explicitly identified',bool(re.search('public',page.locator('.reader:visible').first.inner_text(),re.I)))
    check('Read-only activity and the message sketch sent no writes',not posts)
    go('?theme=king#journal','.commons .note')
    take('king')
    go('?theme=ryoshi#journal','.commons .note')
    take('lake')
    tap('#gate .choose-language')
    tap('[data-pick="ja"]')
    page.wait_for_function("document.documentElement.lang==='ja'")
    el('.note .lf-open').wait_for()
    take('ja')
    tap('#gate .choose-language')
    tap('[data-pick="en"]')
    page.wait_for_function("document.documentElement.lang==='en'")
    go('#journal/profile','.commons .guest')
    tap('.commons a[href^="/signin-with-chatgpt"]')
    page.get_by_text('nightferry',exact=True).click()
    el('#pen-name').wait_for()
    go('#journal','.lf-expand-desk')
    tap('.lf-expand-desk')
    opened()
    ink=el('#ink')
    ink.fill('Before the first bell\n\nThe lake was perfectly still. I could see the lanterns of the far shore. #Ryoshi')
    el('#photo-files').set_input_files(str(here/'art'/'ryoshi-lake.webp'))
    el('#attached-photos input[data-caption="0"]').fill('A straw hat by a moonlit lake')
    ink.focus()
    take('composer')
    close()
    tap('.lf-expand-desk')
    opened()
    check('The same author keeps their draft and caption',ink.input_value().startswith('Before') and el('[data-caption="0"]').input_value().startswith('A straw'))
    close()
    check('An unsent draft never wrote to the Journal',not posts)
    go('#journal/post/9','.lf-expand-desk')
    tap('.lf-expand-desk')
    opened()
    ink.fill('I would keep the crows. The sky feels bigger with them in it.')
    take('reply-composer')
    close()
    check('Page errors and off-origin requests',not errors and not outside)
with sync_playwright() as p:
 for part in (sys.argv[2:] or ['chromium-1440','webkit-390','webkit-820']):
    engine,w=part.split('-')
    w=int(w)
    h={390:844,820:1180,1440:900}[w]
    b=getattr(p,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
    c=b.new_context(viewport=dict(width=w,height=h),locale='en-US',has_touch=w<1100,is_mobile=w<1100,reduced_motion='reduce')
    errors=[];outside=[];posts=[]
    def allow(route):
        req=route.request
        url=urlparse(req.url)
        if url.netloc!=urlparse(origin).netloc:
            if not (url.scheme=='blob' and url.path.startswith(origin+'/')):
                outside.append(url.scheme)
                return route.abort()
        if url.path.startswith('/api/') and req.method!='GET':posts.append(req.method)
        route.continue_()
    c.route('**/*',allow)
    page=c.new_page()
    page.on('pageerror',lambda err:errors.append(str(err)[:130]))
    page.set_default_timeout(30000)
    page.set_default_navigation_timeout(65000)
    run={'engine':engine,'version':b.version,'width':w,'screens':[],'checks':[],'ok':False}
    record['runs'].append(run)
    try:
        run_cases()
        run['ok']=True
        print(part,'PASS',len(run['screens']),len(run['checks']),flush=True)
    except Exception:
        print(part,run['screens'][-1:],errors,outside,flush=True)
        page.screenshot(path=str(out/(part+'-failed.jpg')),quality=86,timeout=25000)
        raise
    finally:
        b.close()
        (out/'walk.json').write_text(json.dumps(record,indent=1)+'\n')
