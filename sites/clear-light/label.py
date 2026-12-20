"""Repeat PR 95's single-label check on exact local release workers.
Output contains aggregates for the requested label only. No real visitors.
"""
import os,sys,json,hashlib
from pathlib import Path
from types import SimpleNamespace
from playwright.sync_api import sync_playwright
import ink

if not __debug__: raise ValueError('Run with assertions enabled')
release,target=map(Path,sys.argv[1:3])
if target.exists(): raise ValueError('Use a fresh output file')
target.parent.mkdir(exist_ok=True,parents=True)
meta=json.loads((release/'release.json').read_text())
assert meta['edition'] in ('Reading 16 · In Clear Light','Reading 16.1 · In Clear Light','Reading 16.2 · In Clear Light','Reading 16.3 · In Clear Light')
ink.args=SimpleNamespace(release=release)
ink.pins={row['domain'].split('.')[-1]:row['worker'] for row in meta['sites']}
assert sorted(ink.pins)==['codes','tech']
engines=sys.argv[3:] or ['chromium','webkit','firefox']
assert len(set(engines))==len(engines) and set(engines)<=set(['chromium','webkit','firefox'])
report=ink.report=dict(scope='Local Worker. One opaque Japanese label on Vale. No device or full accessibility claim.',
    source=meta['revision'],stamp=meta['stamp'],label='gate.changes',text='変更点',coverage=96,
    widthBoundary=800,sheet={},results=[],errors=[],complete=False)
def save():
    target.write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n',encoding='utf8')

for site in ink.pins:
    css=(release/('cawmmunity.'+site)/'public/reading.css').read_bytes()
    report['sheet'][site]=hashlib.sha256(css).hexdigest()
    assert (Path(__file__).parent/'light.css').read_bytes().replace(b'\r\n',b'\n') in css

def check(engine,b,site,url,width):
    context,page=ink.window(b,width,url,engine)
    try:
        assert page.locator('meta[name=caw-version]').get_attribute('content')==meta['stamp']
        ink.instrument(page)
        page.locator('#theme-toggle').click()
        page.locator('.visions [data-preset="vale"]').first.click()
        page.locator('.theme-picker[open]').wait_for(state='detached')
        page.wait_for_function("document.documentElement.dataset.theme==='vale'")
        page.locator('[data-scene-art]').first.evaluate('async el=>{await el.decode();if(!el.naturalWidth)throw Error("art")}')
        ink.show(page,'ja')
        label=page.locator('[data-msg="gate.changes"]')
        assert label.count()==1 and label.is_visible() and label.text_content().strip()==report['text']
        geom=label.evaluate("""a=>{
          const r=a.getBoundingClientRect(),d=document.documentElement,f=document.querySelector('#folio-frame');
          const frame=f.getBoundingClientRect(),v=visualViewport,hero=document.querySelector('.hero, .mast');
          return {width:innerWidth,visible:r.top>=0&&r.bottom<=innerHeight&&r.left>=0&&r.right<=innerWidth,
            fixed:getComputedStyle(f).position==='fixed'&&f.parentElement===document.body,
            edges:[frame.left-v.offsetLeft,frame.top-v.offsetTop,v.width+v.offsetLeft-frame.right,v.height+v.offsetTop-frame.bottom].map(Math.round),
            overflow:d.scrollWidth-innerWidth,shade:!!getComputedStyle(hero).getPropertyValue('--letter-edge').trim()};
        }""")
        assert geom['visible'] and geom['width']==width and geom['overflow']<=1 and geom['fixed']
        assert all(3<=pos<=10 for pos in geom['edges']) and geom['shade']==(width>800)
        sample=ink.inspect(page,label=report['label'])
        parts=sample['segments']
        assert parts and not sample['skipped'] and all(v['threshold']==4.5 for v in parts)
        row=dict(site=site,engine=engine,version=b.version,**geom,
            minimum=round(min(v['smallest'] for v in parts),5),
            below=sum(v['below'] for v in parts),samples=sum(v['samples'] for v in parts))
        assert row['samples']>0
        report['results'].append(row)
        save()
        print(site,engine,width,row['minimum'],row['below'],row['samples'],flush=True)
    finally:
        context.close()

with sync_playwright() as pw:
    for engine in engines:
        b=getattr(pw,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
        try:
            for site in ['tech','codes']:
                with ink.serve(site) as url:
                    for w in [800,801]:
                        check(engine,b,site,url,w)
        finally:
            b.close()
assert len(report['results'])==len(engines)*4 and not report['errors']
assert all(v['below']==0 for v in report['results'])
report['complete']=True
save()
