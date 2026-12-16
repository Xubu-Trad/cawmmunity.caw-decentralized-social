"""Run a pinned local rule set in temporary browsers. Never against a live account."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import runpy
from playwright.sync_api import sync_playwright, expect

screens = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'reading/screens.py'))
sha = lambda path: hashlib.sha256(path.read_bytes()).hexdigest()
axe_sha = 'e9e5863c33a874f09bc01acd9234b7e3c871479f5eef8802fa582544465e6d01'
inventory = '84364d129748488d64c2d8002f3091d66f6ef42010c14ef7feb1087fb2ceffef'
scan = """async () => {
  await document.fonts.ready;
  const result=await axe.run(document,{runOnly:{type:'tag',values:[
    'wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice'
  ]},resultTypes:['violations','incomplete']});
  const item=x=>({rule:x.id,impact:x.impact,count:x.nodes.length,
    targets:x.nodes.slice(0,3).map(y=>y.target),example:x.nodes[0]?.failureSummary?.slice(0,420)});
  return {version:result.testEngine.version,lang:document.documentElement.lang,
    passes:result.passes.length,violations:result.violations.map(item),
    incomplete:result.incomplete.map(item)};
}"""

def run(page, origin, width, source, data, langs):
    def record(name):
        assert page.evaluate("""() => [...document.querySelectorAll('button.choose-language')].every(trigger=>{
          const id=trigger.getAttribute('aria-controls'),el=document.getElementById(id);
          return id==='language-sheet' && document.querySelectorAll('#language-sheet').length===1 &&
            el?.tagName==='DIALOG' && trigger.getAttribute('aria-haspopup')==='dialog';
        })""")
        result=page.evaluate(scan)
        assert result['version']=='4.11.0'
        data.append(dict(width=width,state=name,**result))
        if result['violations']:
            print(width,name,result['lang'],[x['rule'] for x in result['violations']],flush=True)
    for path in ('','codes.html','decisions.html#q10','ledger.html','#journal/samples'):
        if path:
            screens['navigate'](page,origin,path)
        trigger=page.locator('header .choose-language').first
        trigger.wait_for()
        if not page.evaluate("typeof window.axe==='object'"):
            page.evaluate('() => { '+source+'\n }')
        for lang in langs:
            if not path:
                page.evaluate("location.hash=''")
                page.locator('.trail button').first.wait_for()
            screens['switch'](page,lang)
            record(path or 'home')
            if path in ('','codes.html','ledger.html'):
                panel=page.locator('details.availability')
                summary=panel.locator('summary')
                summary.focus()
                page.keyboard.press('Enter')
                expect(panel).to_have_attribute('open','')
                expect(panel.locator('.access-locked li')).to_have_count(5)
                expect(panel.locator('.access-locked :is(a,button,input)')).to_have_count(0)
                if path=='ledger.html':
                    expect(panel.locator('dd .visually-absent')).to_have_count(8)
                else:
                    expect(panel.locator('a')).to_have_count(3)
                record((path or 'home')+' availability')
                page.keyboard.press('Space')
                expect(panel).not_to_have_attribute('open','')
                expect(summary).to_be_focused()
            if path in ('','codes.html'):
                trigger.click()
                expect(page.locator('#language-search')).to_be_focused()
                record((path or 'home')+' picker')
                page.keyboard.press('Escape')
                expect(trigger).to_be_focused()
                opener=page.locator('.trail button').first
                opener.click()
                page.locator('.guide-sheet[open]').wait_for()
                record((path or 'home')+' guide')
                page.keyboard.press('Escape')
                expect(opener).to_be_focused()
                if not path:
                    page.evaluate("location.hash='explore'")
                    table=page.locator('details.fee-table')
                    table.wait_for()
                    if not table.evaluate('e=>e.open'):
                        table.locator('summary').click()
                    page.locator('#example-amount').fill('40000')
                    record('calculator')
                    table.locator('summary').click()

def main():
    ap=argparse.ArgumentParser()
    ap.add_argument('preview',type=Path)
    ap.add_argument('library',type=Path)
    ap.add_argument('out',type=Path)
    ap.add_argument('--engine',choices=['chromium','webkit','firefox'],default='chromium')
    ap.add_argument('--quick',action='store_true')
    arg=ap.parse_args()
    assert not arg.out.exists()
    assert sha(arg.library)==axe_sha
    assert sha(arg.preview/'SHA256SUMS')==inventory
    for line in (arg.preview/'SHA256SUMS').read_text().splitlines():
        digest, name=line.split('  ')
        assert sha(arg.preview/name)==digest
    source=arg.library.read_text()
    data=[]
    errors=[]
    try:
        with sync_playwright() as p,screens['service'](arg.preview) as origin:
            browser=getattr(p,arg.engine).launch(executable_path=os.getenv('CAW_'+arg.engine.upper()+'_BIN'))
            try:
                for width in ([390] if arg.quick else [390,1440]):
                    page=screens['fixture'](browser,origin,width,errors)
                    run(page,origin,width,source,data,['en'] if arg.quick else screens['LANGUAGES'])
                    screens['legacy']['finish'](page,errors)
            finally:
                browser.close()
    finally:
        report={'source':inventory,'engine':arg.engine,'errors':errors,'records':data}
        arg.out.write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n')
        print(len(data),'views,',sum(len(x['violations']) for x in data),'reported rules')
    assert len(data)==(13 if arg.quick else 104)
    assert not errors
    assert all(not x['violations'] for x in data)
if __name__=='__main__':
    main()
