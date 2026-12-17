"""Fresh browsers. Static fixtures stay local. Live checks permit only public reads."""
import json, os, sys, time, traceback, re
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect

if not __debug__:
    raise SystemExit("Checks require assertions")
base, out = map(Path, sys.argv[1:3])
engines = sys.argv[3:] or ['chromium','webkit','firefox']
out.mkdir(mode=0o700)
local = os.getenv('CHECK_LOCAL') == '1'
words=json.loads((Path(__file__).parent/'library.json').read_text())
key_name='caw.reading.public-links.v1'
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
    def post(n,name,body):
        return dict(id=n,name=name,body=body,author=n,board='general',stamp=1797450100000,
                    likes=2,replies=1,shares=1,photos=[])
    posts=[post(61,'nightjar','One copy by the garden gate. Another in the tower. #archive'),
           post(57,'daybreak','What changes hands when a name changes hands?'),
           post(55,'lamp','The original writer stays on the record. 灯り روشنایی')]
    board=[post(60,'nightjar','A second reader found the same history. #Archive')]
    seen=[]
    def route(r):
        req=r.request
        dest=urlparse(req.url)
        if (req.method not in ('GET','HEAD') or dest.scheme!='https' or
            dest.hostname not in ['cawmmunity.codes','cawmmunity.tech']):
            unwanted.append([req.method,dest.hostname])
            return r.abort()
        if 'needle771' in req.url:
            unwanted.append('query left browser')
            return r.abort()
        if dest.path=='/api/flock':
            seen.append(1)
        if not local:
            return r.continue_()
        if dest.path=='/api/flock':
            me=dict(id=99,name='reader') if 'board=' in dest.query else None
            data=list(board if me else posts)
            state=dict(posts=data,profiles=[],me=me,likes=[],signedIn=bool(me))
            if 'post=61' in dest.query:
                state.update(focus=posts[0],posts=board)
            return r.fulfill(json=state)
        f=base/host/(dest.path[1:] or 'index.html')
        if f.is_file() and f.parent==base/host:
            return r.fulfill(path=f)
        return r.fulfill(status=404,body='')
    p.route('**/*',route)
    row.update(errors=errors,blocked=unwanted)
    def shot(label):
        if br.browser_type.name=='chromium' and width in (390,1440,320):
            p.screenshot(quality=86,animations='disabled',path=out/f'{host}-{width}-{label}.jpg')
    def frame():
        p.evaluate('() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))')
    def visible(q):
        return p.locator(q+':visible').first
    def open_site(path):
        res=p.goto('https://'+host+'/'+path,wait_until='domcontentloaded')
        assert res.status==200
        expect(p.locator('#gate')).to_have_attribute('data-ready','true')
        expect(p.locator('#caw-intro')).to_be_hidden(timeout=18000)
        assert p.locator('meta[name=caw-version]').get_attribute('content')==edition
        frame()
    def position(q):
        q.evaluate("(el)=>el.scrollIntoView({block:'center',behavior:'instant'})")
        frame()
    def overflow():
        dim=p.evaluate("""()=>[document.documentElement.scrollWidth,innerWidth,
           [...document.querySelectorAll('.leaf-search, .leaf-bar, .leaf-input, .leaf-list')].filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+2).map(el=>el.className)]""")
        assert dim[0]<=dim[1]+1 and dim[2]==[],dim
    def store():
        return p.evaluate("k=>localStorage.getItem(k)",key_name)
    guide=host.endswith('.codes')
    field=visible('.leaf-query')
    tray=visible('.leaf-tray')
    keep=visible('article.note .leaf-save')
    root=p.locator('html')
    def language(lang):
        p.locator('header .choose-language').click()
        p.locator('#language-sheet [data-pick="'+lang+'"]').click()
        expect(root).to_have_attribute('lang',lang)
        expect(field).to_have_attribute('placeholder',words[lang][1 if guide else 0])
        frame()
    try:
        open_site('' if guide else '#journal')
        expect(field).to_be_visible()
        expect(field).to_have_attribute('placeholder',words['en'][1 if guide else 0])
        position(field)
        initial=len(seen)
        assert store() is None
        overflow()
        field.fill('needle771')
        expect(visible('.leaf-count')).to_have_text(words['en'][6])
        field.press('Escape')
        assert not field.input_value()
        assert 'needle771' not in p.url and not p.evaluate('JSON.stringify(localStorage).includes("needle771")')
        if guide:
            target=p.locator('#verify h2')
            assert '1c72bd6c' in visible('.leaf-audit').get_attribute('href')
            field.fill(target.inner_text().strip())
            expect(visible('.leaf-hit')).to_be_visible()
            position(field)
            shot('topics')
            field.press('Enter')
            expect(target).to_be_focused()
            row['guideJump']=True
        else:
            expect(tray).to_be_visible()
            assert visible('.live-grid').count()==1
            n=p.locator('article.note[data-note]:visible').count()
            row['availablePosts']=n
            if n:
                first=visible('article.note[data-note]')
                first_id=int(first.get_attribute('data-note'))
                if local:
                    field.fill('#ARCHIVE')
                    expect(visible('.leaf-hit')).to_have_count(1)
                    field.fill('روشنایی')
                    expect(visible('.leaf-hit')).to_be_visible()
                field.fill(visible('article.note .by a[href^="#journal/u/"]').get_attribute('href').split('/')[-1])
                expect(visible('.leaf-hit')).to_be_visible()
                field.press('Enter')
                expect(first).to_be_focused()
                if local:
                    field.fill('')
                    position(first)
                    shot('posts')
                keep.click()
                expect(keep).to_have_attribute('aria-pressed','true')
                assert json.loads(store())==[first_id]
                tray.click()
                expect(visible('.leaf-hit')).to_be_visible()
                position(field)
                shot('saved')
                assert len(seen)==initial
                p.reload(wait_until='domcontentloaded')
                expect(tray).to_be_visible()
                expect(keep).to_have_attribute('aria-pressed','true')
                tray.click()
                visible('.leaf-remove').click()
                assert store() is None
                expect(keep).to_have_attribute('aria-pressed','false')
                expect(tray).to_be_focused()
                row['saveAndRemove']=True
                tray.click()
            else:
                tray.click()
                expect(visible('.leaf-count')).to_have_text(words['en'][7])
                position(field)
                shot('empty')
                tray.click()
                assert len(seen)==initial
        for lang in (['ja','fa','ar'] if local else ['ja','fa']):
            language(lang)
            position(field)
            overflow()
            if lang=='fa':shot('persian')
        if local:
            for lang,strings in words.items():
                p.evaluate("lang=>window.cawLanguage.switchTo(lang,false)",lang)
                expect(field).to_have_attribute('placeholder',strings[1 if guide else 0])
                overflow()
            row['languages']=len(words)
            language('en')
            for mode in ['dark','light','art']:
                p.evaluate("mode=>{let e=document.querySelector('#reading-mode');e.value=mode;e.dispatchEvent(new Event('change'))}",mode)
                overflow()
            if not guide:
                # An untrusted storage entry cannot introduce a URL or a saved post.
                p.evaluate("k=>{localStorage.setItem(k,JSON.stringify(['invalid']));window.dispatchEvent(new StorageEvent('storage',{key:k}))}",key_name)
                tray.click()
                expect(visible('.leaf-note')).to_have_text(words['en'][8])
                assert not p.locator('.leaf-line a').count()
                p.evaluate("k=>localStorage.removeItem(k)",key_name)
                tray.click()
                keep.click()
                assert json.loads(store())==[61]
                p.evaluate("location.hash='boards/archive'")
                expect(p.locator('#ink:visible')).to_be_visible()
                field.fill('#archive')
                expect(visible('.leaf-hit')).to_be_visible()
                tray.click()
                expect(visible('.leaf-hit')).to_have_attribute('href','#journal/post/61')
                tray.click()
                draft=visible('#ink')
                draft.fill('A local draft')
                keep.click()
                assert json.loads(store())==[60,61]
                visible('article.note .lf-open').click()
                expect(visible('dialog[open] article.note')).to_be_visible()
                p.keyboard.press('Escape')
                expect(draft).to_have_value('A local draft')
                position(field)
                shot('board')
                overflow()
                row['boardDraftAndFocus']=True
                p.evaluate("location.hash='journal/post/61'")
                expect(visible('.leaf-search')).to_be_visible()
                expect(p.locator('article.note:visible .leaf-save')).to_have_count(2)
                field.fill('@nightjar')
                expect(p.locator('.leaf-hit:visible')).to_have_count(2)
                field.fill('needle771')
                expect(visible('.leaf-count')).to_have_text(words['en'][6])
                row['conversation']=True
            else:
                assert len(seen)==0
        assert not errors and not unwanted, (errors,unwanted)
        row.update(passed=True,searchLocal=True)
    except Exception as e:
        row.update(passed=False,problem=str(e)[:200])
        print(br.browser_type.name,width,traceback.extract_tb(e.__traceback__)[:2],str(e)[:200],flush=True)
        try: shot('issue')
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
                (out/'library.json').write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
        browser.close()
if not report['checks'] or any(not r.get('passed') for r in report['checks']):
    sys.exit(1)
