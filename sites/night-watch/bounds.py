from playwright.sync_api import sync_playwright
from pathlib import Path
import json,sys,os
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
host=os.environ['TEST_URL']
assert host.startswith('http://127.0.0.1:')
engines=sys.argv[2:] or ['chromium','webkit','firefox']
errors=[];checks=[]
def view(shot=False):
    try:
        page.wait_for_function('(w)=> Math.abs(document.documentElement.clientWidth-w)<2 && Math.abs(window.innerWidth-w)<2',arg=w,timeout=6500)
    except Exception:
        print('unstable size',engine,w,page.evaluate('()=>[innerWidth,innerHeight,document.documentElement.clientWidth,visualViewport.width]'));errors.append('size did not converge')
    page.wait_for_timeout(230)
    r=page.evaluate("""() => {
      const pick=s=>document.querySelector(s), box=e=>{if(!e)return null;const b=e.getBoundingClientRect();return [b.left,b.top,b.right,b.bottom].map(Math.round)};
      let f=pick('#folio-frame'), anchor=pick('#main.reading .reader:not([hidden]) .reader-banner')||pick('.hero .scene,.mast .scene');
      const main=pick('#main'), plain=document.documentElement.hasAttribute('data-reading'), home=!main.classList.contains('reading');
      if(plain&&home) anchor=pick('.hero,.mast');
      return {home,plain,frame:box(f),art:box(anchor), image:box(anchor?.querySelector('img')),seal:box(pick('#seal summary')), mode:pick('#seal').dataset.placeMode, cap:box(pick('#seal .seal-caption')), actual:document.documentElement.clientWidth, overflow:document.documentElement.scrollWidth-document.documentElement.clientWidth, n:document.querySelectorAll('#folio-frame').length, theme:document.documentElement.dataset.theme};
    }""")
    a=r['art'];f=r['frame'];s=r['seal']
    good=r['overflow']<=1 and (r['plain'] or (f and a and r['n']==1 and all(abs(a[i]-f[i])<=9 for i in range(4)) and f[2]>f[0] and f[3]>f[1]))
    pos=not r['home'] or (a and r.get('mode')=='art' and s[3]-s[1]>=43 and 10<=a[2]-s[2]<=74 and 12<=a[3]-s[3]<=56)
    pos=pos and abs(w-r['actual'])<2
    row=dict(engine=engine,staticMobile=static,width=w,height=h,route=route,ok=bool(good and pos),**r)
    checks.append(row)
    if not row['ok']: errors.append(row)
    if shot:
        page.screenshot(path=str(out/(engine+('-fixed' if static else '')+'-'+str(w)+'-'+(route[1:].replace('/','-') or 'home')+'.jpg')),quality=88)
with sync_playwright() as p:
 for engine in engines:
    b=getattr(p,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
    cases=[(820,1180,False),(390,844,False),(1440,900,False)]
    if engine=='webkit':
        # Playwright on GTK may report an old mobile layout after set_viewport_size.
        # Require exact geometry in fresh mobile orientations and separately resize a touch viewport.
        cases.extend([(820,1180,True),(390,844,True),(1180,820,True),(844,390,True)])
    for w,h,static in cases:
        c=b.new_context(viewport={'width':w,'height':h},locale='en-US',reduced_motion='reduce',has_touch=static or w<1000,**({'is_mobile':True} if (engine=='chromium' and w<1000) or static else {}))
        page=c.new_page(); page.set_default_timeout(60000)
        page.on('pageerror',lambda e:errors.append(str(e)[:220]))
        for route in ['', '#journal','#boards/feed']:
            page.goto(host+'/'+route,wait_until='domcontentloaded')
            if route: page.locator('.reader-banner').first.wait_for()
            page.evaluate('document.fonts.ready.then(()=>window.scrollTo(0,0))')
            view(True)
            if w<1000 and not static:
                w,h=h,w
                page.set_viewport_size(dict(width=w,height=h))
                view(route in ['','#journal'])
                w,h=h,w
                page.set_viewport_size(dict(width=w,height=h))
        c.close()
    b.close()
(out/'bounds.json').write_text(json.dumps({'cases':checks,'errors':errors},indent=1))
print('Checks, errors',len(checks),len(errors))
print(errors[:3])
if errors:sys.exit(1)
