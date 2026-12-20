"""Check all twelve illustrations on both signed-out sites after image decoding.
Run with OUTPUT, optional device (phone, tablet, desktop) and optional site.
Only reads public HTTPS resources. Does not visit personal or posting routes.
"""
from runroom import *
from time import monotonic

out=outdir(sys.argv[1])
stamp='Reading 17.2 · The Common Room · c8680c268f · 2026-12-20'
def inspect(b,engine,label,w,h,mobile,site):
    base='https://cawmmunity.'+site+'/'
    tag=site+'-'+label
    errors=[]
    ctx,p=fresh(b,engine,w,h,base,errors,mobile=mobile)
    def protect(r):
        req=r.request
        if req.url.startswith(('blob:','data:')):
            return r.fallback()
        path=urlsplit(req.url).path
        if (not req.url.startswith(base) or req.method!='GET' or
            path.startswith(('/signin','/signout','/auth','/api/'))):
            errors.append('Unexpected request')
            return r.abort()
        return r.fallback()
    ctx.route('**/*',protect)
    p.set_default_timeout(60000)
    report={'host':site,'device':label,'engine':engine,'version':b.version,'size':[w,h],
            'signedIn':False,'reading':stamp,'decoded':[],'pass':False}
    try:
        initial(p,base)
        assert p.locator('meta[name="caw-version"]').get_attribute('content')==stamp
        p.click('#theme-toggle')
        p.wait_for_selector('dialog.theme-picker[open]')
        items=p.locator('dialog.theme-picker[open] [data-preset]')
        assert items.count()==12
        names=items.evaluate_all('all=>all.map(n=>n.dataset.preset)')
        assert len(set(names))==12
        report['firstSample']=items.evaluate_all("""all=>all.filter(n=>n.querySelector('img')?.naturalWidth>0).length""")
        for i,name in enumerate(names):
            card=items.nth(i)
            card.scroll_into_view_if_needed()
            img=card.locator('img')
            img.wait_for(state='attached')
            t=monotonic()
            img.evaluate("""async img=>{
                if(!img.complete)await new Promise((ok,no)=>{
                   img.addEventListener('load',ok,{once:true});
                   img.addEventListener('error',()=>no(Error('load')),{once:true});
                   setTimeout(()=>no(Error('deadline')),30000);
                });
                await img.decode()
            }""")
            art=img.evaluate("""el=>{
                const s=getComputedStyle(el),r=el.getBoundingClientRect();
                return [new URL(el.currentSrc).origin,new URL(el.currentSrc).pathname,
                  el.naturalWidth,el.naturalHeight,Math.round(r.width),Math.round(r.height),s.visibility,s.display]
            }""")
            assert art[0]+'/'==base and min(art[2:6])>0 and art[6]=='visible' and art[7]!='none'
            report['decoded'].append(dict(theme=name,path=art[1],source=art[2:4],box=art[4:6],waitMs=round((monotonic()-t)*1000)))
        assert len(set(v['path'] for v in report['decoded']))==12
        for i,suffix in [(11,'last'),(6,'middle'),(0,'first')]:
            items.nth(i).evaluate("""el=>el.scrollIntoView({block:"center",behavior:"instant"})""")
            p.wait_for_timeout(500)
            shot(p,out,tag+'-'+suffix)
        assert not errors
        report['pass']=True
        print(tag,'loaded',len(report['decoded']),'earliest',report['firstSample'],flush=True)
    finally:
        ctx.close()
        report['finished']=datetime.datetime.now(datetime.timezone.utc).isoformat()
        write(out,tag,report)

with sync_playwright() as pw:
    for engine,label,w,h,mobile in [('webkit','phone',390,844,True),('webkit','tablet',820,1180,True),
            ('firefox','desktop',1440,900,False)]:
        if sys.argv[2:] and sys.argv[2]!=label:continue
        with browser(pw,engine) as b:
            for site in ['tech','codes']:
                if sys.argv[3:] and sys.argv[3]!=site:continue
                inspect(b,engine,label,w,h,mobile,site)
