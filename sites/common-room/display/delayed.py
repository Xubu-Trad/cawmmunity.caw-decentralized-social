"""Exercise both page layouts with the next animation callback withheld.
Local preview only. A fixed viewport frame must respond to layout itself.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"tests"))
from runroom import *

launcher, root = sys.argv[1:3]
out = outdir(sys.argv[3])
control = "--control" in sys.argv[4:]
report, issues = [], []

def measure(page):
    return page.evaluate("""()=>{
      const rect=s=>document.querySelector(s).getBoundingClientRect();
      const f=rect('#folio-frame'),art=rect('#main .hero .scene,#main .mast .scene'),gate=rect('#seal summary');
      const {width:w,height:h,offsetLeft:x,offsetTop:y}=window.visualViewport,root=document.documentElement;
      return {display:[w,h],edges:[f.left-x,f.top-y,w+x-f.right,h+y-f.bottom],
              seal:[art.right-gate.right,art.bottom-gate.bottom],
              overflow:root.scrollWidth-root.clientWidth,
              manual:!!document.querySelector('#folio-frame').style.getPropertyValue('--display-w')};
    }""")

def run(b,engine,site,base,phone):
    errors=[]
    ctx,p=fresh(b,engine,820,1180,base,errors,locale='ja-JP',mobile=phone)
    run=dict(engine=engine,version=b.version,site=site,mobile=phone,items=[])
    report.append(run)
    try:
        assert base.startswith("http://127.0.0.1:")
        initial(p,base,'fa' if phone else 'ja','?theme=' + ('vale' if phone else 'xubu'))
        until(p,"()=>document.querySelector('[data-scene-art]')?.naturalWidth>0")
        p.evaluate("()=>document.fonts.ready")
        p.wait_for_timeout(500)
        p.evaluate("""()=>{
          // Delay only the page callbacks in this synthetic test tab.
          const next=window.requestAnimationFrame;
          const cancel=window.cancelAnimationFrame;
          const pending=new Map();let id=-1;
          window.requestAnimationFrame=f=>{ pending.set(--id,f);return id };
          window.cancelAnimationFrame=i=>pending.delete(i)||cancel(i);
          window.releaseTestCallbacks=()=>{
            window.requestAnimationFrame=next;window.cancelAnimationFrame=cancel;
            for(const f of pending.values())requestAnimationFrame(f);
            return pending.size;
          };
        }""")
        for n,(width,height) in enumerate([(1180,820),(820,1180),(844,390),(390,844),(1366,768),(820,1180)]):
            # In the mobile WebKit test driver the layout can stay one resize
            # behind innerWidth even on a blank page. Include a 1px change of
            # chrome height on rotation. Keep callbacks blocked for both events.
            if engine=='webkit' and phone:
                p.set_viewport_size({'width':width,'height':height+1})
                p.wait_for_timeout(145)
            p.set_viewport_size({'width':width,'height':height})
            until(p,"v=>innerWidth===v[0]&&innerHeight===v[1]",[width,height],timeout=5)
            p.wait_for_timeout(370)
            item=measure(p)
            item['target']=[width,height]
            assert abs(item['display'][0]-width)<=1 and abs(item['display'][1]-height)<=1,item
            good_frame=all(2.6<x<3.5 for x in item['edges']) and item["overflow"]<2
            x,y=item["seal"]
            good_seal=8<=x<=78 and 8<=y<=65
            item.update(frame=good_frame,placed=good_seal)
            run['items'].append(item)
            if not good_frame or not good_seal or (not control and item["manual"]):
                issues.append([engine,site,phone,width,height,item])
            if n==0 and engine=="chromium" and not phone:
                p.screenshot(path=str(out/(site+"-landscape.png")),timeout=12000)
        run['released']=p.evaluate("()=>window.releaseTestCallbacks()")
        p.wait_for_timeout(480)
        after=measure(p)
        assert all(2.6<x<3.5 for x in after['edges']),after
        assert 8<=after["seal"][0]<=78 and 8<=after["seal"][1]<=65,after
        assert not errors,errors
        print(engine,site,phone,sum(i['frame'] for i in run['items']),sum(i['placed'] for i in run['items']),flush=True)
    finally:
        ctx.close()
        write(out,"delayed",dict(control=control,reports=report,failures=issues))

with sync_playwright() as pw:
    for site in ("codes","tech"):
        with start(launcher,root,site) as base:
            for engine in ("chromium","webkit","firefox"):
                selected=[s for s in sys.argv[4:] if s!="--control"]
                if selected and engine not in selected:continue
                with browser(pw,engine) as b:
                    for phone in (False,True):run(b,engine,site,base,phone)
assert all(row["released"] for row in report) and report
if control:
    assert any(not line[-1]["frame"] for line in issues), "old frame delay not reproduced"
else:
    assert not issues,issues[:3]
