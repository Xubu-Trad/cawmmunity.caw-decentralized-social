"""Fresh browser contexts against the disposable loopback worker, never live accounts."""
import json,os,sys,time,re
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

origin=os.environ['TEST_URL']
assert re.fullmatch(r'http://127\.0\.0\.1:[0-9]+',origin)
import base64,hashlib
samples=Path(sys.argv[2])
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
def archive_id(data):
    return 'b'+base64.b32encode(bytes.fromhex('01551220')+hashlib.sha256(data).digest()).decode().rstrip('=').lower()
def check_engine(browser,engine,w,h,result):
    errors=[];foreign=[];pinned={};requests=[]
    def tap(route):
        req=route.request
        link=urlparse(req.url)
        if link.netloc==urlparse(origin).netloc:
            if link.path.startswith('/api/photo/'):
                requests.append(link.path)
            return route.continue_()
        if link.scheme=='blob' and link.path.startswith(origin+'/'):
            return route.continue_()
        if link.netloc!='ipfs.io':print('unexpected request',link.scheme,link.netloc)
        foreign.append(link.netloc)
        if link.netloc=='ipfs.io' and link.path.split('/')[-1] in pinned:
            assert link.query=='format=raw'
            assert 'referer' not in req.headers and 'cookie' not in req.headers
            return route.fulfill(content_type='application/vnd.ipld.raw',body=pinned[link.path.split('/')[-1]],headers={'Access-Control-Allow-Origin':'*'})
        return route.abort()
    def window():
        context=browser.new_context(viewport={'width':w,'height':h},locale='en-US',has_touch=w<1050,
            reduced_motion='reduce',service_workers='block',**({'is_mobile':True} if w<1050 and engine!='firefox' else {}))
        context.route('**/*',tap)
        page=context.new_page()
        page.set_default_timeout(30000)
        page.set_default_navigation_timeout(60000)
        page.on('pageerror',lambda err: (print('script',str(err)[:170],str(err.stack)[:210]),errors.append(str(err)[:140])))
        page.on('response',lambda r:print('status',r.status,urlparse(r.url).path) if r.status>=400 else None)
        return page
    def fits(page):
        return page.evaluate('''()=>[document.documentElement,...document.querySelectorAll('dialog[open],dialog[open] .lf-viewport')].every(x=>x.scrollWidth<=x.clientWidth+1)''')
    def write(page):
        page.locator('#ink').wait_for(state='attached')
        if not page.locator('#ink').is_visible():
            page.locator('.lf-expand-desk').first.click()
        page.locator('#ink').wait_for()
    def post(page):
        with page.expect_response(lambda r:r.request.method=='POST' and '/api/' in r.url) as sent:
            page.locator('[data-act=publish]').click()
        resp=sent.value
        assert resp.ok,(resp.status,resp.text()[:120])
        page.locator('dialog.lf-surface[open]').wait_for(state='hidden')
    def attach(page,files):
        tray=page.locator('#attached-photos .photo-draft')
        n=tray.count()
        for i,f in enumerate(files):
            page.locator('#photo-files').set_input_files(str(samples/f))
            page.wait_for_function("n=>document.querySelectorAll('#attached-photos .photo-draft').length>n || (document.querySelector('.image-status')?.textContent||'').includes('Check')",arg=n+i)
            if tray.count()!=n+i+1:raise Exception(f,page.locator('.image-status').text_content())
        return tray
    def ready(locator,kind):
        locator.locator('button.media-load').click()
        el=locator.locator(kind)
        el.wait_for(state='attached')
        return el
    a=window();login(a,'nightferry')
    a.goto(origin+'/#journal')
    write(a)
    ink=a.locator('#ink')
    title='Notes from the reed beds · '+engine
    body=title+'\nThe **last ferry** leaves at _dusk_. 🌙 @inkstone #夜舟 #River\nhttps://example.org/maps/moon?season=fall\n> We heard the lantern before we saw it.'
    ink.fill(body)
    check('Public editor has native formatting tools',a.locator('.lf-surface .folio-markup button').count()>=7)
    press=a.locator('.lf-surface .folio-emoji')
    shelf=a.locator('.lf-surface .folio-tray')
    check('Emoji shelf hidden until requested',not shelf.is_visible())
    ink.evaluate("el=>el.setSelectionRange(el.value.length,el.value.length)")
    press.click()
    shelf.get_by_role("button",name='🏮').click()
    check('Insert a symbol at the cursor and return to writing',ink.input_value()==body+'🏮' and not shelf.is_visible())
    ink.fill(body)
    tray=attach(a,['tower.jpg','mist.gif','bells.wav','sea.mp4'])
    check('Four mixed files prepared, fifth disabled',tray.count()==4 and a.locator('[data-act=attach]').is_disabled())
    for i,note in enumerate(['Lantern test still','Eight frames per second','Low bell over water','Lift at the upper lock']):
        a.locator(f'input[data-caption="{i}"]').fill(note)
    check('No automatic media playback on attach',a.locator('#attached-photos audio,#attached-photos video').count()==0)
    check('Composer fits inside window',fits(a))
    a.keyboard.press('Escape')
    a.locator('dialog.lf-surface[open]').wait_for(state='hidden')
    write(a)
    check('Text and media draft restored',tray.count()==4 and ink.input_value()==body and a.locator('input[data-caption="2"]').input_value()=='Low bell over water')
    ink.scroll_into_view_if_needed()
    record('composer',a)
    a.locator('.lf-review').click()
    a.locator('.lf-preview').first.wait_for()
    check('Formatted preview with no live links',a.locator('.lf-preview .folio-quote').count() and not a.locator('.lf-preview a').count())
    a.locator('.lf-edit').click()
    sound=ready(tray.nth(2),'audio')
    check('Audio controls, paused and no autoplay',sound.evaluate("el=>el.controls && el.paused && !el.autoplay"))
    check('No external author requests',not foreign)
    stop_button=tray.nth(2).locator('.media-stop')
    stop_button.click()
    check('Closing player releases media',tray.nth(2).locator('audio').count()==0)
    post(a)
    row=a.locator('.note').filter(has_text=title).first
    row.wait_for()
    idx=int(row.get_attribute('data-note'))
    check('Published in a single note',row.locator('details.media-proof').count()==4)
    record('published',a)
    print('published',idx)
    b=window();requests.clear()
    b.goto(origin+'/#journal')
    guest(b)
    public=b.locator(f'.note[data-note="{idx}"]')
    public.wait_for()
    check('Signed-out reader sees text, title and one gallery image',public.locator('.ink-title').count() and public.locator('.note-photos img').count()==1)
    check('Bold, italic, two tags, mention and quote',all(public.locator(q).count() for q in ['.note-copy strong','em','.folio-mention','.folio-quote']) and public.locator('.folio-tag').count()==2)
    check('HTTPS preview is local and inert until opened',public.locator('a.folio-link').count()==1 and not foreign)
    check('No clips fetched for listing or authentication required',not any(q.endswith(('/1','/2','/3')) for q in requests))
    check('No user-specific control on second context',not public.locator('[data-act=remove],[data-act=like],[data-act=quote]').count())
    public.scroll_into_view_if_needed()
    proof=public.locator('.media-proof code')
    blobs={}
    for slot,kind in enumerate(['jpg','gif','wav','mp4']):
        path=f'/api/photo/{idx}/{slot}'
        raw=b.request.get(origin+path)
        assert raw.ok
        data=raw.body()
        cid=archive_id(data)
        name='ipfs://'+cid+'#'+kind
        check('Raw file, type and displayed CID match independently for '+kind,proof.nth(slot).text_content()==name and b'unpublished note' not in data and raw.headers['content-type']==('image/jpeg' if not slot else 'application/octet-stream'))
        blobs[kind]=(data,cid,name)
    check('Gallery retains captions',public.locator('.note-photos img').get_attribute('alt')=='Lantern test still' and 'Low bell over water' in public.inner_text())
    public.locator('[data-act=enlarge]').click()
    b.locator('.photo-viewer').wait_for()
    check('Image opens without opening reading dialog',not b.locator('dialog.lf-surface[open]').count())
    b.keyboard.press('Escape')
    b.locator('.photo-viewer').wait_for(state='hidden')
    def playable(page,note,kind,element,play=True):
        card=note.locator('.folio-media[data-kind="'+kind+'"]').first
        handle=ready(card,element)
        if element=='img':
            page.wait_for_function('el=>el.complete && el.naturalWidth>0',arg=handle.element_handle())
            check('Decoded image from verified '+kind,handle.evaluate('el=>el.naturalWidth')>0)
        else:
            page.wait_for_function('el=>el.readyState>0 || el.error',arg=handle.element_handle())
            ok=handle.evaluate('el=>[el.readyState,el.paused,el.autoplay,el.duration,el.error?.code,el.controls]')
            assert ok[0]>0 and ok[4] is None,(kind,ok)
            check('Native '+element+' duration, controls and idle state',ok[1] and not ok[2] and 1.1<ok[3]<2.4 and ok[5])
            if play:
                handle.evaluate("async el=>{el.muted=true;await el.play()}")
                page.wait_for_function('el=>el.currentTime>0',arg=handle.element_handle())
                handle.evaluate('el=>el.pause()')
                check('Manual '+element+' playback advances muted',handle.evaluate('el=>el.currentTime>0'))
        return card
    for kind,element in [('gif','img'),('wav','audio'),('mp4','video')]:
        card=playable(b,public,kind,element)
        check(kind+' controls live outside the reading dialog and fit',not b.locator('dialog.lf-surface[open]').count() and fits(b))
        card.locator('.media-stop').click()
        check('Player and download removed for '+kind,not card.locator('.media-content>*').count() and not card.locator('.media-save[href]').count())
    public.locator('.lf-open').click()
    b.locator('dialog.lf-surface[open]').wait_for()
    card=playable(b,public,'wav','audio',False)
    card.scroll_into_view_if_needed()
    record('reader',b)
    b.locator('.lf-close').first.click()
    check('Expanded audio closes with the note',not public.locator('audio').count() and not b.locator('dialog.lf-surface[open]').count())
    check('No outside services contacted for site media',not foreign)
    b.close()
    a.bring_to_front()
    row.locator('.reply-link').click()
    a.wait_for_url('**/#journal/post/'+str(idx))
    a.locator('.note[data-note="'+str(idx)+'"] .reply-link').first.wait_for()
    write(a)
    ink.fill('The bell carries past the bridge. #sound')
    attach(a,['music.mp3','tower.jpg','tower.jpg'])
    check('Music converted to short mono clip on reply',a.locator('#attached-photos [data-kind=wav]').count()==1)
    post(a)
    reply=a.locator('.note').filter(has_text='The bell carries past the bridge.').first
    reply.wait_for()
    check('Reply and two-image gallery attached to the right post',reply.get_attribute('data-parent')==str(idx) and reply.locator('.note-photos img').count()==2 and reply.locator('.folio-media[data-kind=wav]').count()==1)
    reply.locator('[data-act=quote]').click()
    ink.wait_for()
    check('Quote opens with author, reply link and excerpt','> @nightferry' in ink.input_value() and '#journal/post/'+reply.get_attribute('data-note') in ink.input_value() and 'The bell carries' in ink.input_value())
    ink.press('End')
    ink.press('Enter')
    ink.press_sequentially('I saved a second copy.')
    data,cid,reference=blobs['gif']
    ink.fill(ink.input_value()+'\n'+reference)
    post(a)
    mention=a.locator('.note').filter(has_text='I saved a second copy.').first
    mention.wait_for()
    check('Citation links to original post and CID stays idle',mention.locator('.folio-quote a[href^="#journal/post/"]').count()==1 and not foreign)
    remote=mention.locator('.folio-media[data-kind=gif]').first
    check('Remote privacy choice and offline alternative',remote.locator('.media-privacy').is_visible() and remote.locator('button.media-file').is_visible())
    remote.locator('input[type=file]').set_input_files(str(samples/'tower.jpg'))
    remote.locator('.media-alert[data-msg="watch.unavailable"]').wait_for()
    check('Different file is rejected locally',not remote.locator('.media-content>*').count() and not foreign)
    remote.locator('input[type=file]').set_input_files({'name':'spare.gif','mimeType':'image/gif','buffer':data})
    remote.locator('.media-content img').wait_for()
    check('Matching offline copy opens without a gateway',not foreign)
    remote.locator('.media-stop').click()
    pinned[cid]=data
    card=playable(a,mention,'gif','img')
    check('Explicit request to simulated IPFS gateway only once',foreign==['ipfs.io'])
    card.locator('.media-stop').click()
    check('Collection fits after replies',fits(a))
    a.goto(origin+'/#boards/messages')
    write(a)
    check('Whispers warns about public visibility',a.locator('#desk-warning').is_visible())
    ink.fill('A public postcard to the lantern keeper.')
    attach(a,['cloud.mp4'])
    post(a)
    board=a.locator('.note').filter(has_text='A public postcard to the lantern keeper.').first
    board.wait_for()
    check('Whispers public MP4 attachment',board.locator('.folio-media[data-kind=mp4]').count()==1)
    c=window()
    login(c,'willowink')
    c.goto(origin+'/#journal/post/'+str(idx))
    root=c.locator('.note[data-note="'+str(idx)+'"]').first
    root.wait_for()
    check('A different local reader can answer but not edit the author',not root.locator('[data-act=remove]').count() and root.locator('[data-act=quote]').count())
    for action in ['recaw','like']:
        root.locator('[data-act='+action+']').click()
        root.locator('[data-act='+action+'][aria-pressed=true]').wait_for()
        check('Another local user can '+action,root.locator('.media-proof').count()==4)
    c.goto(origin+'/#journal/u/nightferry')
    root.wait_for()
    check('Media preserved in author archive',root.locator('.media-proof').count()==4)
    check('No page crashes, third-party loads or overflow',not errors and fits(c) and foreign==['ipfs.io'])
    c.context.close()
    a.context.close()
report={'environment':'Isolated loopback. Fictional identities. In-memory SQLite. No external account access.','physical':False,'tests':[]}
with sync_playwright() as p:
    for engine in (sys.argv[3:] or ['chromium','webkit','firefox']):
        width,height={'chromium':(1440,900),'webkit':(390,844),'firefox':(820,1180)}[engine]
        br=getattr(p,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
        tests=[]
        result={'browser':engine,'version':br.version,'width':width,'height':height,'checks':tests,'ok':False}
        report['tests'].append(result)
        try:
            check_engine(br,engine,width,height,result)
            result['ok']=True
        except BaseException:
            if br.contexts and br.contexts[0].pages:
                pg=br.contexts[0].pages[0]
                print('at',pg.url,pg.locator('body').inner_text()[-500:])
                record('last',pg)
            raise
        finally:
            br.close()
            print(engine,len(tests),tests[-1:] if not result['ok'] else 'PASS',flush=True)
            (out/'media-browsers.json').write_text(json.dumps(report,indent=2)+'\n')
