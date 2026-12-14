"""Sample animation intervals. Run on the same device before and after the change."""
from pathlib import Path
import argparse
import json
from statistics import median
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('directory',type=Path)
parser.add_argument('report',type=Path)
args=parser.parse_args()
report={}
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    for width in (1440,390,820,320):
        for domain,route in [('tech','#journal/samples'),('codes','#quickstart')]:
            page=browser.new_page(viewport={'width':width,'height':844},has_touch=width<=390,offline=True)
            url=(args.directory/f'cawmmunity.{domain}/index.html').resolve().as_uri()
            page.goto(url+'?theme=enkidu'+route)
            if domain=='tech':
                page.locator('.veil-open:visible').first.scroll_into_view_if_needed()
            else:
                page.evaluate('scrollTo({top:0,behavior:"instant"})')
            intervals=page.evaluate("""async()=>{
              await document.fonts.ready;
              const frames=[];
              for(let i=0;i<71;i++)frames.push(await new Promise(requestAnimationFrame));
              return frames.slice(11).map((end,i)=>Math.round((end-frames[i+10])*10)/10);
            }""")
            key=f'{domain}-{width}'
            report[key]={'medianMs':median(intervals),'p95Ms':sorted(intervals)[56],
                         'over25Ms':sum(t>25 for t in intervals),'samples':intervals}
            print(key, 'median / p95 / frames above 25 ms', *list(report[key].values())[:3],flush=True)
            assert page.evaluate("document.documentElement.dataset.veil!=='off'")
            page.close()
    print(browser.version)
    browser.close()
args.report.write_text(json.dumps(report,indent=2)+'\n')
