"""Exercise the browser's visual viewport and a visitor's saved Explore position.
Only the local pair is reachable. Chromium's device emulator provides pinch scale.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"tests"))
from runroom import *

launcher,root=sys.argv[1:3]
out=outdir(sys.argv[3])
results=[]

def run(b,site,base,w,h,lang):
    errors=[]
    ctx,p=fresh(b,'chromium',w,h,base,errors,mobile=True)
    row=dict(site=site,size=[w,h],lang=lang,engine=b.version,checks=[])
    results.append(row)
    handle=p.locator('#seal summary')
    def measure(label,scale,fixed):
        p.wait_for_timeout(320)
        q=p.evaluate("""()=>{
            const box=s=>document.querySelector(s).getBoundingClientRect();
            const v=visualViewport,f=box('#folio-frame'),a=box('#seal summary');
            const x=v.offsetLeft,y=v.offsetTop,r=v.width+x,b=v.height+y;
            return {scale:v.scale,edges:[f.left-x,f.top-y,r-f.right,b-f.bottom],
                seal:[a.left-x,a.top-y,r-a.right,b-a.bottom],
                mode:document.querySelector('#seal').dataset.placeMode,
                adjusted:!!document.querySelector('#folio-frame').style.getPropertyValue('--display-w')};
        }""")
        row['checks'].append([label,q])
        assert abs(q['scale']-scale)<.01 and q['adjusted']==(scale>1),q
        assert all(2.8<=n<=9 for n in q['edges']) and max(q['edges'])-min(q['edges'])<1,q
        if fixed:assert q['mode']=='fixed' and min(q['seal'])>=5,q
        else:assert q['mode']=='art',q
    try:
        assert base.startswith("http://127.0.0.1:")
        initial(p,base,lang,'?theme=xubu')
        p.evaluate("()=>document.fonts.ready")
        session=ctx.new_cdp_session(p)
        def pinch(n):
            session.send('Emulation.setPageScaleFactor',{'pageScaleFactor':n})
        measure('default',1,False)
        handle.click()
        p.click('#seal .pin-move')
        p.locator('#place-seal[open]').wait_for()
        p.mouse.click(round(w*.27),round(h*.52))
        p.locator('#place-seal[open]').wait_for(state='detached')
        measure('saved',1,True)
        p.reload(wait_until='load')
        handle.wait_for()
        measure('reopened',1,True)
        for n in (1.25,2,1.5,1):
            pinch(n)
            measure('pinch',n,True)
        p.set_viewport_size({'width':h,'height':w})
        measure('rotated',1,True)
        pinch(1.75);measure('zoom after turn',1.75,True)
        pinch(1);measure('restored',1,True)
        handle.click()
        p.click('#seal .pin-reset')
        measure('removed',1,False)
        assert not errors,errors
        row['ok']=True
        print(site,w,lang,len(row['checks']),flush=True)
    finally:
        ctx.close()
        write(out,"scale",results)

with sync_playwright() as pw:
    with browser(pw,'chromium') as b:
        for site in ('codes','tech'):
            with start(launcher,root,site) as base:
                for w,h,lang in ((390,844,'en'),(820,1180,'fa')):
                    run(b,site,base,w,h,lang)
