"""Inspect the real theme menu and the visible screen frame with both UI languages.
Extra coverage of defaults on fresh devices. Browser viewports are not hardware."""
import argparse,json,os,re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

parser=argparse.ArgumentParser()
parser.add_argument('dest',type=Path)
parser.add_argument('--engines',nargs='+',choices=['chromium','webkit','firefox'],
                    default=['chromium','webkit','firefox'])
parser.add_argument('--widths',nargs='+',type=int)
args=parser.parse_args()
out=args.dest
origin=os.environ['TEST_URL']
if not __debug__ or not re.fullmatch(r'http://127\.0\.0\.1:[0-9]+',origin) or out.exists():
    raise ValueError('Use assertions, a new output folder and the throwaway preview server.')
out.mkdir(parents=True)
expected='vale king dream hunter xubu eileen ryoshi punk cipher gilgamesh enkidu shiba'.split()
sizes={360:800,390:844,412:915,768:1024,820:1180,844:390,915:412,1024:768,1180:820,1280:800,1440:900}
dimensions={'webkit':[390,844,820,1180],'chromium':[412,915,1440],'firefox':[768,1024,1280]}
record={'scope':'Fresh local viewports and both interface languages. No device claim.',
        'engines':{},'rows':[],'errors':[],'complete':False}
read=r"""async ({width,key,lang})=>{
    await document.fonts.ready;
    const $=s=>document.querySelector(s),r=n=>n.getBoundingClientRect(),d=document.documentElement;
    const scene=$('.hero .scene,.mast .scene'),engraving=$('#folio-frame');
    const pic=$('[data-scene-art]');
    await pic.decode().catch(()=>{});
    await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
    const a=r(scene),s=r($('#seal summary')),f=r(engraving),g=r($('#gate'));
    const edge=window.visualViewport;
    const x=edge?.offsetLeft||0,y=edge?.offsetTop||0;
    const margins=[f.left-x,f.top-y,x+(edge?.width||d.clientWidth)-f.right,
                        y+(edge?.height||d.clientHeight)-f.bottom];
    const round=n=>Math.round(n*10)/10,issues=[];
    const src=(pic.currentSrc||pic.src).split('/').pop();
    if(d.lang!==lang || d.dataset.theme!==key) issues.push('selection');
    if(!pic.naturalWidth || !pic.naturalHeight || !pic.complete || !src.includes(key))issues.push('image');
    if(d.clientWidth!==width || d.scrollWidth>d.clientWidth+1) issues.push('width');
    if(engraving.parentNode!==document.body || getComputedStyle(engraving).position!=='fixed'
        || getComputedStyle(engraving).pointerEvents!=='none' || engraving.querySelectorAll('svg.plate').length!==4
        || document.querySelectorAll('#folio-frame').length!==1
        ||f.width<=0||f.height<=0||margins.some(x=>x<1||x>9)
        ||Math.max(...margins)-Math.min(...margins)>1)issues.push('frame');
    if($('#seal').dataset.placeMode!=='art'||s.height<43||s.width<43||
       a.right-s.right<9||a.right-s.right>74||a.bottom-s.bottom<11||a.bottom-s.bottom>58||
       s.left<a.left||s.top<a.top||s.top<g.bottom-1)issues.push('seal');
    if(!$('#gate .choose-language')||!$('#theme-toggle')||!$('#plain-toggle'))issues.push('controls');
    return {issues,src,insets:margins.map(round),right:round(a.right-s.right),bottom:round(a.bottom-s.bottom)};
}"""
def run(browser,engine,w):
    h=sizes[w]
    mobile=engine!='firefox' and w<1280
    ctx=browser.new_context(viewport=dict(width=w,height=h),locale='en-US',has_touch=w<1280,
             reduced_motion='reduce',service_workers='block',**({'is_mobile':True} if mobile else {}))
    def allowed(route):
        url=urlsplit(route.request.url)
        if url.netloc==urlsplit(origin).netloc and route.request.method=='GET':
            return route.continue_()
        record['errors'].append('unexpected nonlocal read or write')
        return route.abort()
    ctx.route('**/*',allowed)
    p=ctx.new_page()
    p.set_default_timeout(30000)
    p.set_default_navigation_timeout(60000)
    p.on('pageerror',lambda e:record['errors'].append(str(e)[:100]))
    p.goto(origin+'/',wait_until='domcontentloaded')
    p.locator('#theme-toggle').wait_for()
    site=p.locator('body').get_attribute('data-entrance')
    def activate(css):
        btn=p.locator(css).first
        if w<1280:
            btn.tap()
        else:btn.click()
    try:
        for lang in ['en','ja']:
            if lang!='en':
                activate('#gate .choose-language')
                activate('[data-pick="ja"]')
                p.wait_for_function("document.documentElement.lang==='ja'")
            for key in expected:
                activate('#theme-toggle')
                activate('.visions [data-preset="'+key+'"]')
                p.locator('.theme-picker[open]').wait_for(state='detached')
                p.wait_for_function('id=>document.documentElement.dataset.theme===id',arg=key)
                p.evaluate('scrollTo(0,0)')
                row=p.evaluate(read,dict(width=w,key=key,lang=lang))
                record['rows'].append(dict(site=site,engine=engine,width=w,height=h,language=lang,preset=key,**row))
                if row['issues']:
                    p.screenshot(path=str(out/f'{engine}-{w}-{key}-{lang}.jpg'))
                    print(engine,w,lang,key,row,flush=True)
            print('measured',site,engine,w,lang,len(record['rows']),flush=True)
    except Exception:
        p.screenshot(path=str(out/f'{engine}-{w}-stopped.jpg'))
        raise
    finally:
        ctx.close()
        (out/'measurements.json').write_text(json.dumps(record,separators=(',',':'))+'\n')
with sync_playwright() as p:
    for engine in args.engines:
        browser=getattr(p,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
        record['engines'][engine]=browser.version
        try:
            for w in args.widths or dimensions[engine]:run(browser,engine,w)
        finally:browser.close()
expected_count=24*sum(len(args.widths or dimensions[e]) for e in args.engines)
bad=[r for r in record['rows'] if r['issues']]
print('Rows',len(record['rows']),'failed',len(bad),'errors',record['errors'][:2])
assert len(record['rows'])==expected_count and not bad and not record['errors']
record['complete']=True
(out/'measurements.json').write_text(json.dumps(record,separators=(',',':'))+'\n')
