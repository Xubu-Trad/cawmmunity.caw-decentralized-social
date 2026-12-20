"""Verify an owner never sees a stale signed-in page after a delayed presence check.
Fictional loopback accounts only. Keep the guard and its 9 second timeout intact."""
from pathlib import Path
import sys,time,tempfile,shutil
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'tests'))
from runroom import *

out=outdir(sys.argv[3]);report=[]
def late_launcher(original,folder):
    # Instrument the fictional loopback server only. Keep the shipped worker,
    # application timeout, cookies, origin and request dispatch unchanged.
    original=Path(original).resolve()
    assert original.name=='preview.mjs'
    entry=folder/'preview.mjs'
    text=original.read_text(encoding='utf-8')
    hook="const server=createServer(async (req,res)=>{"
    assert text.count(hook)==1
    replacement="""import {existsSync as waiting,writeFileSync as attest} from 'node:fs';
const server=createServer(async (req,res)=>{
  if(req.method==='GET' && req.url.startsWith('/api/flock?') &&
     new URL(req.url,'http://127.0.0.1').searchParams.get('presence')==='1' &&
     waiting(new URL('delay',import.meta.url))){
    attest(new URL('requested',import.meta.url),'1');
    const deadline=setTimeout(()=>res.destroy(),35000);
    res.once('close',()=>clearTimeout(deadline));
    return;
  }"""
    entry.write_text(text.replace(hook,replacement),encoding='utf-8')
    shutil.copyfile(original.with_name('example-db.mjs'),folder/'example-db.mjs')
    return entry
def run(b,engine,w,h,base,folder):
    errors=[];names=['nightferry','willowink']
    checks=[]
    row={'engine':engine,'version':b.version,'checks':checks,'ok':False}
    report.append(row)
    contexts=[]
    def check(ok,name):
        assert ok,name
        checks.append(name)
    def show(name=None):
        c,page=fresh(b,engine,w,h,base,errors,auth=True)
        contexts.append(c)
        initial(page,base,'en','#journal/profile')
        page.locator('.commons .guest').first.wait_for()
        if name is not None:
            page.locator('.commons a[href^="/signin-with-chatgpt"]').first.click()
            page.get_by_text(name,exact=True).click()
            page.locator('[data-local-continue]').click()
            page.locator('#pen-name').wait_for()
            assert page.input_value('#pen-name')==name
        return page
    try:
        a,beta=map(show,names)
        visitor=show()
        def masked():
            return beta.evaluate("""()=>{
              const el=document.querySelector('#pen-name');
              return document.documentElement.hasAttribute('data-caw-check')&&el&&
                el.closest('.commons').inert;
            }""")
        def public():
            return visitor.locator('#pen-name,.profile-editor,[data-act=export],a[href^="/signout-with-chatgpt"]').count()==0
        check(public(),'Two deliberate sign-ins did not enter third context')
        a.locator('a[href^="/signout-with-chatgpt"]').first.click()
        a.wait_for_url(base)
        beta.bring_to_front()
        beta.locator('#pen-name').wait_for()
        check(beta.input_value('#pen-name')==names[1],'Other profile still owns its session')
        (folder/'delay').touch(exist_ok=False)
        begin=time.monotonic()
        beta.evaluate("window.dispatchEvent(new Event('focus'))")
        beta.wait_for_selector('html[data-caw-check]',state='attached')
        check(masked() and not beta.locator('#pen-name').is_visible(),'No visible or actionable owner field during recheck')
        beta.locator('.session-retry[open] button').first.wait_for(timeout=28000)
        row['waitSeconds']=round(time.monotonic()-begin,1)
        check((folder/'requested').is_file() and row['waitSeconds']>=8.9 and masked() and not beta.locator('#pen-name').is_visible(),'Delayed recheck leaves the profile masked with an explicit retry')
        check(public(),'Private profile and controls stay out of guest context')
        shot(beta,out,engine+'-recheck')
        (folder/'delay').unlink()
        beta.locator('.session-retry[open] button').first.click()
        beta.locator('#pen-name').wait_for()
        check(beta.input_value('#pen-name')==names[1] and not beta.locator('.session-retry').count(),'Explicit fresh check restores only the second owner')
        beta.reload()
        beta.locator('.commons .guest').first.wait_for()
        check(not beta.locator('#pen-name,[data-local-continue],.profile-editor,[data-act=export]').count(),'Full reload returns to guest')
        check(public() and not errors,'No leak to third browser or runtime errors')
        row['ok']=True
    finally:
        for c in contexts:c.close()
        write(out,'recheck',report)
        print(engine,len(checks),row['ok'],flush=True)
with sync_playwright() as pw:
    for engine,w,h in [('firefox',820,1180),('chromium',1440,900),('webkit',390,844)]:
        if sys.argv[4:] and engine not in sys.argv[4:]:continue
        with tempfile.TemporaryDirectory(prefix='caw-slow-') as private:
            folder=Path(private)
            launcher=late_launcher(sys.argv[1],folder)
            with start(launcher,sys.argv[2],'tech') as base,browser(pw,engine) as b:
                run(b,engine,w,h,base,folder)
