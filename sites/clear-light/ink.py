"""Reading 15/16. Sample the same solid glyphs as reader-review/art_check.py on the deployed Worker bytes.
For loopback copies only. The instrument lives in one tab's CSS object model.
"""
import argparse,contextlib,hashlib,io,json,os,re,subprocess
from pathlib import Path
from playwright.sync_api import sync_playwright
import numpy as np
from PIL import Image
from urllib.parse import urlsplit

HERE=Path(__file__).resolve().parent
presets='vale king dream hunter xubu eileen ryoshi punk cipher gilgamesh enkidu shiba'.split()
widths=[390,795,796,800,801,1024,1440,1920]
langs=['en','ja','fa','es']

@contextlib.contextmanager
def serve(site):
    worker=args.release/('cawmmunity.'+site)/'dist/server/index.js'
    assert hashlib.sha256(worker.read_bytes()).hexdigest()==pins[site]
    with subprocess.Popen(['node',str(HERE/'preview.mjs'),str(args.release),'0',site],
                          stdout=subprocess.PIPE,text=True) as child:
        try:
            href=child.stdout.readline().strip()
            assert re.fullmatch(r'http://127\.0\.0\.1:[0-9]+',href)
            yield href
        finally:
            child.terminate()
            child.wait(timeout=8)

def show(page,lang):
    page.evaluate('window.scrollTo({top:0, behavior:"instant"})')
    page.locator('dialog[open]').first.wait_for(state='hidden')
    if page.locator('html').get_attribute('lang')!=lang:
        page.locator('#gate .choose-language').first.click()
        page.locator('[data-pick="'+lang+'"]').first.click()
    page.wait_for_function('x=>document.documentElement.lang===x',arg=lang)
    assert page.locator('html').get_attribute('dir')==('rtl' if lang=='fa' else 'ltr')
    page.evaluate('document.fonts.ready')
    page.evaluate('()=>new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))')

def window(browser,w,origin,engine):
    ctx=browser.new_context(viewport={'width':w,'height':844 if w==390 else 900},
        reduced_motion='reduce',locale='en-US',has_touch=w<800,
        **({'is_mobile':True} if engine!='firefox' and w==390 else {}))
    def check(route):
        if route.request.method=='GET' and route.request.url.startswith(origin+'/'):return route.continue_()
        report['errors'].append('unexpected request')
        route.abort()
    ctx.route('**/*',check)
    page=ctx.new_page()
    page.on('pageerror',lambda e:report['errors'].append(type(e).__name__))
    page.set_default_timeout(85000)
    page.goto(origin+'/',wait_until='domcontentloaded')
    page.locator('#gate[data-ready=true]').wait_for()
    page.locator('#caw-intro').wait_for(state='hidden')
    return ctx,page

def large(page,engine,site):
    page.evaluate("document.documentElement.style.setProperty('font-size','32px','important')")
    for lang in ['ja','es','en','fa']:
        show(page,lang)
        for mode in ['art','paper']:
            if mode=='paper':page.locator('#plain-toggle').click()
            page.evaluate('document.fonts.ready')
            page.wait_for_timeout(250)
            check=page.evaluate("""()=>{
              const d=document.documentElement,g=document.querySelector('#gate');
              const visible=el=>el.getClientRects().length&&getComputedStyle(el).visibility==='visible'
              const controls=[...document.querySelectorAll('select,#paper-mode, .edition-row button, #gate button')].filter(visible)
              const off=controls.map(el=>el.getBoundingClientRect()).filter(r=>r.left< -1||r.right>d.clientWidth+1)
              return {root:getComputedStyle(d).fontSize,width:d.clientWidth,scroll:d.scrollWidth,
                      header:g.scrollWidth, checked:controls.length,overflow:off.length,
                      selects:controls.filter(el=>el.localName==='select').map(el=>[Math.floor(el.getBoundingClientRect().left),Math.ceil(el.getBoundingClientRect().right)])}
            }""")
            healthy=check['width']==390 and check['scroll']==390 and check['header']<=390 and check['root']=='32px' and check['overflow']==0 and check['checked']>=3
            report['large'].append(dict(site=site,engine=engine,lang=lang,mode=mode,ok=healthy,**check))
            if mode=='paper':page.locator('#plain-toggle').click()
    print('large',site,engine,len(report['large']),sum(not a['ok'] for a in report['large']),flush=True)
    save()

def instrument(page):
    page.evaluate("""()=>{
      const sheet=[...document.styleSheets].filter(s=>s.href&&new URL(s.href).origin===location.origin).at(-1)
      for(const color of ['transparent','black','white']){
        const sel='html[data-caw-sample="'+color+'"]'
        sheet.insertRule(sel+' *{ -webkit-text-fill-color:'+color+' !important; text-shadow:none !important; transition:none !important; }',sheet.cssRules.length);
      }
    }""")

# The style applies only during each browser screenshot. Never write the pixels.
layout=r"""async () => {
  await document.fonts.ready
  window.scrollTo({top:0,behavior:"instant"})
  await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))
  const panel=document.querySelector('dialog[open]') || document.body
  const ctx=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
  const color = value=>{
    if(!CSS.supports('color',value))return 'unknown'
    ctx.clearRect(0,0,1,1)
    ctx.fillStyle=value
    ctx.fillRect(0,0,1,1)
    const [r,g,b,a]=ctx.getImageData(0,0,1,1).data
    return a===255?'rgb('+r+', '+g+', '+b+')':value
  }
  const w=document.createTreeWalker(panel,NodeFilter.SHOW_TEXT)
  const list=[]
  for(let n;n=w.nextNode();) {
    if(!n.nodeValue.trim())continue
    const el=n.parentElement
    const s=getComputedStyle(el),fill=color(s.webkitTextFillColor)
    if(el.closest('script,style,svg,option,template')||s.visibility!=='visible')continue
    let special=false
    for(let node=el;node;node=node.parentElement) {
      const t=getComputedStyle(node)
      if(t.opacity!=='1'||t.mixBlendMode!=='normal'||t.filter!=='none')special=true
    }
    const r=new Range()
    r.selectNodeContents(n)
    for(const rect of r.getClientRects()){
      const x=Math.max(0,Math.floor(rect.left)), y=Math.max(0,Math.floor(rect.top))
      const e=Math.min(innerWidth,Math.ceil(rect.right)),b=Math.min(innerHeight,Math.ceil(rect.bottom))
      if(e<=x+2||b<=y+2)continue
      const hit=document.elementFromPoint((x+e)/2,(y+b)/2)
      if(!hit||!(el.contains(hit)||hit.contains(el)))continue
      const k=el.dataset.msg||el.dataset.access||el.id||el.localName+'.'+(el.classList[0]||'')
      list.push({k,x,y,e,b,fill,size:parseFloat(s.fontSize),weight:parseFloat(s.fontWeight),special})
    }
  }
  return list
}"""
weights=np.array([.2126,.7152,.0722])
table=np.arange(256)/255
table=np.where(table<=.04045,table/12.92,((table+.055)/1.055)**2.4)
def lum(rgb):return table[rgb]@weights


def inspect(page,*,label=None):
    records=page.evaluate(layout)
    buffers=[]
    for color in ('transparent','black','white'):
        fill=page.evaluate("""async c=>{
          document.documentElement.dataset.cawSample=c
          await new Promise(ok=>requestAnimationFrame(ok))
          return getComputedStyle(document.querySelector('.choose-language')).webkitTextFillColor
        }""",color)
        assert fill=={'transparent':'rgba(0, 0, 0, 0)','black':'rgb(0, 0, 0)','white':'rgb(255, 255, 255)'}[color],(color,fill)
        data=page.screenshot(animations='disabled',scale='css',caret='hide')
        with Image.open(io.BytesIO(data)) as img:
            buffers.append(np.asarray(img,dtype=np.int16)[:,:,:3])
    page.evaluate("delete document.documentElement.dataset.cawSample")
    background,black,white=buffers
    # Ignore subpixel edges and unpainted space. Use the actual background
    # at substantial glyph coverage and the declared opaque color.
    mask=(white[:,:,1]-black[:,:,1])>=96
    observations=[]
    skipped={}
    for r in records:
        x,y,e,b=[r[k] for k in ['x','y','e','b']]
        selected=mask[y:b,x:e]
        match=re.fullmatch(r'rgb\((\d+), (\d+), (\d+)\)',r['fill'])
        why='opacity or filter' if r['special'] else ('paint' if not match else ('no sample' if not selected.any() else ''))
        if why:
            skipped.setdefault(why,[]).append(r['k'])
            continue
        fg=np.array(list(map(int,match.groups())))
        a=lum(fg)
        pixels=background[y:b,x:e][selected]
        z=lum(pixels)
        factors=(np.maximum(z,a)+.05)/(np.minimum(z,a)+.05)
        limit=3 if r['size']>=24 or r['size']>=14*96/72 and r['weight']>=700 else 4.5
        observations.append(dict(tag=r['k'],smallest=float(factors.min()),threshold=limit,
            below=int((factors<limit).sum()),samples=len(z),rect=[x,y,e,b],fill=r['fill']))
    assert observations and any(r['samples']>10 for r in observations),(len(records),records[:2],skipped,int(mask.sum()))
    low=[r for r in observations if r['below']]
    if label is not None:
        selected=[r for r in observations if r['tag']==label]
        return dict(segments=selected,skipped=[why for why,group in skipped.items() if label in group])
    return {'measuredRuns':len(observations),'pixels':sum(x['samples'] for x in observations),
            'min':min(x['smallest'] for x in observations),'review':low,
            'skipped':{k:sorted(set(v)) for k,v in skipped.items()}}

def save():
    args.out.write_text(json.dumps(report,ensure_ascii=False,separators=(',',':'))+'\n')

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('release',type=Path)
    p.add_argument('out',type=Path)
    p.add_argument('--large',action='store_true')
    p.add_argument('--sample',action='store_true')
    p.add_argument('--require-clear',action='store_true')
    p.add_argument('--sites',nargs='+',choices=['tech','codes'],default=['tech','codes'])
    p.add_argument('--widths',nargs='+',type=int,default=widths)
    p.add_argument('--presets',nargs='+',choices=presets,default=presets)
    args=p.parse_args()
    pair=json.loads((args.release/'release.json').read_text())
    assert pair['edition'] in ('Reading 15 · The Outer Frame','Reading 16 · In Clear Light','Reading 16.1 · In Clear Light','Reading 16.2 · In Clear Light','Reading 16.3 · In Clear Light')
    pins={r['domain'].split('.')[-1]:r['worker'] for r in pair['sites']}
    assert len(pins)==2
    assert all(300<=w<=2560 for w in args.widths)
    assert all(len(set(x))==len(x) for x in [args.sites,args.widths,args.presets])
    widths=args.widths
    presets=args.presets
    if not __debug__ or args.out.exists(): raise ValueError('Fresh destination and active assertions required')
    report={'scope':'Reading 15/16 localhost copies. CSS 32px and sampled first-screen solid glyphs are separate. Hardware and full accessibility not assessed.',
            'workers':pins,'engines':{},'large':[],'results':[],'errors':[],'complete':False}
    with sync_playwright() as pw:
        for engine in (['chromium','webkit','firefox'] if args.large else ['chromium']):
            b=getattr(pw,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
            report['engines'][engine]=b.version
            try:
                for site in args.sites:
                    with serve(site) as url:
                        cases=([390] if args.large else [1024] if args.sample else widths)
                        for w in cases:
                            ctx,q=window(b,w,url,engine)
                            try:
                                if args.large:
                                    large(q,engine,site)
                                    continue
                                instrument(q)
                                for key in (['hunter'] if args.sample else presets):
                                    q.locator('#theme-toggle').click()
                                    q.locator('.visions [data-preset="'+key+'"]').first.click()
                                    q.locator('.theme-picker[open]').wait_for(state='detached')
                                    q.wait_for_function('k=>document.documentElement.dataset.theme===k',arg=key)
                                    q.locator('[data-scene-art]').first.evaluate('async el=>{await el.decode();if(!el.naturalWidth)throw Error("art")}')
                                    for lang in langs:
                                        show(q,lang)
                                        result=inspect(q)
                                        report['results'].append(dict(site=site,width=w,theme=key,lang=lang,**result))
                                    save()
                            finally:ctx.close()
                            print(site,w,len(report['results']),sum(len(a['review']) for a in report['results']),flush=True)
            finally:b.close()
    assert not report['errors']
    if args.large:
        assert len(report['large'])==24*len(args.sites) and all(r['ok'] for r in report['large'])
    else:
        assert len(report['results'])==len(args.sites)*len(langs)*(1 if args.sample else len(presets)*len(widths))
        print(len(report['results']),sum(r['measuredRuns'] for r in report['results']),'runs',
              sum(len(r['review']) for r in report['results']),'flags')
    report['complete']=True
    save()
    if args.require_clear and any(r['review'] for r in report['results']):raise SystemExit('Inspect flagged runs')
