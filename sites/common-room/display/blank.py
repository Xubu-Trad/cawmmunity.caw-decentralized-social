"""WebKit mobile driver control. No CAW code or external page involved.
Print requested size, reported viewport and a plain fixed element's outer size.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"tests"))
from runroom import *

with sync_playwright() as pw, browser(pw,"webkit") as b:
    for chrome_step in (False, True):
        ctx=b.new_context(viewport={"width":820,"height":1180},has_touch=True,is_mobile=True)
        try:
            p=ctx.new_page()
            p.set_content('<meta name="viewport" content="width=device-width,initial-scale=1">'
                          '<div style="position:fixed;inset:3px;border:1px solid #df0000"></div>')
            p.wait_for_timeout(500)
            for w,h in ((1180,820),(820,1180),(844,390),(390,844),(1366,768),(820,1180)):
                if chrome_step:
                    p.set_viewport_size({"width":w,"height":h+1})
                    p.wait_for_timeout(145)
                p.set_viewport_size({"width":w,"height":h})
                p.wait_for_timeout(370)
                state=p.evaluate("""()=>{
                    const r=document.querySelector("div").getBoundingClientRect(),v=visualViewport;
                    return {inner:[innerWidth,innerHeight],visual:[v.width,v.height],
                      layout:[document.documentElement.clientWidth,document.documentElement.clientHeight],
                      fixed:[r.width+6,r.height+6]};
                }""")
                print(json.dumps(dict(webkit=b.version,chromeStep=chrome_step,target=[w,h],**state)))
        finally:ctx.close()
