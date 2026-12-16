"""Release behavior checks. The test gateway uses process-local data only."""
from lab import main, go, inspect, capture, center, expect
import json
from playwright.sync_api import TimeoutError as PlaywrightTimeoutError

def suite(page, out, row, lab):
    w = row['width']
    dialog=page.locator('dialog.lf-surface')
    f=lambda s:dialog.locator(s)
    inspect_page=lambda:inspect(page)
    def snap(name):
        capture(page,out,name,row)
        m=row['checks'][name]
        if m['dialog']:
            if m['dialog']['border']!='rgb(57, 255, 119)':raise ValueError(str(m))
            assert m['dialog']['animation']=='none' and 'blur' in m['blur']
            if name=='expanded' and w==1440:
                assert abs(m['dialog']['w']-786)<1
                assert abs(m['card']['w']-720)<1
                assert abs(m['card']['h']-128)<12
    def launch(trigger):
        center(trigger)
        trigger.focus()
        y=page.evaluate('scrollY')
        trigger.press('Enter')
        expect(dialog).to_be_visible()
        expect(f('.lf-close')).to_be_focused()
        return y
    def finish(trigger,y,key='Escape'):
        if key=='Escape': page.keyboard.press(key)
        else: f('.lf-close').click()
        expect(dialog).to_be_hidden()
        expect(trigger).to_be_focused()
        page.wait_for_timeout(100)
        assert abs(page.evaluate('scrollY')-y)<2,(page.evaluate('scrollY'),y)
    def ready():
        expect(page.locator('.notes .lf-open').first).to_be_visible()
    def draft(text):
        trigger=page.locator('.guest .lf-pen')
        y=launch(trigger)
        expect(f('#lf-draft')).to_have_value('')
        f('#lf-draft').fill(text)
        snap('guest-draft')
        f('.lf-review').click()
        expect(f('.lf-body')).to_have_text(text)
        f('.lf-format').select_option('notification')
        snap('notification')
        f('.lf-format').select_option('share')
        snap('share')
        f('.lf-edit').click()
        expect(f('textarea')).to_be_focused()
        finish(trigger,y)
        trigger.click()
        expect(f('textarea')).to_have_value(text)
        f('.lf-clear').click()
        f('.lf-cancel').click()
        expect(f('textarea')).to_have_value(text)
        f('.lf-clear').click()
        f('.lf-confirm-clear').click()
        expect(f('textarea')).to_have_value('')
        f('.lf-close').click()
    go(page)
    ready()
    start=page.locator('.note[data-note="10"]')
    trigger=start.locator('.lf-open')
    center(trigger)
    snap('feed')
    assert start.locator('.lf-open').count()==1
    if w<700:
        # A click-only test missed a WebKit failure where the close button
        # moved during tap dispatch. Check actual touch after a size change.
        y=page.evaluate('scrollY')
        trigger.tap()
        expect(dialog).to_be_visible()
        f('.lf-detail').tap()
        expect(f('.note-actions a')).to_be_visible()
        snap('touch-details')
        before=row['checks']['touch-details']['close']
        f('.lf-close').tap()
        expect(dialog).to_be_hidden()
        expect(trigger).to_be_focused()
        assert abs(page.evaluate('scrollY')-y)<2
        assert before['h']>=44
    start.locator('p[dir=auto]').first.evaluate('(x)=>getSelection().selectAllChildren(x)')
    assert page.evaluate("getSelection().toString().length>0")
    expect(dialog).to_be_hidden()
    page.evaluate("getSelection().removeAllRanges()")
    start.locator('details.public-translation summary').click()
    expect(dialog).to_be_hidden()
    start.locator('details.public-translation summary').click()
    start.evaluate('el=>window.__original=el')
    y=launch(trigger)
    snap('expanded')
    assert f('article').evaluate('el=>el===window.__original')
    assert f('article .lf-detail').count()==1
    f('.lf-detail').click()
    expect(f('.note-actions a')).to_be_visible()
    f('.lf-detail').click()
    expect(f('.note-actions a')).to_be_hidden()
    expect(f('.lf-previous')).to_be_disabled()
    page.keyboard.press('ArrowRight')
    expect(f('article')).to_have_attribute('data-note','9')
    snap('long')
    assert len(f('article p[dir=auto]').first.inner_text())==420
    f('.lf-previous').click()
    expect(f('article')).to_have_attribute('data-note','10')
    f('.lf-next').click()
    finish(trigger,y)
    assert start.evaluate('el=>el===window.__original')
    assert start.locator('.lf-detail').count()==0
    assert page.locator('article.note').count()==len(set(page.locator('article.note').evaluate_all("els=>els.map(x=>x.dataset.note)")))
    draft('A sample note from the workshop.')
    dm=page.locator('.guest .lf-message')
    y=launch(dm)
    assert f('form,[data-act],input[type=file],a').count()==0
    text='Meet me at the gate when the moon rises.'
    f('textarea').fill(text)
    f('.lf-review').click()
    expect(f('.lf-preview .lf-body')).to_have_text(text)
    snap('dm')
    assert not page.evaluate('(text)=>[localStorage,sessionStorage].some(store=>JSON.stringify(store).includes(text))',text)
    finish(dm,y,'click')
    dm.click()
    expect(f('textarea')).to_have_value(text)
    f('textarea').fill('z'*421)
    expect(f('.lf-review')).to_be_disabled()
    f('textarea').fill('A local draft')
    page.keyboard.press('Escape')
    page.locator('.guest summary').click()
    expect(page.locator('.guest .primary')).to_be_visible()
    expect(page.locator('.guest [data-msg="feed.provider"]')).to_be_visible()
    go(page,'journal/post/10')
    title=page.locator('.reader:not([hidden]) .reader-banner h1>span[data-msg="feed.conversation"]')
    expect(title).to_be_visible()
    assert title.evaluate("""el=>{const r=new Range();r.selectNodeContents(el);
        return new Set(Array.from(r.getClientRects(),b=>Math.round(b.y))).size===1}"""),'split conversation title'
    only=page.locator('[data-note="10"] .lf-open')
    y=launch(only)
    expect(f('.lf-steps')).to_be_hidden()
    snap('single')
    single=row['checks']['single']
    assert single['dialog']['h']<480 and single['dialog']['h']>240,single
    assert abs(single['dialog']['y']+single['dialog']['h']/2-page.viewport_size['height']/2)<2
    if w==1440:
        # The December 13 reference has no reader navigation.
        for field,goal,tolerance in [('dialog',(327,271,786,360),9),('card',(360,412,720,128),10),('close',(1036,304,44,52),10)]:
            actual=single[field]
            assert all(abs(actual[k]-target)<=tolerance for k,target in zip('xywh',goal)),(field,actual)
    finish(only,y)
    go(page,'boards/messages')
    ready()
    expect(page.locator('#public-warning')).to_be_visible()
    center(page.locator('.note .lf-open').first)
    snap('whispers-public')
    page.locator('.guest .lf-pen').click()
    expect(f('.public-warning')).to_be_visible()
    expect(f('#lf-draft')).to_have_value('')
    page.keyboard.press('Escape')
    go(page,'boards/workshop')
    ready()
    center(page.locator('.note .lf-open').first)
    snap('workshop')
    go(page,'journal/post/1')
    t=page.locator('.lf-thread')
    y=launch(t)
    assert f('article').count()==4
    f('.lf-next').click()
    expect(f('article[data-lf-current]')).to_have_count(1)
    snap('conversation')
    assert dialog.evaluate('d=>d.scrollTop===0 && d.scrollHeight<=d.clientHeight+1')
    expect(f('.lf-close')).to_be_in_viewport()
    expect(f('.lf-previous')).to_be_in_viewport()
    pane=f('.lf-viewport')
    # At phone sizes the reader must scroll without moving either control.
    pane.evaluate("a=>a.scrollTop=a.scrollHeight")
    expect(f('.lf-footnote')).to_be_in_viewport()
    expect(f('.lf-close')).to_be_in_viewport()
    expect(f('.lf-next')).to_be_in_viewport()
    assert abs(page.evaluate('scrollY')-y)<2
    finish(t,y)
    r=page.locator('.notes .lf-open').first
    y=launch(r)
    snap('reply')
    finish(r,y)
    go(page,'journal/thread')
    t=page.locator('.lf-thread')
    y=launch(t)
    f('.lf-next').click()
    snap('sample-thread')
    finish(t,y)
    go(page,'journal/receiver')
    page.locator('[data-entry=receiver-limit] .lf-open').click()
    assert len(f('[data-body]').inner_text())==420
    page.keyboard.press('Escape')
    go(page,'journal/u/lantern')
    ready()
    expect(page.locator('.note[data-note="10"]')).to_be_visible()
    page.locator('.note[data-note="10"] .lf-open').click()
    snap('profile-share')
    page.keyboard.press('Escape')
    assert not lab.writes and not lab.denied
    # Language and direction changes in the original catalog do not remove drafts.
    go(page,'journal')
    for lang in ('fa','ja','es','en'):
        page.evaluate("x=>cawLanguage.switchTo(x,false)",lang)
        trigger=page.locator('.note[data-note="10"] .lf-open')
        y=launch(trigger)
        expect(page.locator('html')).to_have_attribute('dir','rtl' if lang=='fa' else 'ltr')
        snap('read-'+lang)
        page.keyboard.press('ArrowLeft' if lang=='fa' else 'ArrowRight')
        expect(f('article')).to_have_attribute('data-note','9')
        finish(trigger,y)
    # An explicit Arabic direction fixture checks layout only. No additional
    # fully translated site language is inferred from this check.
    page.evaluate("""()=>{document.documentElement.dir='rtl';document.documentElement.lang='ar'}""")
    dm=page.locator('.guest .lf-message')
    y=launch(dm)
    f('textarea').fill('بين أشجار الحديقة يضيء المصباح. @crow 123')
    assert f('textarea').evaluate("x=>getComputedStyle(x).direction")=='rtl'
    snap('rtl-content')
    finish(dm,y)
    lab.person=4
    page.reload()
    expect(page.locator('#ink')).to_be_visible()
    page.locator('#ink').fill('I will keep this draft.')
    desk=page.locator('.lf-expand-desk')
    y=launch(desk)
    expect(f('#ink')).to_have_value('I will keep this draft.')
    # The public editor keeps its DOM node and its existing input listeners.
    f('#ink').evaluate('(x)=>window.__ink=x')
    unique='Lantern test – أقل من 420 حرفًا · 日本語 <b>text</b>'
    f('#ink').fill(unique)
    snap('editor')
    f('.lf-review').click()
    assert not f('.lf-preview b').count()
    f('.lf-edit').click()
    finish(desk,y)
    assert page.locator('#ink').evaluate("x=>x===window.__ink")
    expect(page.locator('#ink')).to_have_value(unique)
    page.locator('[data-note="10"] [data-act=like]').click()
    expect(page.locator('[data-note="10"] [data-act=like]')).to_have_attribute('aria-pressed','true')
    expect(page.locator('#ink')).to_have_value(unique)
    y=launch(trigger)
    f('.lf-detail').click()
    f('[data-act=recaw]').click()
    expect(f('[data-act=recaw]')).to_have_attribute('aria-pressed','true')
    expect(f('[data-act=recaw]')).to_be_visible()
    finish(trigger,y)
    y=launch(desk)
    f('#photo-files').set_input_files(lab.folder/'preview/cawmmunity.tech/tech-king.webp')
    caption=f('[data-caption]')
    expect(caption).to_be_visible(timeout=16000)
    caption.fill('The Old King')
    finish(desk,y)
    expect(page.locator('[data-caption]')).to_have_value('The Old King')
    desk.click()
    lab.fail_next=True
    f('[data-act=publish]').click()
    expect(f('.flock-message')).not_to_be_empty()
    expect(f('#ink')).to_have_value(unique)
    expect(f('[data-caption]')).to_have_value('The Old King')
    f('[data-act=publish]').click()
    expect(dialog).to_be_hidden()
    expect(page.locator('#ink')).to_have_value('')
    saved=page.locator('.note').filter(has_text=unique)
    expect(saved).to_have_count(1)
    assert saved.locator('b').count()==0
    assert saved.locator('.note-photos img').get_attribute('alt')=='The Old King'
    saved.locator('[data-act=enlarge]').click()
    expect(page.locator('.photo-viewer')).to_be_visible()
    expect(dialog).to_be_hidden()
    page.keyboard.press('Escape')
    saved.locator('.lf-open').click()
    f('[data-act=enlarge]').click()
    expect(page.locator('.photo-viewer')).to_be_visible()
    page.keyboard.press('Escape')
    expect(dialog).to_be_visible()
    page.keyboard.press('Escape')
    page.locator('[data-note="10"] .note-actions a').click()
    expect(page.locator('#ink')).to_be_visible()
    page.locator('.lf-expand-desk').click()
    f('#ink').fill('A reply from the local test account.')
    snap('reply-compose')
    f('[data-act=publish]').click()
    expect(dialog).to_be_hidden()
    expect(page.locator('.notes .note').filter(has_text='A reply from the local test account.')).to_have_count(1)
    expect(page.locator('.lf-thread')).to_be_visible()
    go(page,'boards/workshop')
    page.locator('#ink').fill('A note for this board only.')
    page.locator('[data-act=publish]').click()
    expect(page.locator('.notes .note').filter(has_text='A note for this board only.')).to_have_count(1)
    snap('board-written')
    go(page,'journal/profile')
    expect(page.locator('#pen-name')).to_have_value('wren')
    assert lab.writes==['like','recaw','publish','publish','publish','publish'],lab.writes
    assert lab.read(summary=True)=={'hunters':4,'notes':13,'marks':3,'flock':0}

if __name__=='__main__': main(suite)
