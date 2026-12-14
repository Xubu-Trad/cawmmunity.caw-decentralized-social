"""Real preview, offline samples and disposable website identities on loopback."""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
from runpy import run_path
from shutil import copytree, copy2
from subprocess import run
from playwright.sync_api import sync_playwright, expect

parser = ArgumentParser()
parser.add_argument('build',type=Path)
parser.add_argument('output',type=Path)
args = parser.parse_args()
root, out = args.build.resolve(), args.output.resolve()
sites = Path(__file__).resolve().parents[1]
preview = root/'preview'
tech = 'cawmmunity.tech'
codes = 'cawmmunity.codes'
out.mkdir()


def inventory(folder):
    paths = {}
    for row in (folder/'SHA256SUMS').read_text().splitlines():
        digest, name = row.split('  ')
        assert name not in paths and sha256((folder/name).read_bytes()).hexdigest()==digest
        paths[name] = digest
    return paths


before, after = inventory(root/'agency/preview'), inventory(preview)
assert len(before)==160 and before.keys()==after.keys()
assert {k for k in before if before[k]!=after[k]}=={
    f'{domain}/veil.{ext}' for domain in [tech,codes] for ext in ['js','css']}
check = ['node', str(sites/'agency/artwork.mjs')]
run(check + [str(preview)], check=True, capture_output=True)
# Exercise the guard on a disposable copy only.
fixture = out/'journal/sites'
copytree(preview, fixture/'dist')
sample = fixture/'dist'/tech/'mark.svg'
sample.write_bytes(sample.read_bytes()+b' ')
failed = run(check+[str(fixture/'dist')],capture_output=True)
assert failed.returncode and b'Reconcile changed artwork' in failed.stderr
copy2(preview/tech/'mark.svg',sample)
run(check+[str(fixture/'dist')],check=True,capture_output=True)
for name in ['test-host.mjs','build-worker.mjs','flock-api.mjs','test-flock-browser.py','tech-hunter.webp']:
    copy2(sites/name,fixture/name)
copytree(sites/'drizzle',fixture/'drizzle')
helpers = run_path(str(fixture/'test-flock-browser.py'))
press = helpers['press']
print('PASS 160 paired distribution files, 156 unchanged, altered artwork rejected',flush=True)


def fits(page,panel):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    assert panel.evaluate("""e=>[e,...e.querySelectorAll('.folio-page,.folio-controls,.veil-bar')]
        .every(x=>x.scrollWidth<=x.clientWidth)""")
    expect(panel.locator('.veil-bar button')).to_be_in_viewport()


def offline(browser,width,theme,domain):
    page = browser.new_page(offline=True,viewport={'width':width,'height':844},
        has_touch=width<600,service_workers='block')
    errors=[]
    page.set_default_timeout(6000)
    page.on('pageerror',lambda err:errors.append(str(err)))
    filename = 'index.html' if domain==tech else 'tech.html'
    page.goto((preview/domain/filename).as_uri()+'?theme='+theme+'#journal/samples')
    launch=page.locator('.veil-open:visible').first
    launch.focus()
    page.keyboard.press('Enter')
    modal=page.get_by_role('dialog')
    expect(modal).to_be_visible()
    expect(modal.locator('button')).to_be_focused()
    expect(modal).to_contain_text('Reading sample only')
    expect(modal.locator('.folio-controls')).to_have_count(0)
    assert modal.evaluate("e=>getComputedStyle(e).getPropertyValue('--neon').trim()") == page.evaluate(
      "getComputedStyle(document.body).getPropertyValue('--neon').trim()")
    fits(page,modal)
    page.screenshot(path=out/f'sample-{theme}-{width}.png')
    page.keyboard.press('Escape')
    expect(launch).to_be_focused()
    page.emulate_media(forced_colors='active',reduced_motion='reduce')
    press(launch)
    fits(page,modal)
    assert modal.evaluate('e=>!e.getAnimations({subtree:true}).length')
    page.evaluate("location.hash='boards'")
    expect(modal).to_have_count(0)
    assert not errors,errors
    page.close()
    print('PASS',domain,width,theme,'sample, forced colors, route change',flush=True)


def journal(browser,width):
    with helpers['local_worker']() as origin:
        errors=[]
        page=helpers['visitor'](browser,origin,width,844,'amber',errors)
        helpers['create'](page,'raven','Near the cathedral')
        page.evaluate("localStorage.setItem('caw.veil.type','book')")
        page.goto(origin+'/?theme=shiba#journal/general')
        first='The rain stopped just before dusk.'
        second='A letter from the Vale. <strong>Not markup.</strong>\n'+('Ash and snow. '*23).strip()
        for line in [first,second]:
            helpers['publish'](page,line)
        launch=helpers['entry'](page,second).locator('.veil-open')
        launch.scroll_into_view_if_needed()
        position=page.evaluate('[location.href,scrollY]')
        requests=[]
        page.on('request',lambda request:requests.append(request.url))
        press(launch)
        modal=page.get_by_role('dialog',name='@raven',exact=True)
        expect(modal).to_be_visible()
        expect(modal.locator('.folio-detail')).to_contain_text('General discussion')
        expect(modal.locator('.folio-count')).to_have_text('1 of 2')
        expect(modal.locator('.folio-page p[dir]')).to_have_text(second)
        expect(modal.locator('strong,img,a')).to_have_count(0)
        expect(modal.get_by_role('button',name='Close')).to_be_focused()
        expect(modal.locator('.folio-back')).to_be_disabled()
        expect(modal).to_contain_text('No NFT ownership')
        assert modal.evaluate('e=>e.getAnimations({subtree:true}).length===0')
        assert 'Georgia' in modal.locator('p[dir]').evaluate('e=>getComputedStyle(e).fontFamily')
        fits(page,modal)
        page.screenshot(path=out/f'journal-{width}.png')
        press(modal.locator('.folio-forward'))
        expect(modal.locator('.folio-forward')).to_be_disabled()
        expect(modal.locator('.folio-count')).to_have_text('2 of 2')
        expect(modal.locator('p[dir]')).to_have_text(first)
        expect(modal.locator('.folio-page')).to_be_focused()
        page.keyboard.press('ArrowLeft')
        expect(modal.locator('p[dir]')).to_have_text(second)
        page.keyboard.press('Escape')
        expect(launch).to_be_focused()
        assert position==page.evaluate('[location.href,scrollY]')
        # Open, close and reopen in the same tick, before the queued event.
        launch.evaluate("""e=>{
          e.click();
          document.querySelector('dialog.folio .veil-bar button').click();
          e.click();
        }""")
        expect(modal.get_by_role('button',name='Close')).to_be_focused()
        page.keyboard.press('ArrowRight')
        expect(modal.locator('p[dir]')).to_have_text(first)
        page.set_viewport_size({'width':844,'height':390})
        fits(page,modal)
        press(modal.get_by_role('button',name='Close'))
        expect(launch).to_be_focused()
        expect(page.locator('.folio p[dir]')).to_have_text('')
        assert not errors and not requests,(errors,requests)
        page.context.close()
        print('PASS',width,'profile, two posts, in-place reading, resize, keyboard, close, zero requests',flush=True)


with sync_playwright() as pw:
    browser=pw.chromium.launch()
    for size,theme,domain in [(320,'vale',tech),(390,'shiba',tech),(820,'hunter',codes),(1440,'enkidu',tech)]:
        offline(browser,size,theme,domain)
    for size in [390,1440]:
        journal(browser,size)
    browser.close()
