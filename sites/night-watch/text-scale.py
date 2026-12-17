"""Local reader test for the header at doubled default text size, not native Safari zoom."""
import os,json,sys,re
from pathlib import Path
from playwright.sync_api import sync_playwright
origin=os.environ['TEST_URL']
assert re.fullmatch(r'http://127\.0\.0\.1:[0-9]+',origin)
dest=Path(sys.argv[1])
dest.mkdir(parents=True,exist_ok=True)
out={'scope':'Local CSS text zoom approximation. No native accessibility claim.','physical':False,'cases':[],'errors':[]}
measure="""() => {
 const g=document.querySelector('#gate'), de=document.documentElement,
   rect=el=>el.getBoundingClientRect(), box=rect(g), width=de.clientWidth,
   visible=el=>el&&!el.hidden&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden';
 const names=['.brand','.choose-language','#theme-toggle','#plain-toggle','#paper-mode','#seal>summary'];
 const nodes=names.map(s=>g.querySelector(s)).filter(visible);
 const problems=[];
 const one=el=>el.id||el.classList[0]||el.tagName;
 const pairs=[];
 for(const [i,a] of nodes.entries()){
    const r=rect(a), key=one(a);
    if(r.width<43||r.height<43)problems.push(key+' small target');
    if(r.left<-1||r.right>width+1)problems.push(key+' outside viewport');
    if((a.matches('button,.brand')&&a.scrollWidth>a.clientWidth+2))problems.push(key+' text overflow');
    if(a.matches('button,.brand')&&(r.top<box.top-1||r.bottom>box.bottom+1))problems.push(key+' outside header');
    for(const b of nodes.slice(i+1)){
       const s=rect(b);
       if(Math.min(r.right,s.right)>Math.max(r.left,s.left)+1&&
          Math.min(r.bottom,s.bottom)>Math.max(r.top,s.top)+1)
          problems.push(key+' overlaps '+one(b));
    }
    pairs.push([key,...[r.x,r.y,r.width,r.height].map(Math.round)]);
 }
 const mark=g.querySelector('.translation-flag');
 const draft=!!visible(mark);
 if(draft){
    const r=rect(mark);
    const label=rect(g.querySelector('.choose-language bdi'));
    if(r.top<label.bottom-.5)problems.push('draft overlaps language');
    const target=rect(g.querySelector('.choose-language'));
    if(r.left<target.left-1||r.right>target.right+1||r.top<target.top-1||r.bottom>target.bottom+1)problems.push('draft outside language control');
    if(r.left<-1||r.right>width+1||r.bottom>box.bottom+1||mark.scrollWidth>mark.clientWidth+1)problems.push('draft clipped');
    for(const n of nodes.filter(n=>!n.matches('.choose-language'))){
      const s=rect(n);
      if(Math.min(r.right,s.right)>Math.max(r.left,s.left)+2&&Math.min(r.bottom,s.bottom)>Math.max(r.top,s.top)+2) problems.push('draft overlaps '+one(n));
    }
 }
 if(g.scrollWidth>g.clientWidth+2) problems.push('header width');
 if(de.scrollWidth>width+1) problems.push('page width');
 if(!draft&&de.lang!=='en')problems.push('draft missing');
 return {width,pageWidth:de.scrollWidth,header:Math.round(box.height),root:parseFloat(getComputedStyle(de).fontSize),lang:de.lang,draft,problems,pairs};
}"""
def shot(label):
    page.screenshot(path=str(dest/(label+'.jpg')),quality=86,timeout=45000)
def check(lang,part):
    page.evaluate("document.fonts.ready.then(()=>window.scrollTo(0,0))")
    page.wait_for_timeout(300)
    result=page.evaluate(measure)
    if abs(result['root']-32)>0.25 or result['lang']!=lang or result['width']!=w:
        result['problems'].append('wrong test geometry')
    result.update(engine=engine,part=part,designWidth=w)
    out['cases'].append(result)
    label=f'{engine}-{w}-{lang}-{part}'
    if result['problems']:
        print(label,result['problems'],result['pairs'],flush=True)
    if result['problems'] or (w in [390,820] and lang in ['ja','es','fa'] and part=='art'):
        shot(label)
    (dest/'text-scale.json').write_text(json.dumps(out,indent=1)+'\n')
with sync_playwright() as p:
 for engine in (sys.argv[2:] or ['chromium','webkit','firefox']):
    engine=engine.lower()
    br=getattr(p,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
    try:
     for w in [390,320,820]:
        c=br.new_context(viewport={'width':w,'height':970},locale='en-US',has_touch=True,
             reduced_motion='reduce',**({'is_mobile':True} if engine!='firefox' else {}))
        page=c.new_page()
        page.set_default_timeout(30000)
        page.set_default_navigation_timeout(60000)
        page.on('pageerror',lambda e:out['errors'].append(str(e)[:180]))
        page.goto(origin+'/',wait_until='domcontentloaded')
        page.locator('#theme-toggle').wait_for()
        page.evaluate("document.documentElement.style.setProperty('font-size','200%','important')")
        for lang in ['ja','es','fa','ar','en']:
            page.locator('#gate .choose-language').first.click()
            pick=page.locator('[data-pick="'+lang+'"]').first
            if lang!='en':assert pick.locator('[data-msg="globe.draft"]').is_visible()
            pick.click()
            page.wait_for_function('l=>document.documentElement.lang===l',arg=lang)
            check(lang,'art')
            if w==390:
                page.locator('#plain-toggle').click()
                check(lang,'paper')
                page.locator('#plain-toggle').click()
        c.close()
        print(engine,w,len(out['cases']),flush=True)
    finally:
        br.close()
errors=sum(bool(row['problems']) for row in out['cases'])
print('Measured',len(out['cases']),'failing',errors,'errors',out['errors'][:2])
if errors or out['errors']:sys.exit(1)
