"""Run the unchanged guest, hosted-member and artwork cases plus guide checks.
Use browser contexts with test-only SQL and disposable header identities.
"""
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
import argparse
import os
import json
import runpy

HERE=Path(__file__).resolve().parent
OLD=HERE.parent/'access'
tests=runpy.run_path(str(OLD/'test-browser.py'))
origins=runpy.run_path(str(OLD/'test-origins.py'))
entries=json.loads((HERE/'entries.json').read_text())
for key,(en,ja) in entries.items():
    tests['locales']['en']['edition.'+key]=en
    tests['locales']['ja']['edition.'+key]=ja

# On the English route the static lang attribute and .mast exist even
# before the linked sheets and translated controls finish loading. Keep
# the original size/overflow audit intact and require all styles as well.
def ready_layout(page, label):
    if label == 'guide':
        page.wait_for_load_state('load')
        expect(page.locator('#shortcuts .trail')).to_be_visible()
        sheets = page.evaluate("""async () => {
          await document.fonts.ready;
          return Array.from(document.querySelectorAll('link[rel=stylesheet]'),
              link => link.sheet?.cssRules?.length ? link.getAttribute('href') : null);
        }""")
        assert sheets == ['style.css','town.css','motion.css','veil.css','access.css','edition.css'], sheets
        for locator in ['.language [data-language=en]', '.language [data-language=ja]', '#reading-mode']:
            button=page.locator(locator)
            expect(button).to_be_visible()
            size=button.evaluate("el=>[el.getBoundingClientRect().height,el.offsetHeight,getComputedStyle(el).minHeight]")
            assert size[0]>=40 and size[1]>=44, (locator,size)
    tests['fits'](page, label)

# Run only this copy of the existing guest journey with the added checks.
# Keep the original test module, messages, assertions and file digests.
from types import FunctionType
guest=tests['guest']
tests['guest']=FunctionType(guest.__code__,dict(guest.__globals__,fits=ready_layout),guest.__name__)

def deferred(browser,origin,width,shots):
    # Make the early, usually sub-second gap reproducible. Neither new
    # document should expose an enabled control that can lose a click.
    for path in ['/index.html','/codes.html']:
        page=browser.new_page(viewport={'width':width,'height':850},reduced_motion='reduce')
        issues=[]
        page.on('pageerror',lambda error:issues.append(str(error)))
        held=[]
        page.route('**/i18n.js',lambda route:held.append(route))
        try:
            page.goto(origin+path,wait_until='commit')
            button=page.locator('header [data-language=ja]')
            expect(button).to_be_visible()
            expect(button).to_be_disabled()
            page.wait_for_function("document.readyState !== 'loading'")
            assert len(held)==1, len(held)
            assert page.evaluate("Array.from(document.querySelectorAll('button[data-language]')).every(el=>el.disabled)")
            held.pop().continue_()
            expect(button).to_be_enabled()
            button.click()
            expect(page.locator('html')).to_have_attribute('lang','ja')
            expect(button).to_have_attribute('aria-pressed','true')
            page.wait_for_load_state('load')
            expect(page.locator('html')).to_have_attribute('lang','ja')
            assert not issues,issues
        finally:
            for route in held: route.abort()
            page.close()

def open_panel(page,opener):
    panel=page.locator('dialog.guide-sheet')
    opener.focus()
    y=page.evaluate('scrollY')
    opener.press('Enter')
    expect(panel).to_be_visible()
    expect(panel.locator('button')).to_be_focused()
    expect(panel.locator('li')).to_have_count(3)
    tests['fits'](page,'foreground')
    page.keyboard.press('Escape')
    expect(panel).not_to_be_visible()
    expect(opener).to_be_focused()
    assert abs(page.evaluate('scrollY')-y)<=1
    opener.click()
    expect(panel).to_be_visible()
    panel.locator('button').click()
    expect(opener).to_be_focused()

def tour(browser,origin,width,shots):
    issues=[]
    page=tests['fixture'](browser,origin,width,issues)
    for guide,path in [(False,''),(True,'codes.html')]:
        tests['navigate'](page,origin,path)
        for lang in ['en','ja']:
            tests['language'](page,lang)
            tests['messages'](page,lang)
            tests['fits'](page,'entrance')
            page.evaluate('scrollTo(0,0)')
            for what in ['header .language','#quick-mode','.trail button:first-child']:
                assert page.locator(what).evaluate('e=>e.getBoundingClientRect().bottom<=innerHeight')
            if width in [390,1440]:
                tests['shot'](page,shots,('guide' if guide else 'journal')+'-'+lang+'-'+str(width))
            for mode in ['dark','light','art']:
                page.select_option('#quick-mode',mode)
                expect(page.locator('#reading-mode')).to_have_value(mode)
                tests['fits'](page,mode)
            opener=page.locator('.trail button').first
            open_panel(page,opener)
            page.evaluate("document.documentElement.style.fontSize='125%'")
            tests['fits'](page,'larger')
            page.evaluate("document.documentElement.style.removeProperty('font-size')")
            if not guide:
                tests['navigate'](page,origin,'#explore')
                panel=page.locator('details.fee-table')
                if not panel.evaluate('e=>e.open'):
                    panel.locator('summary').click()
                for i in range(16):
                    rates=[(0,5000),(1600,400),(2000,2000),(24000,6000)]
                    paid=staked=difference=0
                    for bit,name in enumerate(['post','like','recaw','follow']):
                        on=bool(i>>bit&1)
                        page.locator('[name='+name+']').set_checked(on)
                        if on:
                            paid+=rates[bit][0];staked+=rates[bit][1]
                            if bit in [1,2]:
                                difference+=rates[bit][1]
                    expected=[paid,staked,paid+difference,staked-difference]
                    assert panel.locator('.compare b').all_text_contents()==[format(n,',') for n in expected]
                    expect(page.locator('#total')).to_have_text(format(paid+staked,','))
                tests['fits'](page,'four fees')
                page.locator('.compare').evaluate("e=>e.scrollIntoView({block:'center'})")
                if width in [390,1440]:
                    tests['shot'](page,shots,'split-'+lang+'-'+str(width))
                open_panel(page,page.locator('#explore .details-row button'))
                page.locator('#explore .details-row button').click()
                if width in [390,1440]:
                    tests['shot'](page,shots,'steps-'+lang+'-'+str(width))
                page.keyboard.press('Escape')
                tests['navigate'](page,origin,'')
            else:
                open_panel(page,page.locator('#verify button.sheet-button'))
        # No automatic wallet discovery on any public page.
        assert page.evaluate("window.calls")==0
        page.locator('#shortcuts .trail button').last.click()
        assert page.locator('.sheet-footer a').get_attribute('href')=='ledger.html'
        page.keyboard.press('Escape')
    tests['finish'](page,issues)
    # Start another page without the sentinel provider. Record all wallet
    # requests and check link intent, local language and network boundaries.
    p=browser.new_page(viewport={'width':width,'height':875},reduced_motion='reduce')
    p.add_init_script("""{
      window.ask=0;window.calls=0;window.discovery=0;
      window.ethereum={on(){},removeListener(){},request(){ask++;throw Error()}};
      addEventListener('eip6963:requestProvider',()=>discovery++);
    }""")
    p.goto(origin+'/')
    tests['language'](p,'ja')
    assert p.evaluate('[ask,discovery]')==[0,0]
    p.locator('.trail button').last.click()
    p.locator('.sheet-footer a').click()
    p.wait_for_url(origin+'/ledger.html#~ja/')
    assert p.evaluate('location.hash')=='#~ja/'
    expect(p.locator('#ledger')).to_be_visible()
    expect(p.locator('html')).to_have_attribute('lang','ja')
    assert p.evaluate('ask')==0
    expect(p.locator('#backToSite')).to_have_text('サイトに戻る')
    for mode in ['light','dark','art']:
        p.evaluate("v=>localStorage.setItem('caw.reading',v)",mode)
        p.evaluate("localStorage.setItem('caw.illustrations.v1',JSON.stringify({active:'shiba'}))")
        p.reload()
        expect(p.locator('#ledger')).to_be_visible()
        if mode=='art':
            assert p.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--ink').trim()")=='#ff68bc'
        else:
            assert p.locator('html').get_attribute('data-reading')==mode
        assert p.evaluate('ask')==0 and p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    p.locator('#backToSite').click()
    expect(p.locator('#quick-mode')).to_be_visible()
    assert p.evaluate('ask')==0
    p.close()

def profile(browser,origin,width,shots):
    issues=[]
    page=tests['fixture'](browser,origin,width,issues,reduced=False)
    intro=page.locator('#caw-intro')
    expect(intro).to_be_visible()
    page.locator('#plain-intro').click()
    expect(intro).not_to_be_visible()
    expect(page.locator('html')).to_have_attribute('data-reading','dark')
    page.reload()
    expect(intro).not_to_be_visible()
    page.select_option('#quick-mode','art')
    page.locator('#welcome').evaluate("e=>e.scrollIntoView()")
    page.wait_for_timeout(150)
    sample=page.evaluate("""async()=>{
      const times=[];
      await new Promise(done=>{
        let start,previous;
        function step(time){
          if(!start)start=time;
          if(previous)times.push(time-previous);
          previous=time;
          if(time-start<1600)requestAnimationFrame(step);else done();
        }requestAnimationFrame(step);
      });
      return {frames:times.length,elapsed:Math.round(times.reduce((a,b)=>a+b,0)),
        longest:Math.round(Math.max(...times)),visible:document.querySelectorAll('.lit.near').length,
        heap:performance.memory?.usedJSHeapSize??null}
    }""")
    print('MEASURED_HEADLESS',width,json.dumps(sample),flush=True)
    assert sample['frames'] and sample['visible']
    page.emulate_media(reduced_motion='reduce')
    expect(page.locator('html')).to_have_attribute('data-veil','off')
    assert page.evaluate("!document.getAnimations().some(x=>x.animationName==='lamplight' && x.playState==='running')")
    tests['finish'](page,issues)

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('preview',type=Path)
    parser.add_argument('shots',type=Path)
    parser.add_argument('engine',choices=['chromium','webkit','firefox'])
    parser.add_argument('--widths',type=int,nargs='+',default=[320,375,390,820,1280,1440])
    parser.add_argument('--cases',nargs='+',default=['deferred','tour','guest','member','art','decisions','motion','storage','profile','origin'])
    args=parser.parse_args()
    args.shots.mkdir(exist_ok=False,parents=True)
    with sync_playwright() as pw:
        browser=getattr(pw,args.engine).launch(executable_path=os.getenv('CAW_'+args.engine.upper()+'_BIN'))
        print(args.engine,browser.version,flush=True)
        errors=0
        try:
            for width in args.widths:
                with tests['service'](args.preview) as origin:
                    for name in args.cases:
                        try:
                            if name=='origin':
                                for blocked in [True,False]:
                                    origins['check'](browser,args.preview.resolve(),width,blocked)
                            else:
                                fn={'deferred':deferred,'tour':tour,'profile':profile,'storage':tests['blocked_storage']}.get(name,tests.get(name))
                                fn(browser,origin,width,args.shots)
                            print('PASS_WITHIN_SCOPE',width,name,flush=True)
                        except Exception as exc:
                            errors+=1
                            print('FAIL',width,name,type(exc).__name__,str(exc)[:410],flush=True)
                            # Diagnostics should never turn a failed navigation into a hung test run.
                            for ctx in list(browser.contexts):
                                for p in ctx.pages:
                                    if args.engine!='webkit' and not p.is_closed():
                                        print('PATH',p.evaluate('location.pathname+location.hash'),flush=True)
                                        tests['shot'](p,args.shots,'failed-'+name+'-'+str(width))
                                ctx.close()
            if errors:
                raise SystemExit(str(errors)+' failure(s)')
        finally:
            browser.close()
