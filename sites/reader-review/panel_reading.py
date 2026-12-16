"""Touch and accessible-name checks on the static preview, using browser emulation only."""
import argparse
import hashlib
import json
import runpy
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
from check_access import inventory

suite = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'reading/screens.py'))
views = ((320, 820, 100), (820, 390, 100), (640, 820, 200))
routes = ('', 'codes.html', 'ledger.html', 'decisions.html#q10')


class Touch:
    def __init__(self, browser, height):
        self.browser, self.height = browser, height

    def new_page(self, **values):
        values['viewport']['height'] = self.height
        return self.browser.new_page(has_touch=True, service_workers='block', **values)


def audit(page, path, lang, view):
    # Accessible roles and names are exposed to the emulated browser.
    # This does not pronounce a word or prove the behavior of an actual IME.
    button = page.locator('header .choose-language').first
    title = button.get_attribute('aria-label')
    assert title and button.evaluate("""b=>{
      const id=b.getAttribute('aria-controls'),d=document.getElementById(id);
      return b.getAttribute('aria-haspopup')==='dialog' && d?.tagName==='DIALOG' &&
        !d.open && d.id==='language-sheet' && document.querySelectorAll('#language-sheet').length===1;
    }""")
    expect(button).to_have_accessible_name(title)
    location = page.url
    await_lang = page.locator('#language-sheet')
    button.tap()
    expect(await_lang).to_be_visible()
    caption = page.locator('#language-heading').inner_text()
    assert caption.strip()
    expect(await_lang).to_have_accessible_name(caption, timeout=5000)
    search = page.locator('#language-search')
    expect(search).to_be_focused()
    search.fill(suite['NAMES'][lang])
    search.evaluate("""f=>{
      for(const key of ['ArrowDown','Enter','Escape']) {
        f.dispatchEvent(new KeyboardEvent('keydown',{key,isComposing:true,bubbles:true,cancelable:true}));
      }
    }""")
    expect(search).to_be_focused()
    expect(await_lang).to_be_visible()
    choice = page.locator('[data-pick="'+lang+'"]')
    choice.tap()
    expect(page.locator('html')).to_have_attribute('lang',lang)
    expect(page.locator('html')).to_have_attribute('dir','rtl' if lang=='fa' else 'ltr')
    expect(button).to_be_focused()
    expect(await_lang).to_be_hidden()
    assert location==page.url or path=='ledger.html'
    info = dict(width=view[0],height=view[1],textPercent=view[2],page=path or 'home',lang=lang)
    if path.startswith('decisions'):
        return info
    panel = page.locator('details.availability')
    summary = panel.locator('summary')
    summary.tap()
    expect(panel).to_have_attribute('open','')
    expect(panel.locator('.access-locked li')).to_have_count(5)
    info['panel'] = panel.evaluate("""async node=>{
      await document.fonts.ready;
      const bad=[];
      const bounds=node.getBoundingClientRect();
      for(const x of node.querySelectorAll('[data-msg]')){
        if(x.closest('.visually-absent')) continue;
        const range=document.createRange();
        range.selectNodeContents(x);
        if(Array.from(range.getClientRects()).some(r=>r.width && (r.left<bounds.left-2 || r.right>bounds.right+2))){
          bad.push(x.dataset.msg);
        }
      }
      return {outside:bad,reachable:bounds.left>=-1 && bounds.right<=innerWidth+1,
        font:getComputedStyle(node).fontSize,open:node.open};
    }""")
    assert info['panel']['open']
    if path=='ledger.html':
        names = panel.locator('dd .visually-absent').all_text_contents()
        assert len(names)==8 and all(names)
        # Do not interpret an unavailable value as zero. Require the localized
        # spoken label rather than the aria-hidden dash in each browser tree.
        for i, name in enumerate(names):
            tree=panel.locator('dd').nth(i).aria_snapshot()
            assert name in tree and '—' not in tree, (lang,i,tree)
        info['spokenLabels']=len(names)
    else:
        expect(panel.locator('a')).to_have_count(3)
    summary.tap()
    expect(panel).not_to_have_attribute('open','')
    return info


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('preview',type=Path)
    parser.add_argument('out',type=Path)
    args=parser.parse_args()
    assert __debug__ and not args.out.exists()
    listing=(args.preview/'SHA256SUMS').read_bytes()
    assert hashlib.sha256(listing).hexdigest()==inventory
    for line in listing.decode().splitlines():
        h,rel=line.split('  ')
        assert hashlib.sha256((args.preview/rel).read_bytes()).hexdigest()==h
    rows,issues=[],[]
    result=dict(inventory=inventory,rows=rows,issues=issues,physical=False,syntheticComposition=True)
    try:
        with sync_playwright() as pw, suite['service'](args.preview) as origin:
            browser=pw.chromium.launch()
            result['browser']=browser.version
            for v in views:
                page=suite['fixture'](Touch(browser,v[1]),origin,v[0],issues)
                for path in routes:
                    page.goto(origin+'/'+path)
                    page.locator('header .choose-language').first.wait_for()
                    if v[2]!=100:
                        # Test root type expansion only. Do not change files or CSS breakpoints.
                        page.evaluate("n=>document.documentElement.style.fontSize=n+'%'",v[2])
                        assert page.evaluate("getComputedStyle(document.documentElement).fontSize")=='32px'
                    for lang in ['ja','fa','es','en']:
                        print(v,path or 'home',lang,flush=True)
                        rows.append(audit(page,path,lang,v))
                suite['legacy']['finish'](page,issues)
            browser.close()
    finally:
        args.out.write_text(json.dumps(result,indent=2)+'\n')
    assert not issues and len(rows)==48
    bad=[x for x in rows if x.get('panel') and (not x['panel']['reachable'] or x['panel']['outside'])]
    print(len(rows),'picker views,',len(bad),'panels for inspection')
    assert not bad,bad[:2]


if __name__=='__main__':
    if not __debug__:
        raise SystemExit('Run without -O')
    main()
