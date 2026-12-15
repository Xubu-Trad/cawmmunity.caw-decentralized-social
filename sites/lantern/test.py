"""Local files and a disposable in-memory Journal. Hosted accounts are simulated."""
import argparse
from pathlib import Path
from runpy import run_path
from playwright.sync_api import sync_playwright,expect

parser=argparse.ArgumentParser()
parser.add_argument('fixture',type=Path,help='Temporary sites directory with preview in dist and original test files')
parser.add_argument('output',type=Path)
args=parser.parse_args()
helpers=run_path(str(args.fixture/'test-flock-browser.py'))
press=helpers['press']

def fit(page):
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert page.locator('dialog.lantern').evaluate('x=>x.scrollWidth<=x.clientWidth')

def sample(browser,width):
    page=browser.new_page(viewport={'width':width,'height':844},offline=True,has_touch=width<600)
    page.set_default_timeout(8000)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    url=(args.fixture/'dist/cawmmunity.tech/index.html').resolve().as_uri()
    page.goto(url+'?theme=enkidu#journal/thread')
    read=page.get_by_role('button',name='Read thread')
    expect(read).to_have_count(1)
    read.scroll_into_view_if_needed()
    page.screenshot(path=args.output/f'conversation-{width}.png')
    press(read)
    panel=page.locator('.lantern')
    expect(panel).to_be_visible()
    expect(panel).to_contain_text('Scripted sample')
    expect(panel.locator('li')).to_have_count(3)
    expect(panel.get_by_role('button',name='Close')).to_be_focused()
    expect(panel.locator('li[aria-current]')).to_contain_text('Who else')
    fit(page)
    press(panel.get_by_role('button',name='Next'))
    expect(panel.locator('li[aria-current]')).to_contain_text('@nightowl')
    expect(panel.locator('output')).to_have_text('2 / 3')
    page.screenshot(path=args.output/f'thread-{width}.png')
    press(panel.get_by_role('button',name='Next'))
    expect(panel.get_by_role('button',name='Next')).to_be_disabled()
    press(panel.get_by_role('button',name='Previous'))
    page.set_viewport_size({'width':844,'height':390})
    fit(page)
    page.keyboard.press('Escape')
    expect(read).to_be_focused()
    expect(panel.locator('li')).to_have_count(0)
    page.emulate_media(reduced_motion='reduce')
    page.keyboard.press('Enter')
    expect(panel).to_be_visible()
    assert panel.evaluate('e=>e.getAnimations({subtree:true}).length===0')
    page.evaluate("location.hash='journal/samples'")
    expect(panel).to_be_hidden()
    expect(read).to_have_count(0)
    for _ in range(3):
        page.evaluate("location.hash='journal/thread'")
        expect(read).to_have_count(1)
        page.evaluate("location.hash='boards'")
        expect(read).to_have_count(0)
    expect(panel).to_have_count(1)
    assert not errors,errors
    print('PASS',width,'sample thread, navigation, focus, touch, reduced motion, resize',flush=True)
    page.close()

def hosted(browser,width):
    with helpers['local_worker']() as origin:
        errors=[]
        page=helpers['visitor'](browser,origin,width,844,'amber',errors)
        helpers['create'](page,'lark','In the Vale')
        page.goto(origin+'/#journal/general')
        helpers['publish'](page,'The moon has risen.')
        press(helpers['entry'](page,'The moon has risen.').locator('a[href^="#journal/post/"]').first)
        expect(page.locator('.live-heading h2')).to_have_text('Replies')
        answer='A <strong>bright</strong> moon. 🌒'
        helpers['publish'](page,answer)
        press(page.get_by_role('button',name='Read thread'))
        panel=page.locator('dialog.lantern')
        expect(panel).to_contain_text('Hosted Journal')
        expect(panel.locator('li')).to_have_count(2)
        expect(panel.locator('li').last).to_contain_text(answer)
        expect(panel.locator('strong,img,a')).to_have_count(0)
        fit(page)
        page.screenshot(path=args.output/f'hosted-{width}.png')
        press(panel.get_by_role('button',name='Close'))
        expect(page.get_by_role('button',name='Read thread')).to_be_focused()
        assert not errors,errors
        print('PASS',width,'local hosted profile, publication, reply and text-only reading',flush=True)
        page.context.close()

with sync_playwright() as pw:
    browser=pw.chromium.launch()
    for size in [390,1440,320,820]:
        sample(browser,size)
    for size in [390,1440]:
        hosted(browser,size)
    browser.close()
