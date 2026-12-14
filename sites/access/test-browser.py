"""Use an ephemeral worker with real SQL and two fake header identities. Never visit a live account."""
import argparse
import base64
import contextlib
import json
import os
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

here = Path(__file__).resolve().parent
locales = {lang: json.loads((here / 'messages' / (lang+'.json')).read_bytes())['messages'] for lang in ('en', 'ja')}
themes = 'vale dream xubu eileen cipher gilgamesh enkidu shiba hunter punk'.split()
words = '灯りを見つけました。 A <b>moon</b> · #CAW 1,234.56 CAW @amber https://example.com/灯'
caption = '月と木々 · <em>no markup</em>'
bio = '初めまして。月明かりが好きです。'


@contextlib.contextmanager
def service(preview):
    with tempfile.TemporaryDirectory(prefix='caw-access-') as site:
        base = Path(site)
        for name in ['test-host.mjs', 'flock-api.mjs', 'build-worker.mjs']:
            shutil.copy(here.parent / name, base / name)
        shutil.copytree(here.parent / 'drizzle', base / 'drizzle')
        shutil.copytree(preview, base / 'dist')
        with subprocess.Popen(['node', str(base / 'test-host.mjs'), '--serve'], text=True,
                              stdin=subprocess.PIPE, stdout=subprocess.PIPE) as proc:
            try:
                origin = proc.stdout.readline().strip()
                assert re.fullmatch(r'http://127\.0\.0\.1:\d+', origin), origin
                yield origin
            finally:
                proc.stdin.close()
                proc.wait(timeout=12)


# Measure the actual rendered controls, including open dialogs. Keep unknown
# post language and mixed-direction text separate from the interface audit.
audit = r"""() => {
  const visible = el => el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden';
  const problems = [];
  const root = document.documentElement;
  if (root.scrollWidth > innerWidth+1) problems.push('scroll '+root.scrollWidth);
  const box = document.querySelector('dialog[open]') || document;
  for(const el of box.querySelectorAll('button,a[href],input,select,textarea,summary,[data-msg],h1,h2,h3')) {
    if (!visible(el) || el.matches('.skip,.sr-only'))continue;
    const rect=el.getBoundingClientRect();
    const label=el.dataset.msg || el.id || el.outerHTML.slice(0,85);
    const style=getComputedStyle(el);
    if(el.matches('a,button,input,select,textarea,summary') && !(
       el.getAttribute('aria-label')?.trim() || el.textContent.trim() || el.labels?.[0]?.textContent.trim()
       || el.getAttribute('aria-labelledby')?.split(' ').every(s=>document.getElementById(s)?.textContent.trim())
       || el.querySelector('img[alt]:not([alt=""])'))) problems.push('label '+label);
    if(el.matches('button,select,input[type=file]') && Math.min(rect.width,rect.height)<23.95)
      problems.push('small '+label+' '+rect.width+'x'+rect.height);
    if (el.matches('.passage')) {
      const range=document.createRange();
      for(const span of el.querySelectorAll('[data-msg]')){
        range.selectNodeContents(span);
        const box=range.getBoundingClientRect();
        if (box.right>rect.right+1 || box.bottom>rect.bottom+1) problems.push('link text beyond frame');
      }
    }
    if(el.clientWidth && !el.matches('input,textarea,select,.passage') &&
       (el.scrollWidth>el.clientWidth+3 || el.scrollHeight>el.clientHeight+3) &&
       ['hidden','clip'].includes(style.overflow))problems.push('clipped '+label);
    if(el.hasAttribute('data-msg') && !el.textContent.trim())problems.push('empty '+label);
    if(el.matches('button,a,summary') && rect.right>innerWidth+2 && !el.closest('dialog')) problems.push('beyond '+label);
  }
  for(const scene of box.querySelectorAll('.hero,.mast,.reader-banner')) {
    if(!visible(scene))continue;
    const tag=scene.querySelector('h1');
    const image=scene.querySelector('img');
    if(!tag || !image || !visible(image) || root.dataset.reading)continue;
    const text=tag.getBoundingClientRect(), art=image.getBoundingClientRect();
    // Preserve the portrait side of the original stage. The left vignette
    // intentionally sits behind the heading on larger screens.
    if(innerWidth>900 && text.right>innerWidth*.78)problems.push('title over focal area');
    if(innerWidth<=450 && scene.matches('.hero,.mast') && text.top<art.top+art.height*.57)
      problems.push('title too high');
  }
  return problems;
}"""


def fits(page, label):
    findings = page.evaluate(audit)
    assert not findings, (label, page.viewport_size, findings[:8])


def language(page, lang):
    btn = page.locator('header [data-language='+lang+']')
    before = page.evaluate('window.calls')
    btn.click()
    expect(page.locator("html")).to_have_attribute("lang",lang)
    expect(btn).to_have_attribute('aria-pressed','true')
    assert page.evaluate('window.calls') == before, 'network call on language selection'


def shot(page, directory, label, full=False):
    # Playwright injects an inline body {} on WebKit screenshots. Our CSP
    # correctly refuses that. Capture evidence with Chromium only. Run all
    # DOM, layout, worker, network and policy assertions unchanged in WebKit.
    if page.context.browser.browser_type.name == 'webkit':
        return
    name = directory / (label+'.jpg')
    page.screenshot(path=name, type='jpeg', quality=88, caret='initial', full_page=full)


def fixture(browser, base, width, issues, who=None, reduced=True):
    page = browser.new_page(viewport={'width': width, 'height': 858 if width>800 else 820},
                            reduced_motion='reduce' if reduced else 'no-preference',
                            extra_http_headers={'x-test-visitor':who} if who else {})
    page.set_default_timeout(12500)
    page.set_default_navigation_timeout(30000)
    page.on('pageerror', lambda e: issues.append(str(e)+' '+str(e.stack)[:190]))
    def local(route):
        if route.request.url.startswith(base+'/'):
            route.continue_()
        else:
            issues.append('nonlocal request '+route.request.url[:90])
            route.abort()
    page.route('**/*',local)
    page.add_init_script("""
      window.calls=0;
      const originalFetch=window.fetch.bind(window);
      window.fetch=(...args)=>{++window.calls; return originalFetch(...args)};
      addEventListener('securitypolicyviolation',e=>(window.csp??=[]).push([e.violatedDirective,e.blockedURI]));
      Object.defineProperty(window,'ethereum',{get(){throw Error('wallet access in Journal')}});
    """)
    page.goto(base+'/')
    return page


def finish(page, issues):
    assert page.evaluate('window.csp || []') == [], page.evaluate('window.csp')
    assert not issues, issues
    page.close()


def navigate(page, base, path):
    page.goto(base+'/'+path)
    if path in ('#journal/samples','#journal/thread','#journal/receiver-post'):
        page.locator('#journal [data-body]').first.wait_for()
    elif path.startswith('#journal') or path.startswith('#boards/'):
        page.locator('.commons:visible .flock-message,.commons:visible [role=alert]').first.wait_for(state='attached')
    page.wait_for_timeout(65)


def messages(page, lang):
    # Also catches values updated by the wrong locale after asynchronous loads.
    actual=page.evaluate("""()=>[...document.querySelectorAll('[data-msg]')]
        .filter(x=>x.getClientRects().length && !x.dataset.values?.includes(':')).map(x=>[x.dataset.msg,x.textContent])""")
    assert actual
    for key, value in actual:
        assert value==locales[lang][key], (key,value,lang)


def guest(browser, origin, width, out):
    issues=[]
    page=fixture(browser,origin,width,issues)
    for lang in ('en','ja'):
        language(page,lang)
        page.reload()
        expect(page.locator('html')).to_have_attribute('lang',lang)
        expect(page.locator('dialog[open]')).to_have_count(0)
        assert page.evaluate('window.calls')==0
        for key,path in [('home',''),('first','#welcome'),('journal','#journal'),('boards','#boards'),
                         ('general','#journal/general'),('exit','#privacy'),('fees','#explore'),('private','#boards/messages')]:
            navigate(page,origin,path)
            if key in ('journal','general','private'):
                expect(page.locator('[data-msg="feed.signIn"]')).to_be_visible()
                expect(page.locator('#ink,[data-act=like],[data-act=follow]')).to_have_count(0)
            if key=='private':
                expect(page.locator('#public-warning')).to_have_text(locales[lang]['post.warning'])
            if key=='fees':
                expect(page.locator('#total')).to_have_text('7,000')
                page.locator('[name=follow]').check()
                expect(page.locator('#total')).to_have_text('37,000')
                language(page, 'ja' if lang=='en' else 'en')
                expect(page.locator('[name=follow]')).to_be_checked()
                expect(page.locator('#total')).to_have_text('37,000')
                language(page,lang)
                page.locator('[name=follow]').uncheck()
                page.locator('#explore').scroll_into_view_if_needed()
            fits(page,key)
            messages(page,lang)
            if width in (375,1280):
                shot(page,out,f'{lang}-{width}-{key}')
            if key=='boards':
                page.locator('#board-search').fill('ささやき')
                expect(page.locator('.reader-index a:visible')).to_have_count(1)
                language(page,'en' if lang=='ja' else 'ja')
                expect(page.locator('#board-search')).to_have_value('ささやき')
                expect(page.locator('.reader-index a:visible')).to_have_count(1)
                language(page,lang)
                page.locator('.reader-index [data-topic=messages]').click()
                expect(page.locator('#public-warning')).to_be_visible()
        # Only the bundled public examples have paired text. Never switch
        # a live post, quoted receipt or proof to another language.
        navigate(page,origin,'#journal/samples')
        cards=page.locator('#journal .parallel-reading')
        expect(cards).to_have_count(4)
        first=page.locator('[data-body="seed-post"]')
        before=first.text_content()
        assert 'synthetic balances only' in before
        assert cards.first.get_attribute('open') is None
        calls=page.evaluate('window.calls')
        cards.first.locator('summary').click()
        expect(cards.first.locator('p:lang(ja)')).to_contain_text('架空')
        language(page,'ja' if lang=='en' else 'en')
        assert first.is_visible() and first.text_content()==before
        assert cards.first.locator('p').is_visible()
        language(page,lang)
        fits(page,'sample')
        if lang=='ja' and width in (375,1280):
            first.evaluate("el=>el.scrollIntoView({block:'start'})")
            shot(page,out,f'{lang}-{width}-parallel')
        cards.first.locator('summary').click()
        expect(cards.first.locator('p')).to_be_hidden()
        assert calls==page.evaluate('window.calls')
        navigate(page,origin,'#journal/thread')
        expect(cards).to_have_count(3)
        navigate(page,origin,'#journal/receiver-post')
        expect(cards).to_have_count(0)
        expect(page.locator('[data-body="receiver-post"]')).to_have_text('post before branch replacement')
        expect(page.locator('.reader-record').first).to_contain_text('2,000')
        fits(page,'proof')
        page.locator('header .switch').click()
        expect(page.locator('.mast')).to_be_visible()
        expect(page.locator('html')).to_have_attribute('lang',lang)
        fits(page,'guide')
        messages(page,lang)
        if width in (375,1280):
            shot(page,out,f'{lang}-{width}-guide')
        page.locator('.mast [href="#words"]').click()
        expect(page.locator('dt')).to_have_count(26)
        expect(page.locator('#words dd').first).to_be_visible()
        fits(page,'glossary')
        page.locator('header .switch').click()
        expect(page.locator('.hero')).to_be_visible()
        expect(page.locator('html')).to_have_attribute('lang',lang)
        assert not issues,issues
    # Fail safely with the Journal unavailable, including unknown response text.
    page.route('**/api/flock?*',lambda route:route.fulfill(status=503,content_type='application/json',
        body='{"error":"PRIVATE SERVICE DETAIL"}'))
    page.goto(origin+'/#journal')
    expect(page.locator('[data-msg="feed.offline"]')).to_be_visible()
    assert 'PRIVATE SERVICE DETAIL' not in page.locator('body').inner_text()
    language(page,'en')
    expect(page.locator('[data-msg="feed.offline"]')).to_have_text(locales['en']['feed.offline'])
    finish(page,issues)

def submit(page, control, action):
    with page.expect_response(lambda r: r.request.method=='POST' and
                               urlsplit(r.url).path=='/api/flock') as waiter:
        control.click()
    response=waiter.value
    assert response.ok, (action,response.status)
    payload=response.request.post_data_json
    assert payload['action']==action
    assert 'locale' not in payload and 'language' not in payload
    return payload


def member(browser, origin, width, out):
    issues=[]
    people={}
    for user in ['amber','indigo']:
        page=fixture(browser,origin,width,issues,user)
        people[user]=page
        language(page,'ja')
        navigate(page,origin,'#journal/profile')
        page.locator('#pen-name').fill(user)
        page.locator('#bio').fill(bio)
        if user=='amber':
            page.locator('#portrait-file').set_input_files(here.parent / 'dist/cawmmunity.tech/tech-hunter.webp')
            expect(page.locator('#portrait-preview img[src^="data:image/jpeg"]')).to_be_visible()
        language(page,'en')
        expect(page.locator('#bio')).to_have_value(bio)
        language(page,'ja')
        fits(page,'create profile')
        submit(page,page.locator('[data-act=profile]'),'profile')
        expect(page.locator('.person h2')).to_have_text('@'+user)
        expect(page.locator('.person p')).to_have_text(bio)
    amber,indigo=people.values()
    navigate(amber,origin,'#journal/general')
    amber.locator('#ink').fill(words)
    amber.locator('#photo-files').set_input_files({'name':'broken.png','mimeType':'image/png','buffer':b'broken'})
    expect(amber.locator('.image-status')).to_have_text(re.compile('[ぁ-んァ-ン一-龯]'))
    amber.locator('#photo-files').set_input_files(here.parent / 'dist/cawmmunity.tech/tech-vale.webp')
    cap=amber.locator('[data-caption="0"]')
    cap.fill(caption)
    amber.locator('#ink').evaluate('e=>e.setSelectionRange(2,7)')
    for lang in ['en','ja']:
        language(amber,lang)
        expect(cap).to_have_value(caption)
        expect(amber.locator('#ink')).to_have_value(words)
        assert amber.locator('#ink').evaluate('e=>[e.selectionStart,e.selectionEnd]')==[2,7]
        fits(amber,'composer')
        messages(amber,lang)
        if width in (375,1280):
            amber.locator('#ink').evaluate("e=>e.scrollIntoView({block:'center'})")
            shot(amber,out,f'{lang}-{width}-composer')
    posted=submit(amber,amber.locator('[data-act=publish]'),'publish')
    assert posted['body']==words and posted['photos'][0]['alt']==caption
    expect(amber.locator('article p[translate=no]').first).to_have_text(words)
    navigate(indigo,origin,'#journal/general')
    original=indigo.locator('article').filter(has_text=words).first
    for lang in ['en','ja']:
        language(indigo,lang)
        expect(original.locator('p[translate=no]')).to_have_text(words)
        expect(original.locator('.note-photos img')).to_have_attribute('alt',caption)
        expect(original.locator('p b,.note-photos em')).to_have_count(0)
        fits(indigo,'original post')
        messages(indigo,lang)
        if width in (375,1280):
            original.evaluate("e=>e.scrollIntoView({block:'center'})")
            shot(indigo,out,f'{lang}-{width}-post')
    stored=original.locator('.note-photos img').first.get_attribute('src')
    assert urlsplit(stored).path.startswith('/api/')
    original_bytes=indigo.request.get(origin+stored).body()
    assert original_bytes.startswith(b'\xff\xd8') and original_bytes.endswith(b'\xff\xd9')
    original.locator('[data-act=enlarge]').first.click()
    expect(indigo.locator('dialog.photo-viewer img')).to_have_attribute('alt',caption)
    indigo.keyboard.press('Escape')
    for action in ['like','recaw']:
        selector='[data-act='+action+']'
        submit(indigo,original.locator(selector),action)
        expect(original.locator(selector)).to_have_attribute('aria-pressed','true')
    # The feed and thread have separate drafts. On a fragment change the
    # feed's textarea can still exist until the thread response arrives.
    opening=original.locator('a[href^="#journal/post/"]').first
    thread=opening.get_attribute('href')
    draft='下書き・まだ公開しない'
    indigo.locator('#ink').fill(draft)
    opening.click()
    expect(indigo).to_have_url(re.compile(re.escape(thread)+'$'))
    button=indigo.locator('[data-act=publish][data-msg="post.reply"]')
    expect(button).to_be_visible()
    expect(indigo.locator('#ink')).to_have_value('')
    reply='この投稿は公開されています。'
    indigo.locator('#ink').fill(reply)
    language(indigo,'en')
    expect(indigo.locator('#ink')).to_have_value(reply)
    language(indigo,'ja')
    expect(button).to_be_enabled()
    packet=submit(indigo,button,'publish')
    assert packet['body']==reply and packet['parent']==int(thread.rsplit('/',1)[1])
    expect(indigo.locator('article').filter(has_text=reply)).to_be_visible()
    navigate(indigo,origin,'#journal/general')
    expect(indigo.locator('[data-msg="post.publish"]')).to_be_visible()
    expect(indigo.locator('#ink')).to_have_value(draft)
    expect(indigo.locator('article').filter(has_text=draft)).to_have_count(0)
    navigate(indigo,origin,'#journal/u/amber')
    submit(indigo,indigo.locator('.person [data-act=follow]'),'follow')
    expect(indigo.locator('.person [data-act=follow]')).to_have_attribute('aria-pressed','true')
    navigate(amber,origin,'#boards/messages')
    expect(amber.locator('#public-warning')).to_have_text(locales['ja']['post.warning'])
    expect(amber.locator('#ink')).to_have_attribute('aria-describedby',re.compile('public-warning'))
    navigate(amber,origin,'#journal/profile')
    with amber.expect_download() as event:
        amber.locator('[data-act=export]').click()
    record=json.loads(event.value.path().read_bytes())
    assert record['profile']['name']=='amber' and record['profile']['portrait']
    assert record['posts'][-1]['body']==words and record['posts'][-1]['photo_labels'][0]==caption
    assert record['posts'][-1]['photos']==[base64.b64encode(original_bytes).decode('ascii')]
    amber.locator('.exit > summary').click()
    amber.locator('#confirm-name').fill('notamber')
    amber.locator('[data-act=erase]').click()
    expect(amber.locator('.flock-message')).to_have_text(locales['ja']['error.confirm'])
    amber.locator('#confirm-name').fill('amber')
    for lang in ('en','ja'):
        language(amber,lang)
        expect(amber.locator('#confirm-name')).to_have_value('amber')
        expect(amber.locator('.exit [data-msg="profile.loss"]')).to_have_text(locales[lang]['profile.loss'])
        expect(amber.locator('.flock-message')).to_have_text(locales[lang]['error.confirm'])
        expect(amber.locator('a[href^="/signout-with-chatgpt"]')).to_have_count(1)
        fits(amber,'delete')
        if width in (375,1280):
            amber.locator('.exit').evaluate("e=>e.scrollIntoView({block:'center'})")
            shot(amber,out,f'{lang}-{width}-delete')
    prompts=[]
    def approve(dialog):
        prompts.append(dialog.message)
        dialog.accept()
    amber.once('dialog',approve)
    submit(amber,amber.locator('[data-act=erase]'),'erase')
    assert prompts==[locales['ja']['profile.confirm'].replace('{name}','amber')]
    expect(amber.locator('.flock-message')).to_have_text(locales['ja']['profile.deleted'])
    expect(amber.locator('#pen-name')).to_have_value('')
    navigate(indigo,origin,'#journal/general')
    expect(indigo.locator('article').filter(has_text=words)).to_have_count(0)
    for page in people.values():
        finish(page,issues)


def art(browser, origin, width, out):
    issues=[]
    page=fixture(browser,origin,width,issues)
    language(page,'ja')
    for theme in themes:
        for entry in ('','codes.html'):
            page.goto(origin+'/'+entry+'?theme='+theme+('&sigil=5' if theme=='hunter' else ''))
            expect(page.locator('html')).to_have_attribute('data-theme',theme)
            page.wait_for_function("document.querySelector('[data-scene-art]').naturalWidth>0")
            fits(page,'illustration '+theme)
            expect(page.locator('[data-scene-art]')).to_have_attribute('alt',re.compile('[ぁ-んァ-ン一-龯]'))
            if not entry:
                navigate(page,origin,'?theme='+theme+('&sigil=5' if theme=='hunter' else '')+'#boards')
                expect(page.locator('.reader-banner img')).to_have_attribute('data-scene-preset',theme)
                fits(page,'board '+theme)
    page.goto(origin+'/#boards')
    links=page.locator('a[data-topic]').evaluate_all('els=>els.map(a=>a.hash)')
    assert len(set(links))==len(links)>=29,links
    for path in links:
        navigate(page,origin,path)
        expect(page.locator('.reader:visible .guest')).to_be_visible()
        fits(page,path)
        messages(page,'ja')
    page.locator('#theme-toggle').click()
    page.locator('.customize summary').click()
    page.locator('#design-name').fill('月光の庭')
    fits(page,'theme controls')
    page.locator('#design-save').click()
    expect(page.locator('#theme-toggle')).to_have_attribute('aria-label',re.compile('月光の庭'))
    navigate(page,origin,'#welcome')
    for view in ('light','dark','art'):
        page.locator('#reading-mode').select_option(view)
        language(page,'en')
        expect(page.locator('#reading-mode')).to_have_value(view)
        language(page,'ja')
        fits(page,view)
    finish(page,issues)


def decisions(browser,origin,width,out):
    issues=[]
    page=fixture(browser,origin,width,issues)
    language(page,'ja')
    navigate(page,origin,'#explore')
    page.locator('#explore [data-msg="decision.link"]').click()
    expect(page.locator('article:visible')).to_have_id('q05')
    expect(page.locator('html')).to_have_attribute('lang','ja')
    assert page.evaluate('window.calls')==0
    pinned=page.locator('blockquote,code,.note').all_text_contents()
    assert len(pinned)>36
    for num in range(1,15):
        code=f'q{num:02d}'
        if width<=820:
            page.locator('#choose select').select_option(code)
        else:
            page.locator('#index a[href="#'+code+'"]').click()
        item=page.locator('article:visible')
        expect(item).to_have_id(code)
        expect(item.locator('.tag')).to_contain_text('未決定')
        expect(item.locator('h2')).to_have_text(locales['ja']['decision.'+code+'-title'])
        if num in (1,2,5,6):
            select=item.locator('.compare select')
            select.select_option(index=1)
            before=item.locator('[data-rate],[data-amount],code').all_text_contents()
            assert before
            language(page,'en')
            assert item.locator('[data-rate],[data-amount],code').all_text_contents()==before
            assert page.locator('blockquote,code,.note').all_text_contents()==pinned
            language(page,'ja')
            assert item.locator('[data-rate],[data-amount],code').all_text_contents()==before
            if num==5:assert before==['10,000','10,000','8,000','2,000','2,000'],before
            if num==6:assert before==['20,000','20,000','10,000','10,000','10,000'],before
        fits(page,code)
        messages(page,'ja')
        if num in (5,10,11) and width in (375,1280):
            item.evaluate("e=>e.scrollIntoView({block:'start'})")
            shot(page,out,f'ja-{width}-{code}')
        for detail in item.locator('details > summary').all():
            detail.click()
        fits(page,code+' with original sources')
    page.locator('.language a').click()
    expect(page.locator('.mast')).to_be_visible()
    expect(page.locator('html')).to_have_attribute('lang','ja')
    finish(page,issues)


def motion(browser,origin,width,out):
    issues=[]
    page=fixture(browser,origin,width,issues)
    language(page,'ja')
    page.add_init_script("""{
      localStorage.setItem('caw-intro-muted','1');
      window.phases=[];
      new MutationObserver(()=>{const s=document.querySelector('#caw-intro')?.dataset.phase;
      if(s&&!phases.includes(s))phases.push(s)}).observe(document,{subtree:true,attributes:true,attributeFilter:['data-phase']});
    }""")
    page.emulate_media(reduced_motion='no-preference')
    page.goto(origin+'/?theme=vale')
    expect(page.locator('#caw-intro')).to_be_visible()
    expect(page.locator('#skip-intro')).to_have_text(locales['ja']['theme.skip'])
    expect(page.locator('#caw-intro')).to_be_hidden(timeout=9000)
    assert page.evaluate('window.phases')==['flock','digital','stone','smoke'],page.evaluate('window.phases')
    sky=page.locator('.motion-sky')
    expect(sky).to_be_visible()
    html=page.locator('html')
    expect(html).to_have_attribute('data-veil','subtle' if width<=720 else 'full')
    page.locator('.motion-toggle').click()
    expect(html).to_have_attribute('data-motion-paused','')
    expect(page.locator('.motion-toggle')).to_have_attribute('aria-label',locales['ja']['theme.resume'])
    language(page,'en')
    expect(page.locator('.motion-toggle')).to_have_attribute('aria-label',locales['en']['theme.resume'])
    page.locator('.motion-toggle').click()
    page.locator('#theme-toggle').click()
    page.locator('[data-veil-choice="motion"]').select_option('off')
    page.keyboard.press('Escape')
    expect(html).to_have_attribute('data-veil','off')
    page.reload()
    expect(page.locator('#caw-intro')).to_be_hidden()
    expect(html).to_have_attribute('data-veil','off')
    page.emulate_media(reduced_motion='reduce')
    page.reload()
    expect(page.locator('#caw-intro')).to_be_hidden()
    expect(html).to_have_attribute('data-veil','off')
    page.locator('#theme-toggle').click()
    expect(page.locator('[data-veil-choice="motion"]')).to_have_value('off')
    page.locator('[data-veil-choice="motion"]').select_option('full')
    expect(html).to_have_attribute('data-veil','off')
    page.keyboard.press('Escape')
    finish(page,issues)


def blocked_storage(browser,origin,width,out):
    issues=[]
    page=fixture(browser,origin,width,issues)
    page.add_init_script("""{
        Storage.prototype.getItem=Storage.prototype.setItem=()=>{throw new Error('disabled')};
    }""")
    page.goto(origin+'/')
    language(page,'ja')
    page.locator('header .switch').click()
    expect(page.locator('.mast')).to_be_visible()
    expect(page.locator('html')).to_have_attribute('lang','ja')
    page.locator('[data-msg="decision.link"]').click()
    expect(page.locator('article:visible')).to_have_id('q01')
    expect(page.locator('html')).to_have_attribute('lang','ja')
    language(page,'en')
    finish(page,issues)


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('preview',type=Path)
    parser.add_argument('out',type=Path)
    parser.add_argument('engine',choices=('webkit','chromium'))
    parser.add_argument('--widths',type=int,nargs='+',default=[320,375,820,1280])
    parser.add_argument('--cases',nargs='+',default=['guest','member','art','decisions','motion','storage'])
    args=parser.parse_args()
    if not __debug__:
        raise SystemExit('Assertions required')
    args.out.mkdir(parents=True,exist_ok=False)
    with sync_playwright() as pw:
        b=getattr(pw,args.engine).launch(executable_path=os.getenv('CAW_WEBKIT_BIN') if args.engine=='webkit' else None)
        try:
            print(args.engine,b.version,flush=True)
            for width in args.widths:
                with service(args.preview) as origin:
                    for case in args.cases:
                        if case=='guest':
                            guest(b,origin,width,args.out)
                        elif case=='member':
                            member(b,origin,width,args.out)
                        elif case=='art':
                            art(b,origin,width,args.out)
                        elif case=='decisions':
                            decisions(b,origin,width,args.out)
                        elif case=='motion':
                            motion(b,origin,width,args.out)
                        elif case=='storage':
                            blocked_storage(b,origin,width,args.out)
                        else:
                            raise ValueError(case)
                        print('PASS_WITHIN_SCOPE',case,width,flush=True)
        except Exception:
            for ctx in b.contexts:
                for page in ctx.pages:
                    if page.is_closed():
                        continue
                    print("Failed at",page.url,flush=True)
                    with contextlib.suppress(Exception):
                        print('Failed at',page.url, page.locator('body').inner_text(timeout=1200)[:270],flush=True)
                        shot(page,args.out,'failed-'+str(len(list(args.out.glob('failed*.jpg')))))
            raise
        finally:
            b.close()


if __name__=='__main__':
    main()
