"""Browser verification for Night Gallery. No logins, posted data or account identifiers.
python3 -B journey.py PAIR FRESH_OUTPUT local|tech|codes [quick|full]
"""
import sys, json, os, hashlib, datetime, time
from pathlib import Path
from contextlib import nullcontext
from urllib.parse import urlsplit
here=Path(__file__).resolve().parent
sys.path.insert(0,str(here.parent/'tests'))
from runroom import sync_playwright, browser, start, fresh, until, initial
bundle=Path(sys.argv[1]).resolve()
out=Path(sys.argv[2])
out.mkdir(mode=0o700)
mode=sys.argv[3]
assert mode in ('local','tech','codes')
full=sys.argv[4:] == ['full']
assert mode=='local' or not full
siteList=['codes','tech'] if mode=='local' else [mode]
art=json.loads((bundle/'illustrations.json').read_bytes())
stamp=json.loads((bundle/'build.json').read_bytes())['after']
lang={'webkit':'ja','firefox':'en','chromium':'en'}
new=['herring','arcade','rail','orbit','tide']
improved=['cipher','gilgamesh','king','enkidu','dream','hunter','punk']
seen=[]
def check(b,engine,w,h,site,base):
    phone=w<500
    errors=[]
    result={'host':site,'browser':engine,'version':b.version,'viewport':[w,h],'lang':lang[engine],
        'anon':True,'screens':[],'initiallyVisible':0,'destinations':0,'motion':0,'errors':errors,'pass':False}
    seen.append(result)
    context,page=fresh(b,engine,w,h,base,errors)
    page.set_default_timeout(40000)
    def guard(route):
        req=route.request
        address=urlsplit(req.url)
        if address.scheme in ('data','blob'):return route.fallback()
        if not req.url.startswith(base) or req.method!='GET' or address.path.startswith(('/signin','/signout','/auth')) or (
          address.path.startswith('/api/') and (address.path!='/api/flock' or
             req.headers.get('x-caw-view')!='public' or 'x-caw-context' in req.headers)):
            errors.append('unexpected request')
            return route.abort()
        return route.fallback()
    context.route('**/*',guard)
    page.on('response',lambda r:errors.append('asset status '+str(r.status)) if r.url.startswith(base) and r.status>=400 else None)
    def picture(label):
        # Capture only an anonymous entrance, picker or illustration on live sites.
        page.evaluate('() => document.fonts.ready')
        filename=site+'-'+engine+'-'+label+'.jpg'
        page.screenshot(path=out/filename,quality=91,animations='disabled')
        result['screens'].append(filename)
    def choose(key,show=False):
        page.locator('#theme-toggle').click()
        dlg=page.locator('dialog.theme-picker')
        dlg.wait_for()
        if not result['initiallyVisible']:
            result['initiallyVisible']=dlg.locator('button[data-preset]:visible').count()
            assert result['initiallyVisible']==12
            assert dlg.locator('button[data-preset]').count()==17
            assert dlg.locator('button[data-canvas]').count()==12
        if key in new:
            if not dlg.locator('.r-library').is_visible():dlg.locator('.r-more-themes').click()
            if show:
                page.evaluate("()=>{const m=document.querySelector('dialog.theme-picker'),a=m.querySelector('.r-more-themes');m.scrollTop+=a.getBoundingClientRect().top-m.getBoundingClientRect().top-26}")
                page.wait_for_timeout(420)
                contrast=dlg.locator('button[data-canvas]').evaluate_all("""cards=>{
                  function L(c){
                    return c.match(/[0-9]+/g).slice(0,3).reduce((s,v,i)=>{
                      v=Number(v)/255;
                      return s+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4)
                    },.05);
                  }
                  return cards.map(b=>{
                    const s=getComputedStyle(b),ratio=L(s.color)/L(s.backgroundColor);
                    return Math.max(ratio,1/ratio)
                  })
                }""")
                assert min(contrast)>=4.5,contrast
                result['minSwatchContrast']=round(min(contrast),2)
                picture('more')
        dlg.locator('[data-preset="'+key+'"]').click()
        dlg.wait_for(state='hidden')
        assert page.locator('html').get_attribute('data-theme')==key
    def artReady(key,section,sel):
        file=art[key][section]
        until(page,"""([selector,name])=>{
         const img=document.querySelector(selector);
         if(!img||!img.src||new URL(img.src).pathname!=='/'+name||!img.complete||!img.naturalWidth)return false;
         const rect=img.getBoundingClientRect();
         return rect.width>0&&rect.height>0&&getComputedStyle(img).visibility!=='hidden'
        }""",[sel,file],timeout=35)
        assert page.evaluate('()=>document.documentElement.scrollWidth<=innerWidth+1'),(key,section,'overflow')
        result['destinations']+=1
    def go(key,section,hashName=None):
        page.evaluate('v=>{if(location.hash!==v)location.hash=v}',hashName or '#'+section)
        artReady(key,section,'.reader:not([hidden]) .reader-banner img')
    def cover(key):
        artReady(key,site,'[data-scene-art]')
        assert page.locator('.passage img').evaluate('i=>i.src').endswith('/'+art[key]['bridge-'+site])
    def exercise(section):
        page.emulate_media(reduced_motion='no-preference')
        host=':is(.hero,.mast)' if section=='home' else '.reader:not([hidden]) .reader-banner'
        canvas=page.locator(host+' .motion-sky')
        canvas.first.wait_for()
        toggle=page.locator(host+' .motion-toggle').first
        box=canvas.first.bounding_box()
        assert box and box['width']>100 and box['height']>50
        # Observe the existing motion layer, never the underlying illustration.
        def sample():
            return canvas.first.evaluate("""c=>{
            const sample=document.createElement('canvas');
            sample.width=180;sample.height=110;
            const ctx=sample.getContext('2d');
            ctx.drawImage(c,0,0,sample.width,sample.height);
            const pixels=ctx.getImageData(0,0,sample.width,sample.height).data;
            let count=0,x=0;
            for(let i=3;i<pixels.length;i+=4)if(pixels[i]){count++;x=(x+i*pixels[i])|0}
            return [count,x]}""")
        atx=box['x']+box['width']*.69;aty=box['y']+box['height']*.48
        page.wait_for_timeout(165)
        before=sample()
        if w<1025:page.touchscreen.tap(atx,aty)
        else:page.mouse.click(atx,aty)
        page.wait_for_timeout(215)
        after=sample()
        for attempt in range(8):
            if before!=after and after[0]>0:break
            page.wait_for_timeout(125)
            after=sample()
        assert before!=after and after[0]>0,(section,'static',before,after)
        toggle.click()
        assert page.locator('html[data-motion-paused]').count()==1
        still=sample()
        page.wait_for_timeout(145)
        assert still==sample(),(section,'pause')
        toggle.focus()
        page.keyboard.press('Space')
        assert not page.locator('html[data-motion-paused]').count()
        page.emulate_media(reduced_motion='reduce')
        canvas.first.wait_for(state='hidden')
        result['motion']+=1
    try:
        initial(page,base,lang[engine])
        assert page.locator('meta[name="caw-version"]').get_attribute('content')==stamp
        cover('vale')
        allLocal=full and engine in ('chromium','webkit')
        keys=list(art) if full or mode!='local' else ['herring','arcade','hunter','cipher']
        for key in keys:
            choose(key,key=='herring')
            cover(key)
            if key in ('herring','cipher','dream','punk','rail','king','enkidu','gilgamesh','hunter'):
                picture(key)
            if key=='herring' or full:exercise('home')
        choose('rail')
        page.reload(wait_until='domcontentloaded')
        cover('rail')
        assert page.locator('html').get_attribute('lang')==lang[engine]
        assert page.locator('[data-cross]').count()
        outgoing=page.locator('a[data-cross]').evaluate_all("links=>links.map(a=>a.href)")
        assert any('theme=rail' in href for href in outgoing)
        result['crossLink']=True
        if site=='tech':
            choose('herring')
            go('herring','journal')
            page.locator('.commons .guest').first.wait_for()
            assert not page.locator('#pen-name,.profile-editor,[data-local-continue],[data-act=export],a[href^="/signout-with-chatgpt"]').count()
            result['guest']=True
            if mode=='local':picture('journal')
            for key in (list(art) if allLocal else ['herring','king','punk','tide']):
                if key!='herring' or page.locator('html').get_attribute('data-theme')!=key:choose(key)
                go(key,'journal')
                if allLocal:
                    for branch in ['following','threads','profile','general','samples','thread','receiver']:
                        go(key,'journal-'+branch,'#journal/'+branch)
                go(key,'boards')
                if key=='herring':picture('boards')
                order=page.locator('.reader-chapter a[data-topic]').evaluate_all('aa=>aa.map(x=>x.dataset.topic)')
                assert len(order)==len(set(order))==29
                chapters=page.locator('.reader-chapter h2 img').evaluate_all("aa=>aa.map(x=>new URL(x.src).pathname.slice(1))")
                assert chapters==[v for k,v in art[key].items() if k.startswith('chapter-')],key
                if key=='herring' or full:exercise('boards')
                if key=='herring':
                    page.locator('button.reader-zoom').first.click()
                    page.locator('.reader-plate[open]').wait_for()
                    page.keyboard.press('Escape')
                for topic in (order if allLocal else ['flock']):
                    go(key,topic,'#boards/'+topic)
                if key in ('herring','king'):
                    go(key,'flock','#boards/flock')
                    zoom=page.locator('.reader-banner .illuminate')
                    zoom.click()
                    artReady(key,'flock','.reader-plate[open] .reader-cell')
                    if mode=='local':picture('focus-'+key)
                    page.keyboard.press('Escape')
                    page.locator('.reader-plate').wait_for(state='hidden')
                    if key=='herring':exercise('topic')
        if mode=='local':
            page.evaluate("()=>{location.hash='#top'}")
            page.wait_for_timeout(170)
            page.set_viewport_size({'width':h,'height':w})
            cover(page.locator('html').get_attribute('data-theme'))
            result['turned']=True
        assert not errors,errors[:5]
        result['pass']=True
    finally:
        context.close()
        (out/'results.json').write_text(json.dumps(dict(reading=stamp,mode=mode,all=seen),indent=2)+'\n')
        print(engine,site,result['destinations'],result['motion'],errors[:5],result['pass'],flush=True)
with sync_playwright() as pw:
  for engine,w,h in [('webkit',390,844),('firefox',1440,900),('chromium',820,1180)]:
    for site in siteList:
      ctx=start(here.parent.parent/'clear-light'/'preview.mjs',bundle,site) if mode=='local' else nullcontext('https://cawmmunity.'+site+'/')
      with ctx as base,browser(pw,engine) as b:check(b,engine,w,h,site,base)
