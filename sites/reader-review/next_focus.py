"""Exercise the interval after dialog.close and before the queued close event."""
import argparse, json, os, runpy
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

suite=runpy.run_path(str(Path(__file__).resolve().parents[1]/'reading/screens.py'))
def show(browser,url,width):
    problems=[]
    page=suite['fixture'](browser,url,width,problems)
    page.set_default_timeout(12000)
    per=[]
    for dest in ('codes.html','','ledger.html','decisions.html#q10'):
        page.goto(url+'/'+dest)
        trigger=page.locator('header .choose-language').first
        trigger.wait_for()
        for lang in ['es','fa','ja','en']:
            trigger.click()
            expect(page.locator('#language-search')).to_be_focused()
            # Move on in the same turn. Neither a later close event nor a
            # pending language callback may focus the opener over the new target.
            result=page.evaluate("""lang=>new Promise((resolve,reject)=>{
              const sheet=document.querySelector('#language-sheet');
              const next=document.querySelector('.availability summary')||
                document.querySelector('a[href]:not(dialog a)');
              if(!next)throw Error('Missing destination');
              const timer=setTimeout(()=>reject(Error('Missing close event')),5000);
              const focused=()=>document.activeElement===next;
              sheet.addEventListener('close',()=>{
                clearTimeout(timer);
                requestAnimationFrame(()=>resolve({moved,kept:focused(),active:document.activeElement.tagName,
                  language:document.documentElement.lang}));
              },{once:true});
              sheet.querySelector('[data-pick="'+lang+'"]').click();
              next.focus({preventScroll:true});
              const moved=focused();
            })""",lang)
            per.append([width,dest or 'home',lang,result])
            if dest!='decisions.html#q10' and result['kept']:
                page.keyboard.press('Enter')
                block=page.locator('details.availability')
                expect(block).to_have_attribute('open','')
                page.keyboard.press('Space')
                expect(block).not_to_have_attribute('open','')
            expect(page.locator('html')).to_have_attribute('lang',lang)
    suite['legacy']['finish'](page,problems)
    return per

def main():
    a=argparse.ArgumentParser()
    a.add_argument('preview',type=Path)
    a.add_argument('report',type=Path)
    a.add_argument('engine',choices=['chromium','firefox','webkit'])
    arg=a.parse_args()
    if not __debug__ or arg.report.exists():raise ValueError('Use a new report and enabled assertions')
    events=[]
    with sync_playwright() as p, suite['service'](arg.preview) as url:
        b=getattr(p,arg.engine).launch(executable_path=os.getenv('CAW_'+arg.engine.upper()+'_BIN'))
        try:
            for width in (390,1440):events.extend(show(b,url,width))
        finally:
            b.close()
    arg.report.write_text(json.dumps({'engine':arg.engine,'events':events},indent=2)+'\n')
    failures=[x for x in events if not x[-1]['moved'] or not x[-1]['kept'] or x[2]!=x[-1]['language']]
    print(arg.engine,len(events),'moves,',len(failures),'misses',failures[:1])
    assert not failures and len(events)==32

if __name__=='__main__':
    main()
