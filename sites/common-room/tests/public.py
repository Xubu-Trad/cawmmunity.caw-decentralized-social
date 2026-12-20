"""Read-only, signed-out browser checks on the two public domains after release.
Run with build.json OUTPUT_DIR codes|tech [phone|tablet|desktop|android|laptop].
The check never attempts a provider login and only records non-personal results.
"""
from runroom import *
manifest=json.loads(Path(sys.argv[1]).read_text())
out=outdir(sys.argv[2])
site=sys.argv[3];assert site in ('codes','tech')
base='https://cawmmunity.'+site+'/'
require=manifest['after']
files=manifest['builds'][site]['files']
results=[]
def audit(b,engine,label,w,h,phone):
    row=dict(site=site,url=base,browser=engine,version=b.version,label=label,dimensions=[w,h],assertions=[],ok=False)
    results.append(row)
    errors=[];ok=row['assertions'];delivered=[];wrong=[]
    def confirm(test,topic):
        if not test:raise AssertionError((site,label,topic))
        ok.append(topic)
    def protect(r):
        req=r.request;path=urlsplit(req.url).path
        if req.url.startswith(('blob:','data:')):return r.fallback()
        if not req.url.startswith(base) or req.method!='GET' or path.startswith(('/signin','/signout','/auth')) or (
            path.startswith('/api/') and (path!='/api/flock' or req.headers.get('x-caw-view')!='public' or 'x-caw-context' in req.headers)):
            errors.append('blocked nonpublic request');return r.abort()
        return r.fallback()
    def new():
        ctx,p=fresh(b,engine,w,h,base,errors,locale='en-US',mobile=phone)
        ctx.route('**/*',protect)
        p.set_default_timeout(50000);p.set_default_navigation_timeout(65000)
        def record(res):
            if urlsplit(res.url).path=='/api/flock':
                delivered.append([res.status,'no-store' in res.headers.get('cache-control','')])
        p.on('response',record)
        return ctx,p
    def pic(tag):
        if label in ['desktop','phone','tablet'] or tag in ('home','menu'):shot(p,out,site+'-'+label+'-'+tag)
    def feature(attr):
        return p.locator('html').get_attribute('data-'+attr)
    def geometry(check,banner=True):
        p.evaluate("()=>document.fonts.ready");p.wait_for_timeout(380)
        item=p.evaluate("""()=>{const box=s=>{const n=document.querySelector(s);if(!n||!n.getClientRects().length)return null;
            const r=n.getBoundingClientRect();return [r.left,r.top,r.right,r.bottom].map(x=>Math.round(x*100)/100)};
            const F=document.querySelector('#folio-frame');
            return {view:[visualViewport.width,visualViewport.height,visualViewport.offsetLeft,visualViewport.offsetTop],
              fixed:F.parentNode===document.body&&getComputedStyle(F).position==='fixed'&&getComputedStyle(F).pointerEvents==='none',
              overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth,
              frame:box('#folio-frame'),scene:box('#main .hero .scene,#main .mast .scene'),seal:box('#seal summary')};}""")
        row.setdefault('geometry',{})[check]=item
        vw,vh,x,y=item['view'];f=item['frame'];a=item['scene'];s=item['seal']
        edges=[f[0]-x,f[1]-y,x+vw-f[2],y+vh-f[3]] if f else []
        confirm(item['fixed'] and bool(edges) and min(edges)>=2.9 and max(edges)<=9 and max(edges)-min(edges)<=1 and item['overflow']<=1,'Frame '+check)
        if banner:
            confirm(bool(a and s) and 10<=a[2]-s[2]<=75 and 10<=a[3]-s[3]<=60 and s[3]-s[1]>=43,'Explore position '+check)
    ctx,p=new()
    try:
        response=p.goto(base,wait_until='domcontentloaded')
        row['http']=response.status
        row['stamp']=p.locator('meta[name="caw-version"]').get_attribute('content')
        print(site,label,row['http'],row['stamp'],flush=True)
        confirm(row['http']==200 and row['stamp']==require,'Published version')
        p.locator('#preferred').wait_for()
        confirm(p.locator('#preferred option').count()==29,'First visit')
        if label in ('desktop','phone'):pic('language')
        p.select_option('#preferred','en');p.click('#first-language .coin-primary')
        p.locator('#first-language').wait_for(state='hidden')
        until(p,"()=>document.querySelector('[data-scene-art]')?.naturalWidth>0")
        geometry('home');pic('home')
        if site=='tech':
            confirm('cawmmunity.tech' in p.inner_text('#gate').replace(' ','').replace(chr(10),''),'Lowercase brand')
        p.click('#seal summary')
        act=p.locator('#seal a[data-msg="r.wallet"]')
        act.wait_for()
        pic('menu')
        dst=urlsplit(act.get_attribute('href'))
        if site=='codes':
            confirm(dst.hostname=='cawmmunity.tech' and dst.fragment=='explore' and 'practice=1' in dst.query,'Compatible practice link to Journal')
            p.keyboard.press('Escape')
        else:
            confirm(dst.fragment=='wallet','Practice section')
            act.click()
            p.wait_for_selector('#trial[open]')
            confirm('Simulation only' in p.inner_text('#trial-note') and 'tCAW' in p.inner_text('#trial'),'Practice only')
            pic('wallet')
            p.click('#trial [data-do="register"]')
            p.fill('#coin-value','nightjar');p.click('#trial [data-do="preview"]')
            confirm('tCAW' in p.inner_text('#trial .coin-receipt'),'Local quote')
            p.click('#trial [data-do="cancel"]')
            p.click('#trial [data-do="close"]')
        p.click('#theme-toggle')
        p.wait_for_selector('dialog.theme-picker[open]')
        confirm(p.locator('[data-preset]').count()==12 and p.locator('[data-preset=punk]').inner_text().lower().strip()=='cyberpunk','Themes')
        pic('themes')
        p.click('.r-frame summary');p.click('.r-frame [value=cypher]')
        p.click('[data-preset=king]')
        until(p,"()=>document.documentElement.dataset.theme==='king'&&document.querySelector('[data-scene-art]').naturalWidth>0")
        confirm(feature('frame')=='cypher','Neon frame')
        geometry('king');pic('king')
        p.click('#gate .choose-language');p.click('#language-sheet [data-pick=ja]')
        confirm(p.locator('html').get_attribute('lang')=='ja','Japanese')
        pic('ja')
        p.reload(wait_until='domcontentloaded')
        until(p,"()=>document.querySelector('[data-scene-art]')?.naturalWidth>0")
        confirm(feature('theme')=='king' and feature('frame')=='cypher' and p.locator('html').get_attribute('lang')=='ja' and not p.locator('#first-language').count(),'Reload preserves preferences')
        p.click('#gate .choose-language');p.click('#language-sheet [data-pick=en]')
        p.click('#plain-toggle')
        p.click('.letterpress [data-style=tablet]')
        confirm(not p.locator('#folio-frame').is_visible() and not p.locator('[data-scene-art]').is_visible(),'Unillustrated mode')
        pic('tablet-style')
        p.click('#plain-toggle')
        if label=='desktop':
            names=['public/'+n for n in ['i18n.js','room.js','room.css','wallet.js','practice.js','i-tools.js','i-social.js','i-journal.js','i-veil.js','reading.js','i-intro.js']]
            names.extend(f for f in files if f.startswith('public/'+site+'-') and f.endswith('.webp'))
            # Check static resources over ordinary anonymous HTTPS GET.
            # Avoid treating a multi-megabyte script as a formatted document,
            # or depending on what a given page's connect-src permits.
            import hashlib,re,http.client,time
            seen={}
            for name in names:
                assert re.fullmatch('public/[a-z0-9.-]+[.](js|css|webp)',name)
                for attempt in range(3):
                    c=http.client.HTTPSConnection('cawmmunity.'+site,timeout=50)
                    try:
                        c.request('GET','/'+name[7:],headers={'Cache-Control':'no-cache','Accept-Encoding':'identity'})
                        res=c.getresponse()
                        assert res.status==200 and res.getheader('Content-Encoding','identity')=='identity',(name,res.status)
                        body=res.read(10*1024*1024)
                        assert len(body)<10*1024*1024
                        seen[name]=hashlib.sha256(body).hexdigest()
                        break
                    except (OSError,http.client.HTTPException):
                        if attempt>=2:raise
                        time.sleep(1)
                    finally:c.close()
            row['sha256']=seen
            wrong=[n for n in names if seen[n]!=files[n]]
            confirm(not wrong,'Direct asset matches '+str(len(names))+' '+str(wrong))
        if site=='tech':
            p.goto(base+'#boards')
            p.wait_for_selector('#board-search')
            confirm(p.locator('.reader-chapter a[data-code]').count()==29,'Boards')
            geometry('boards',False);pic('boards')
            p.goto(base+'#journal/profile')
            p.wait_for_selector('.commons .guest')
            confirm(not p.locator('#pen-name,.profile-editor,[data-local-continue],[data-act=export],a[href^="/signout-with-chatgpt"]').count(),'Anonymous profile')
            pic('visitor')
            ctx.close()
            ctx,p=new()
            p.goto(base+'#journal/profile',wait_until='domcontentloaded')
            p.locator('#preferred').wait_for()
            p.select_option('#preferred','ja');p.click('#first-language .coin-primary')
            p.wait_for_selector('.commons .guest')
            confirm(not p.locator('#pen-name,.profile-editor,[data-local-continue],[data-act=export],a[href^="/signout-with-chatgpt"]').count(),'Fresh profile gets no session')
            row['publicRequests']=delivered
            confirm(len(delivered)>=2 and all(status==200 and private for status,private in delivered),'Public-only profile reads, uncached')
        confirm(not errors,'No unapproved requests or runtime errors')
        row['ok']=True
    except Exception:
        print('Incomplete',site,label,ok[-2:],errors,wrong,flush=True)
        raise
    finally:
        ctx.close()
        row['utc']=datetime.datetime.now(datetime.timezone.utc).isoformat()
        write(out,site+'-'+label+'-checks',[row])
with sync_playwright() as pw:
    for engine,label,w,h,mob in [('firefox','desktop',1440,900,False),('webkit','phone',390,844,True),
            ('webkit','tablet',820,1180,True),('chromium','android',412,915,True),('chromium','laptop',1366,768,False)]:
        if sys.argv[4:] and label not in sys.argv[4:]:continue
        with browser(pw,engine) as b:audit(b,engine,label,w,h,mob)
