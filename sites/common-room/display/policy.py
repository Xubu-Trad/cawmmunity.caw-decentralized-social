"""Measure the public page's policy as observed by a new browser.
Read only. No auth or API. Record no markup, event text, URLs or browser state.
"""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/"tests"))
from runroom import *

required=json.loads(Path(__file__).with_name("build-172.json").read_text(encoding="utf-8"))["after"]
out=outdir(sys.argv[1])
rows=[]
def check(b,engine,site,w,h):
    base="https://cawmmunity."+site+"/"
    errors=[]
    ctx,p=fresh(b,engine,w,h,base,errors)
    try:
        def protect(r):
            url=r.request.url
            if url.startswith(("data:","blob:")):return r.fallback()
            if not url.startswith(base) or urlsplit(url).path.startswith(("/signin","/signout","/auth","/api/")):
                errors.append("Nonpublic request refused")
                return r.abort()
            return r.fallback()
        ctx.route("**/*",protect)
        p.add_init_script("""(()=>{
          const rows=[];
          addEventListener("securitypolicyviolation",v=>{
            if(rows.length<16)rows.push({
              script:v.effectiveDirective.startsWith("script-src"),
              inline:v.blockedURI==="inline",
              enforced:v.disposition==="enforce"
            })
          });
          window.readPolicyCounts=()=>rows;
        })();""")
        res=p.goto(base,wait_until="domcontentloaded",timeout=60000)
        assert res.status==200
        p.locator("#preferred").wait_for()
        assert p.locator('meta[name="caw-version"]').get_attribute("content")==required
        p.wait_for_timeout(750)
        info=p.evaluate("""()=>({
          scripts:Array.from(document.scripts).filter(s=>!s.hasAttribute("src")&&
            s.textContent.includes("/cdn-cgi/challenge-platform/")).length,
          violations:window.readPolicyCounts(),
          downloaded:performance.getEntriesByType("resource").some(r=>new URL(r.name).pathname.startsWith("/cdn-cgi/challenge-platform/"))
        })""")
        rows.append(dict(site=site,browser=engine,version=b.version,width=w,**info,
                         errors=len(errors)))
        print(site,engine,w,info["scripts"],len(info["violations"]),info["downloaded"],len(errors),flush=True)
        assert not errors
    finally:
        ctx.close()
        write(out,"browser-policy",rows)
with sync_playwright() as pw:
    for engine,w,h in [("chromium",1440,900),("webkit",390,844),("firefox",820,1180)]:
        with browser(pw,engine) as b:
            for s in ("codes","tech"):check(b,engine,s,w,h)
