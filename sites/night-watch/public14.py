"""Signed-out, read-only checks for the two public Reading 14 domains.
No saved browser state, no account actions, no screenshots of visitor content.
"""
from pathlib import Path
from urllib.parse import urlsplit
from datetime import datetime,timezone
from playwright.sync_api import sync_playwright
import json,os,sys,re
assert __debug__
out=Path(sys.argv[1])
out.mkdir(mode=0o700,parents=True,exist_ok=False)
sites=sys.argv[2:]
assert sites and all(n in ('tech','codes') for n in sites)
stamp='Reading 14 · The Watch at Dusk · 148703b922 · 2026-12-17'
measure=(Path(__file__).with_name('matrix.py').read_text().split('read=r"""',1)[1].split('"""',1)[0])
assert measure.startswith('async ({width,key,lang})') and 'fetch' not in measure
result={'time':datetime.now(timezone.utc).isoformat(),'scope':'Ordinary public HTTPS in fresh browser contexts, get requests only. Phone and tablet are emulations.','revision':'148703b922ededec378366c3839ecdc76b05b77a','runs':[],'complete':False}
def save():
 (out/'checks.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
def run(browser,engine,w,h,n):
 origin='https://cawmmunity.'+n+'/'
 label=f'{n}-{engine}-{w}'
 ctx=browser.new_context(viewport={'width':w,'height':h},locale='en-US',has_touch=w<1200,reduced_motion='reduce',service_workers='block',**({'is_mobile':w<1200} if engine!='firefox' else {}))
 assert not ctx.cookies()
 page=ctx.new_page()
 page.set_default_timeout(23000)
 page.set_default_navigation_timeout(60000)
 row={'site':n,'engine':engine,'version':browser.version,'viewport':[w,h],'url':origin,'emptyStart':True,'stages':[],'frames':[],'publicReads':[],'errors':0,'blockedWrites':0,'passed':False}
 result['runs'].append(row)
 def allow(route):
  req=route.request
  if req.method=='GET' and req.url.startswith(origin) and not urlsplit(req.url).path.startswith(('/sign','/auth')):
   return route.continue_()
  if req.method!='GET': row['blockedWrites']+=1
  route.abort()
 ctx.route('**/*',allow)
 page.on('pageerror',lambda e:row.update(errors=row['errors']+1))
 def stage(k):
  row['stages'].append(k)
  save()
 def shot(k):
  page.wait_for_timeout(420)
  assert not page.locator('.commons :is(.note,.profile-editor,#ink,[data-act=export],[data-act=remove],[href^="/signout-with-chatgpt"])').count()
  page.screenshot(path=str(out/(label+'-'+k+'.jpg')),quality=88,animations='disabled')
 def click(sel):
  b=page.locator(sel).first
  if w<1200: b.tap()
  else: b.click()
 def measure_theme(key,lang):
  page.evaluate('scrollTo(0,0)')
  rec=page.evaluate(measure,dict(width=w,key=key,lang=lang))
  row['frames'].append(dict(theme=key,lang=lang,**rec))
  save()
  assert not rec['issues'],rec['issues']
 def theme(key):
  click('#theme-toggle')
  assert page.locator('.visions [data-preset]').count()==12
  click('.visions [data-preset="'+key+'"]')
  page.locator('.theme-picker[open]').wait_for(state='detached')
  page.wait_for_function('id=>document.documentElement.dataset.theme===id',arg=key)
 try:
  r=page.goto(origin,wait_until='domcontentloaded')
  assert r.status==200 and page.url==origin
  row['http']=r.status
  row['stamp']=page.locator('meta[name=caw-version]').get_attribute('content')
  assert row['stamp']==stamp,row['stamp']
  page.locator('#gate[data-ready=true]').wait_for()
  page.locator('#caw-intro').wait_for(state='hidden')
  page.evaluate('document.fonts.ready')
  page.wait_for_timeout(420)
  stage('Reading 14')
  measure_theme('vale','en')
  shot('home')
  click('#seal summary')
  page.wait_for_function('document.querySelector("#seal").open')
  shot('explore')
  page.keyboard.press('Escape')
  if page.locator('#seal[open]').count():click('#seal summary')
  stage('Explore')
  for key in ['hunter','king','ryoshi']:
   theme(key)
   measure_theme(key,'en')
   if key!='hunter': shot(key)
   stage(key)
  click('#gate .choose-language')
  click('[data-pick="ja"]')
  page.wait_for_function("document.documentElement.lang==='ja'")
  measure_theme('ryoshi','ja')
  assert page.evaluate(r"""()=>/[\u3040-\u30ff\u4e00-\u9fff]/.test(document.querySelector('#gate').innerText)""")
  shot('ja')
  stage('Japanese')
  if n=='tech':
   click('#gate .choose-language')
   click('[data-pick="en"]')
   page.wait_for_function("document.documentElement.lang==='en'")
   for path in ['#journal/profile','#journal','#boards/feed']:
    with page.expect_response(lambda r:urlsplit(r.url).path=='/api/flock' and r.request.method=='GET',timeout=30000) as resp:
     page.evaluate('x=>location.hash=x',path)
    rr=resp.value
    payload=rr.json()
    cc=rr.headers.get('cache-control','')
    public={'page':path,'status':rr.status,'signedOut':payload.get('signedIn') is False,'noSelf':payload.get('me') is None,'private':('private' in cc and 'no-store' in cc)}
    del payload
    row['publicReads'].append(public)
    save()
    assert rr.status==200 and public['signedOut'] and public['noSelf'] and public['private']
    page.locator('.commons .guest').first.wait_for(state='attached')
    page.wait_for_timeout(360)
    assert not page.locator('.commons :is(.profile-editor,#ink,[data-act=export],[data-act=remove],[href^="/signout-with-chatgpt"])').count()
    assert not page.locator('a[data-msg="profile.edit"]').count()
    assert page.locator('.commons [href^="/signin-with-chatgpt"]').count()>0
    if path=='#journal/profile' and page.locator('.commons .note').count()==0: shot('guest')
    stage(path)
  assert not row['errors'] and not row['blockedWrites']
  row['passed']=True
 except Exception as e:
  row['failure']=type(e).__name__
  tb=e.__traceback__
  row['line']=tb.tb_lineno
  if tb.tb_next and tb.tb_next.tb_frame.f_code.co_filename==__file__:row['subline']=tb.tb_next.tb_lineno
 finally:
  save()
  print(label,row['passed'],row.get('line',''),row.get('subline',''),row.get('failure',''),row.get('stamp',''),row['stages'],row['errors'],row['blockedWrites'],flush=True)
  ctx.close()
with sync_playwright() as pw:
 for engine,w,h in [('chromium',1440,900),('webkit',390,844),('webkit',820,1180),('firefox',1280,800),('chromium',412,915)]:
  if os.getenv('ONLY') and str(w) not in os.environ['ONLY'].split(','):continue
  b=getattr(pw,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
  for n in sites:run(b,engine,w,h,n)
  b.close()
result['complete']=bool(result['runs']) and all(t['passed'] for t in result['runs'])
save()
assert result['complete']
