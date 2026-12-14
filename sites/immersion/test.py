"""Offline checks for keyboard focus, motion, saved preferences and framing."""
import argparse
from pathlib import Path
from playwright.sync_api import sync_playwright,expect
from PIL import Image,ImageChops
from baseline import WIDTHS


def run(browser,folder,width,out):
    page=browser.new_page(viewport={'width':width,'height':844},offline=True,has_touch=width<600)
    page.set_default_timeout(5500)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    hit=lambda loc:loc.tap() if width<600 else loc.click()
    url=(folder/'cawmmunity.tech/index.html').resolve().as_uri()
    page.goto(url+'?theme=enkidu#journal/samples')
    root=page.locator('html')
    expect(root).to_have_attribute('data-veil','subtle' if width<721 else 'full')
    first=page.locator('.veil-open:visible').first
    first.scroll_into_view_if_needed()
    print('Frame intervals (ms)',width,page.evaluate("""async()=>{
      await document.fonts.ready;
      const samples=[];
      for(let i=0;i<32;i++)samples.push(await new Promise(requestAnimationFrame));
      return samples.slice(1).map((x,i)=>Math.round(x-samples[i])).sort((a,b)=>a-b);
    }"""),flush=True)
    page.screenshot(path=out/f'feed-{width}.png')
    hit(first)
    dialog=page.locator('.veil-reader')
    expect(dialog).to_be_visible()
    expect(dialog).to_contain_text('Reading sample only')
    expect(dialog.locator('button')).to_be_focused()
    page.screenshot(path=out/f'focus-{width}.png')
    assert dialog.evaluate('d=>d.scrollWidth<=d.clientWidth')
    page.keyboard.press('Escape')
    expect(first).to_be_focused()
    page.keyboard.press('Enter')
    expect(dialog).to_be_visible()
    hit(dialog.locator('button'))
    expect(dialog).to_be_hidden()
    hit(page.locator('#theme-toggle'))
    page.select_option('[data-veil-choice=motion]','off')
    page.select_option('[data-veil-choice=type]','book')
    page.keyboard.press('Escape')
    expect(root).to_have_attribute('data-veil','off')
    expect(page.locator('.veil-haze')).to_be_hidden()
    assert page.locator('article.reader-entry:visible > p').first.evaluate('p=>getComputedStyle(p).fontFamily.includes("Georgia")')
    page.goto(url)
    expect(root).to_have_attribute('data-motion-paused','')
    expect(page.locator('#caw-intro')).to_be_hidden()
    page.reload()
    expect(root).to_have_attribute('data-veil','off')
    expect(root).to_have_attribute('data-veil-type','book')
    hit(page.locator('#theme-toggle'))
    page.select_option('[data-veil-choice=motion]','full')
    page.keyboard.press('Escape')
    expect(root).to_have_attribute('data-veil','full')
    page.emulate_media(reduced_motion='reduce')
    expect(root).to_have_attribute('data-veil','off')
    expect(page.locator('.veil-haze')).to_be_hidden()
    page.emulate_media(reduced_motion='no-preference')
    expect(root).to_have_attribute('data-veil','full')
    for _ in range(3):
        for target in ('boards','journal/samples'):
            page.evaluate('hash=>location.hash=hash',target)
            expect(page.locator('#'+target.split('/')[0])).to_be_visible()
            assert page.locator('.veil-reader').count()==page.locator('.veil-haze').count()==1
            assert page.locator('canvas.motion-sky').count()<=1
    expect(page.locator('.veil-open:visible')).to_have_count(4)
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.goto((folder/'cawmmunity.codes/index.html').resolve().as_uri()+'?theme=shiba#quickstart')
    hit(page.locator('#theme-toggle'))
    page.select_option('[data-veil-choice=motion]','subtle')
    page.keyboard.press('Escape')
    expect(root).to_have_attribute('data-veil','subtle')
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert not errors,errors
    page.close()
    print('PASS',width,'dialog, touch/keyboard, local controls, reduced motion and navigation',flush=True)


def compare(output):
    import json
    from math import floor,ceil
    frames=json.loads((output/'before/frames.json').read_text())
    samples=sorted((output/'before').glob('*.png'))
    assert len(samples)==8
    for original in samples:
        with Image.open(original) as a,Image.open(output/'after'/original.name) as b:
            assert a.size==b.size
            x,y,w,h=frames[original.stem]['box']
            box=(max(0,floor(x)),max(0,floor(y)),min(a.width,ceil(x+w)),min(a.height,ceil(y+h)))
            assert box[2]>box[0] and box[3]>box[1]
            delta=ImageChops.difference(a.convert('RGB'),b.convert('RGB'))
            print('Viewport differences',original.name,delta.getbbox(),'artwork region',box)
            assert delta.crop(box).getbbox() is None,original.name


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('folder',type=Path)
    parser.add_argument('output',type=Path)
    args=parser.parse_args()
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        for width in WIDTHS:
            run(browser,args.folder,width,args.output)
        browser.close()
        for engine in [pw.firefox,pw.webkit]:
            if not Path(engine.executable_path).is_file():
                print('NOT_RUN',engine.name,'binary unavailable')
                continue
            browser=engine.launch()
            for width in WIDTHS:run(browser,args.folder,width,args.output)
            browser.close()
    compare(args.output)
