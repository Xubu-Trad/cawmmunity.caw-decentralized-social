"""Read-only, signed-out local contrast sample. No screen images or user text go into the report."""
import argparse, hashlib, io, json, re, sys
from pathlib import Path

import tempfile,shutil,contextlib
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright, expect

p=argparse.ArgumentParser()
p.add_argument('preview',type=Path)
p.add_argument('out',type=Path)
p.add_argument('--sample',action='store_true')
p.add_argument('--require-clear',action='store_true')
args=p.parse_args()
if args.out.exists() or not __debug__:raise ValueError('fresh output and assertions required')
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'reading'))
from screens import service,fixture,legacy,switch,LANGUAGES,read

def verify(path):
    sha=lambda f:hashlib.sha256(f.read_bytes()).hexdigest()
    pin=sha(path/'SHA256SUMS')
    assert pin in ('84364d129748488d64c2d8002f3091d66f6ef42010c14ef7feb1087fb2ceffef',
                   'e682904ed429bd9330fd2d0f5a4596788e6075fb4f022027809d9c813af29355',
                   'f07ebb6d1ae07387f96969d0b1b3648eae871c6efc75bbb3fd22e8d4e35ddb6f',
                   'ff57b3dea4881c423054892a5efb9d4963a93355cfa2359321d3dbc211362c13',
                   'a46149dc8c2a71d73039904e0f3b584cd4c5e505bcdf54db004bfdbecc901249',
                   'a958394f6dcf634ba0d708a23ecf5b5cc9e81592f3131cd9fe180379dec5d7ad')
    for line in (path/'SHA256SUMS').read_text().splitlines():
        digest,file=line.split('  ')
        assert sha(path/file)==digest
    return pin

# Limit the test to text that has a visible unoccluded sample in the first viewport.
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
@contextlib.contextmanager
def measured(preview):
    # The normal policy stays intact. Add a narrowly scoped measuring rule to
    # the local stylesheet of a disposable copy. No source file is edited.
    with tempfile.TemporaryDirectory() as tmp:
        copy=Path(tmp)/'local'
        # Copy the inventory only. No extra local files belong on the server.
        for row in (preview/'SHA256SUMS').read_text().splitlines():
            digest,key=row.split('  ')
            assert re.fullmatch(r"cawmmunity\.(tech|codes)/[A-Za-z0-9_./-]+",key) and ".." not in Path(key).parts
            dest=copy/key
            dest.parent.mkdir(parents=True,exist_ok=True)
            shutil.copyfile(preview/key,dest)
            assert hashlib.sha256(dest.read_bytes()).hexdigest()==digest
        for folder in ('cawmmunity.tech','cawmmunity.codes'):
            sheet=copy/folder/'reading.css'
            with sheet.open('a',encoding='utf8') as f:
                for paint in ('transparent','black','white'):
                    f.write('\nhtml[data-caw-sample="'+paint+'"] *{ -webkit-text-fill-color:'+paint+' !important; text-shadow:none !important; transition:none !important; }\n')
        with service(copy) as url:
            yield url

def inspect(page):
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
    return {'measuredRuns':len(observations),'pixels':sum(x['samples'] for x in observations),
            'min':min(x['smallest'] for x in observations),'review':low,
            'skipped':{k:sorted(set(v)) for k,v in skipped.items()}}

report={'scope':'approximate visible solid text in first viewport, local copy with temporary glyph-only test stylesheet, no AA certification',
        'inventory':verify(args.preview),'results':[],'errors':[]}
try:
    with sync_playwright() as p, measured(args.preview) as origin:
        browser=p.chromium.launch()
        report['engine']=browser.version
        try:
            for width in (390,1440):
                issues=[]
                page=fixture(browser,origin,width,issues)
                for i,key in enumerate(legacy['themes']):
                    if args.sample and i:break
                    for site in ('','codes.html'):
                        page.goto(origin+'/'+site+'?theme='+key+('&sigil=5' if key=='hunter' else ''))
                        expect(page.locator('html')).to_have_attribute('data-theme',key)
                        image=page.locator('[data-scene-art]').first
                        image.evaluate('async el=>{await el.decode();if(!el.naturalWidth)throw Error("art")}')
                        for lang in (['en','fa'] if args.sample else LANGUAGES):
                            switch(page,lang)
                            v=inspect(page)
                            report['results'].append(dict(width=width,theme=key,lang=lang,site=site or 'index.html',**v))
                        read(page,issues)
                legacy['finish'](page,issues)
                assert not issues,issues[:2]
        finally:browser.close()
    assert len(report['results'])==(8 if args.sample else 160)
except Exception as exc:
    report['errors'].append(str(exc).splitlines()[0][:180])
    raise
finally:
    args.out.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
    rows=report['results']
    print(len(rows),'surfaces',sum(x['measuredRuns'] for x in rows),'measured text runs',sum(len(x['review']) for x in rows),'for review')
    if rows:print('lowest sample',min(r['min'] for r in rows))
if args.require_clear and any(r['review'] for r in rows):
    raise SystemExit('INCOMPLETE. Inspect the flagged text and background in the indicated views.')
