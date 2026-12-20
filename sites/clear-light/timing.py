"""Exercise the actual tab invitation against an isolated loopback host.

Use a controlled wall clock and document clock, with a real trusted click.
No real accounts, saved browsers, external connections or secret values.
"""
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
import json, os, re, subprocess, sys

if not __debug__: raise ValueError('Enable assertions for this check')
here=Path(__file__).resolve().parent
release,out=map(Path,sys.argv[1:3])
meta=json.loads((release/'release.json').read_text())
out.mkdir(parents=True,exist_ok=False)
prior=meta['edition']=='Reading 16.1 · In Clear Light'
assert prior or meta['edition'] in ('Reading 16.2 · In Clear Light','Reading 16.3 · In Clear Light')
report={'stamp':meta['stamp'],'scope':'Two scripted clocks, fictional host, local browsers only. No live account or hardware claim.','baseline':prior,'browsers':[],'complete':False}

def save():
    (out/'measurements.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')

# First figure is time spent away. Next figures are the ages at the click
# measured from the initial tap (wall) and from arrival (monotonic).
cases=[
    ('ordinary',4000,5100,1100,True),
    ('rollback',500,-1362,867,not prior),
    ('last millisecond',295000,299999,4999,True),
    ('expired after rollback',500,-1362,299500,False),
    ('away time counts',295000,297000,5000,False),
    ('wall reached deadline',500,300000,500,False),
    ('stale on arrival',300000,300000,0,False),
    ('rollback on return',-1763,-1549,213,not prior),
    ('return age survives rollback',-1763,2000,299284,False),
    ('browser time reset on return',559,800,241,True),
    ('reset cannot extend lifetime',559,900,299441,False),
    ('future browser marker',100,500,500,False),
    ('both clocks reversed',-2,300,200,False),
    ('browser disagreement exceeds window',500,600,300,False),
    ('earlier departure counts',297500,299950,0,False),
    ('future legacy marker',-1,500,500,False),
    ('ordinary legacy return',500,1250,750,True),
    ('malformed browser marker',500,1250,750,False),
    ('browser deadline on arrival',540,540,0,False),
    ('out of range correction',-300000,0,0,False),
    ('copied into another tab',500,1200,700,False),
    ('logout during prompt',500,1200,700,False),
    ('scripted click',500,1200,700,False),
    ('reloaded prompt',500,1200,700,False),
    ('document clock moved backwards',500,1200,-50,False),
]
# The old release did not bound document time. Its sole purpose here is to
# reproduce the rejected valid click, without asserting the new behavior.
if prior: cases=[c for c in cases if c[0] in ('ordinary','rollback','rollback on return')]
for engine in sys.argv[3:] or ['chromium','webkit','firefox']:
    assert engine in ('chromium','webkit','firefox')
    with subprocess.Popen(['node',str(here/'preview.mjs'),str(release),'0','tech'],stdout=subprocess.PIPE,text=True) as server:
        try:
            base=server.stdout.readline().strip()
            assert re.fullmatch(r'http://127\.0\.0\.1:\d+',base)
            with sync_playwright() as pw:
                br=getattr(pw,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
                tests=[]
                report['browsers'].append({'browser':engine,'version':br.version,'checks':tests})
                for name,old,wall,elapsed,expected in cases:
                    print(engine,name,flush=True)
                    ctx=br.new_context(reduced_motion='reduce',service_workers='block',
                        viewport={'width':390 if engine=='webkit' else 1280,'height':844})
                    ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base+'/') else r.abort())
                    # Override page time, never the worker, browser clock or click delivery.
                    away={'rollback on return':716,'return age survives rollback':716,
                          'browser time reset on return':-1919,'reset cannot extend lifetime':-1919,
                          'both clocks reversed':-1,'browser disagreement exceeds window':-299500,
                          'browser deadline on arrival':300000}.get(name,max(0,old))
                    ctx.add_init_script("""(()=>{
                      const at=1797300000000;
                      let wall=location.search.includes('journal-entry=')?AWAY:0, tick=100;
                      const returned=location.search.includes('journal-entry=');
                      const key='caw.journal.return.2';
                      if(returned && sessionStorage.getItem(key)){
                        const data=JSON.parse(sessionStorage.getItem(key));
                        if(LEGACY)delete data.window;
                        if(BAD)data.at=null;
                        if(FUTURE)data.at=at+101;
                        sessionStorage.setItem(key,JSON.stringify(data));
                      }
                      Object.defineProperty(performance,'timeOrigin',{value:at-100+(returned?TICK:OFFSET)});
                      Date.now=()=>at+wall;
                      Object.defineProperty(performance,'now',{value:()=>tick});
                      window.setTestTime=([w,t])=>{ wall=w; tick=100+t; };
                    })();""".replace('AWAY',str(old)).replace('TICK',str(away))
                        .replace('LEGACY',json.dumps('legacy' in name)).replace('BAD',json.dumps('malformed' in name))
                        .replace('FUTURE',json.dumps(name=='future browser marker'))
                        .replace('OFFSET',str(-2500 if name=='earlier departure counts' else 0)))
                    entries=[]
                    errors=[]
                    def page():
                        p=ctx.new_page()
                        p.set_default_timeout(30000)
                        p.set_default_navigation_timeout(60000)
                        p.on('pageerror',lambda e:errors.append(type(e).__name__))
                        def track(req):
                            if urlsplit(req.url).path=='/api/flock':
                                assert req.method=='GET'
                                v=req.headers.get('x-caw-view')
                                entries.append('entry' if v=='enter' else 'guest' if v=='public' else 'personal')
                        p.on('request',track)
                        return p
                    p=page()
                    p.goto(base+'/#journal/profile')
                    p.locator('.commons .guest').first.wait_for(state='attached')
                    p.locator('.commons a[href^="/signin-with-chatgpt"]').first.click()
                    fixture=p.get_by_text('nightferry',exact=True)
                    if name=='copied into another tab':
                        # Same host session, no opener and no pending local gesture.
                        dest=fixture.evaluate('a=>a.href')
                        p=page()
                        p.goto(dest)
                    else:
                        fixture.click()
                    p.wait_for_load_state('load')
                    p.wait_for_function("!document.hidden && !!document.querySelector('.commons')")
                    yes=p.locator('[data-local-continue]')
                    prompted=name not in ('copied into another tab','stale on arrival','future browser marker',
                        'future legacy marker','malformed browser marker','browser deadline on arrival','out of range correction')
                    if name in ('both clocks reversed','browser disagreement exceeds window','earlier departure counts'):
                        prompted=False
                    if prior and name=='rollback on return':prompted=False
                    if prompted:
                        yes.wait_for()
                        assert 'journal-entry' not in p.url
                        assert not p.evaluate("()=>sessionStorage.getItem('caw.journal.return.2')")
                        assert not p.locator('.profile-editor,#pen-name,[data-act=export],a[href^="/signout-with-chatgpt"]').count()
                        assert all(x=='guest' for x in entries)
                        p.evaluate('v=>window.setTestTime(v)',[wall,elapsed])
                        if name=='logout during prompt':
                            p.evaluate("()=>localStorage.setItem('caw.journal.forget.1',crypto.randomUUID())")
                        if name=='scripted click':
                            yes.evaluate("e=>e.click()")
                        elif name=='reloaded prompt':
                            p.reload()
                        else:
                            yes.click()
                    yes.wait_for(state='detached')
                    if expected:
                        p.locator('#pen-name').wait_for()
                        assert p.locator('#pen-name').input_value()=='nightferry'
                        assert p.locator('a[href^="/signout-with-chatgpt"]').count()
                    else:
                        p.locator('.commons .guest').first.wait_for(state='attached')
                        p.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))')
                        assert not p.locator('[data-local-choice],.profile-editor,#pen-name,#ink,[data-act=export],a[href^="/signout-with-chatgpt"]').count()
                        assert 'journal-entry' not in p.url
                        assert all(x=='guest' for x in entries),entries
                    assert entries.count('entry')==int(expected) and not errors,(name,entries,errors)
                    tests.append({'case':name,'wallAtReturnMs':old,'browserAtReturnMs':away,'wallAtClickMs':wall if prompted else None,
                        'documentElapsedMs':elapsed if prompted else None,'entryRequests':entries.count('entry'),'guest':not expected})
                    ctx.close()
                    save()
                br.close()
        finally:
            server.terminate()
            server.wait(timeout=12)
report['complete']=True
save()
print('PASS',sum(len(b['checks']) for b in report['browsers']))
