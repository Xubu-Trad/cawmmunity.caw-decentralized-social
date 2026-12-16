"""Read signed-out public landing pages only. Never submit or authenticate."""
import argparse
import datetime as dt
import hashlib
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect


def delivery(raw, pin):
    # Record the response digest even when an edge has appended one element
    # before </body>. No execution allowance, CSP change or implicit approval.
    digest = lambda data: hashlib.sha256(data).hexdigest()
    result={'html':digest(raw), 'workerPageMatches':digest(raw)==pin, 'edgeAddition':'none'}
    if not result['workerPageMatches']:
        opening = raw.rfind(b'<script>')
        closing = raw.rfind(b'</script></body>')
        if opening < 0 or closing < opening or closing-opening > 8192:
            raise ValueError('unrecognized homepage change')
        snippet = raw[opening:closing+len(b'</script>')]
        body = snippet[len(b'<script>'):-len(b'</script>')]
        if b'<' in body or b'/cdn-cgi/challenge-platform/scripts/jsd/main.js' not in body:
            raise ValueError('unrecognized host addition')
        worker = raw[:opening]+raw[closing+len(b'</script>'):]
        if digest(worker)!=pin:
            raise ValueError('different worker homepage bytes')
        result.update(workerPageMatches=True,edgeAddition='observed separately, provider review pending',
                      edgeBytes=len(snippet),edgeSha256=digest(snippet))
    result['workerPage']=pin
    return result



import sys, re, traceback, time
from urllib.parse import urlparse
sha=lambda b:hashlib.sha256(b).hexdigest()
base,out=map(Path,sys.argv[1:3])
engines=sys.argv[3:] or ['chromium','webkit','firefox']
assert not out.exists()
out.mkdir(parents=True)
expected={line[66:]:line[:64] for line in (base/'SHA256SUMS').read_text().splitlines()}
assert len(expected)>=204
for name,h in expected.items():
 assert (base/name).resolve().is_relative_to(base.resolve()) and sha((base/name).read_bytes())==h
res={'start':dt.datetime.now(dt.timezone.utc).isoformat(),'AppleSafari':'NOT_RUN','viewportEmulation':True,'live':True,'requests':'unsigned HTTPS GET and HEAD only','inventory':sha((base/'SHA256SUMS').read_bytes()),'rows':[]}

local=os.getenv('CHECK_LOCAL')=='1'
res['live']=not local

def save():
 (out/'live.json').write_text(json.dumps(res,indent=2,ensure_ascii=False)+'\n')
def target(row,src,width,site):
 host='cawmmunity.'+site
 origin='https://'+host
 ctx=src.new_context(viewport=dict(width=width,height=882 if width<500 else 946),has_touch=width<500,reduced_motion='reduce',service_workers='block',locale='en-US')
 if width<500 and row['engine']!='firefox':
  ctx.close()
  ctx=src.new_context(viewport=dict(width=width,height=844),has_touch=True,is_mobile=True,reduced_motion='reduce',service_workers='block',locale='en-US')
 page=ctx.new_page()
 page.set_default_timeout(16000);page.set_default_navigation_timeout(55000)
 continued=[];blocked=[];errors=[]
 row.update(shots=[],assets={},blocked=blocked,errors=errors)
 def allow(route):
  req=route.request;u=urlparse(req.url)
  if req.method in ('GET','HEAD') and u.scheme=='https' and u.hostname in ('cawmmunity.codes','cawmmunity.tech'):
   continued.append(u.path)
   if local:
    if u.path=='/api/flock':
     return route.fulfill(json={'posts':[],'profiles':[],'me':None,'likes':[]})
    file=base/u.hostname/(u.path[1:] or 'index.html')
    if file.is_file() and file.parent==base/u.hostname:return route.fulfill(path=file)
    return route.fulfill(status=404,body='')
   return route.continue_()
  blocked.append(req.method+' '+str(u.hostname))
  return route.abort()
 page.route('**/*',allow)
 page.on('pageerror',lambda e:errors.append(str(e).splitlines()[0][:140]))
 def wake():
  expect(page.locator('#gate[data-ready=true]')).to_be_visible(timeout=36000)
  expect(page.locator('#caw-intro')).to_be_hidden(timeout=17000)
  page.evaluate('document.fonts.ready')
  page.locator('[data-scene-art]').first.evaluate('im=>im.decode()')
 def shot(label):
  page.wait_for_timeout(200)
  metric=page.evaluate('''()=>({overflow:document.documentElement.scrollWidth-innerWidth,lang:document.documentElement.lang,dir:document.documentElement.dir,theme:document.documentElement.dataset.theme,header:document.querySelector('#gate').offsetHeight})''')
  assert metric['overflow']<=1,metric
  if row['engine']=='chromium':
   f=f'{site}-{width}-{label}.jpg'
   page.screenshot(path=out/f,quality=93,animations='disabled')
   metric.update(file=f,sha256=sha((out/f).read_bytes()))
  row['shots'].append(dict(label=label,**metric))
 def language(lang):
  selector=page.locator('header .choose-language')
  selector.click()
  dialog=page.locator('#language-sheet')
  expect(dialog).to_be_visible()
  if lang=='ja' and width==390:shot('language')
  choice=dialog.locator('[data-pick="'+lang+'"]')
  expect(choice).to_be_visible()
  choice.click()
  expect(dialog).to_be_hidden()
  expect(page.locator('html')).to_have_attribute('lang',lang)
  expect(page.locator('html')).to_have_attribute('dir','rtl' if lang in ['ar','fa','he','ur'] else 'ltr')
  expect(selector).to_be_focused()
  if lang!='en':expect(page.locator('header .translation-flag')).to_be_visible()
 try:
  assert not ctx.cookies()
  row['initialCookies']=0
  response=page.goto(origin+'/',wait_until='domcontentloaded')
  row.update(url=page.url,status=response.status,cert=(response.security_details() or {}).get('subjectName'),policy=response.headers.get('content-security-policy',''),cache=response.headers.get('cache-control',''))
  assert row['url']==origin+'/' and response.status==200
  row['release']=page.locator('meta[name=caw-version]').get_attribute('content')
  wake()
  assert row['release'] == json.loads((base.parent/'release.json').read_text())['stamp'],row['release']
  row['phase']=page.locator('.edition-row span').first.inner_text()
  assert 'payments off' in row['phase'].lower(),row['phase']
  row.update(delivery(response.body(),expected[host+'/index.html']))
  if not local:assert 'frame-ancestors' in row['policy']
  assert page.locator('link[rel=canonical]').get_attribute('href')==origin+'/'
  root=page.locator('html')
  gate=page.locator('#seal summary')
  dest=page.locator('#seal .destinations')
  expect(root).to_have_attribute('data-frame','orb')
  expect(dest).to_be_hidden()
  expect(gate).to_be_visible()
  assert page.locator('header .choose-language bdi').evaluate("el=>el.offsetWidth>=22 && parseFloat(getComputedStyle(el).fontSize)>=14"),'Language control is not readable'
  if os.getenv('ALL_LANGUAGES')=='1':
   expectedCodes=["en","fa","es","ja","ar","zh-Hans","zh-Hant","ko","ru","tr","pt","fr","de","it","hi","ur","bn","id","vi","th","fil","uk","nl","pl","el","he","ro","ms","sw"]
   row['languages']={}
   selector=page.locator('header .choose-language')
   selector.click()
   expect(page.locator('#language-sheet [data-pick]')).to_have_count(len(expectedCodes))
   search=page.locator('#language-search')
   search.fill('فارسی')
   expect(page.locator('#language-sheet [data-pick]')).to_have_count(1)
   page.keyboard.press('Escape')
   for code in expectedCodes[1:]+['en']:
    language(code)
    page.evaluate('document.fonts.ready')
    page.evaluate('()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))')
    data=page.evaluate("""()=>{
     const el=s=>document.querySelector(s)
     const rect=s=>el(s).getBoundingClientRect()
     const brand=rect('#gate .brand'),prefs=rect('#gate .preferences')
     const lang=rect('#gate .choose-language bdi'),flag=rect('#gate .translation-flag')
     const nav=el('#gate .choose-language bdi')
     return {overflow:document.documentElement.scrollWidth-innerWidth,
       header:el('#gate').offsetHeight,
       headerOverlap:Math.min(brand.right,prefs.right)-Math.max(brand.left,prefs.left)>1&&Math.min(brand.bottom,prefs.bottom)-Math.max(brand.top,prefs.top)>1,
       langCut:lang.x<0||lang.right>innerWidth||nav.scrollWidth>nav.clientWidth+1,
       draftCut:flag.x<0||flag.right>innerWidth||flag.bottom>el('#gate').getBoundingClientRect().bottom+3,
       saved:localStorage.getItem('caw.language.v1'),
       title:el('#main h1').innerText, label:nav.innerText,flag:el('#gate .translation-flag').innerText}
    }""")
    row['languages'][code]=data
    data['ok']=bool(data['overflow']<=1 and not (data['langCut'] or data['draftCut'] or data['headerOverlap']) and data['saved']==code and data['label'].strip() and data['title'].strip() and (code=='en' or data['flag'].strip()))
    if not data['ok'] or (code in ['ar','zh-Hans','hi','id','de','sw','ur','bn','ko'] and width==390):
     if row['engine']=='chromium':
      page.screenshot(path=out/f'{site}-{width}-{code}-switch.jpg',quality=88,animations='disabled')
   problems=[code for code,x in row['languages'].items() if not x['ok']]
   assert not problems,problems
   assert not errors and not blocked,(errors,blocked)
   row['result']='PASS'
   return
  shot('home')
  gate.click()
  expect(dest).to_be_visible()
  row['destinations']=dest.locator('a').all_inner_texts()
  assert len(row['destinations'])==(7 if site=='codes' else 6)
  shot('seal')
  gate.focus()
  page.keyboard.press('ArrowDown')
  expect(dest.locator('a').first).to_be_focused()
  page.keyboard.press('Escape')
  expect(dest).to_be_hidden()
  expect(gate).to_be_focused()
  page.locator('#plain-toggle').click()
  expect(root).to_have_attribute('data-reading','dark')
  expect(page.locator('#folio-frame')).to_be_hidden()
  expect(page.locator('[data-scene-art]').first).to_be_hidden()
  page.locator('#plain-toggle').click()
  expect(page.locator('#folio-frame')).to_be_visible()
  frames={}
  for mode in ['laurel','arch','none','orb']:
   page.locator('#theme-toggle').click()
   btn=page.locator('fieldset.borders button[value="'+mode+'"]')
   btn.click()
   expect(btn).to_have_attribute('aria-pressed','true')
   expect(root).to_have_attribute('data-frame',mode)
   page.keyboard.press('Escape')
   expect(page.locator('.theme-picker')).to_be_hidden()
   if mode!='none':
    if row['engine']=='chromium':
     region=page.screenshot(clip={'x':0,'y':0,'width':65,'height':65},animations='disabled')
     frames[mode]=sha(region)
    if mode!='orb':shot(mode)
   else:expect(page.locator('#folio-frame')).to_be_hidden()
  row['frames']=frames
  if frames:assert len(set(frames.values()))==3
  page.locator('#theme-toggle').click()
  row['presets']=page.locator('button[data-preset]').evaluate_all('xs=>Array.from(new Set(xs.map(x=>x.dataset.preset)))')
  page.locator('button[data-preset=king]').click()
  expect(page.locator('html')).to_have_attribute('data-theme','king')
  page.reload(wait_until='domcontentloaded')
  wake()
  expect(page.locator('html')).to_have_attribute('data-theme','king')
  shot('king')
  language('ja')
  row['japanese']=page.locator('#gate').inner_text()
  row['draft']=page.locator('header .translation-flag').inner_text()
  assert '日本語' in row['japanese'] and row['draft']
  shot('ja')
  page.reload(wait_until='domcontentloaded')
  wake()
  expect(page.locator('html')).to_have_attribute('lang','ja')
  expect(page.locator('html')).to_have_attribute('data-theme','king')
  row['reloadJapanese']=True
  for languageName in ['fa','es','en']:
   language(languageName)
   if languageName=='fa':shot('fa')
  row['languages']=['ja','fa','es','en']
  if site=='tech':
   gate.click()
   page.locator('header [data-place=explore]').click()
   expect(page.locator('#explore fieldset.fees')).to_be_visible()
   row['fees']=True
   gate.click()
   page.locator('header [data-place=status]').click()
   expect(page.locator('#status')).to_be_visible()
   row['statusLink']=True
  if site=='codes':
   row['directJournal']=page.locator('header [data-sigil=journal]').first.get_attribute('href')
   assert urlparse(row['directJournal']).hostname=='cawmmunity.tech' and 'journal' in row['directJournal']
  if not local and width==390:
   alias=ctx.request.get('https://www.'+host+'/?theme=king',max_redirects=0)
   row.update(www=alias.status,to=alias.headers.get('location'))
   assert row['www']==308 and row['to']==origin+'/?theme=king',row['www']
  if not local and row['engine']=='chromium' and width==390:
   paths=page.locator('head script[src],head link[rel=stylesheet]').evaluate_all('xs=>xs.map(x=>new URL(x.src||x.href).pathname.slice(1))')
   for key in [*paths,site+'-king.webp','ledger.js','ledger.css']:
    req=ctx.request.get(origin+'/'+key,max_redirects=0)
    digest=sha(req.body())
    row['assets'][key]=dict(status=req.status,sha256=digest,match=expected[host+'/'+key]==digest)
   assert all(v['match'] and v['status']==200 for v in row['assets'].values()),'asset mismatch'
  if not local: assert not blocked and not errors,(blocked,errors)
  assert not errors, errors
  row['result']='PASS'
 except Exception as e:
  row['result']='FAIL'
  row['failure']=str(e).split('\n')[0][:195]
  row['line']=traceback.extract_tb(e.__traceback__)[0].lineno
  if row['engine']=='chromium':
   try:page.screenshot(path=out/f'{site}-{width}-issue.jpg',quality=86,timeout=3500)
   except:pass
 finally:
  ctx.close()
  print(row['engine'],site,width,row['result'],row.get('line'),row.get('failure',''),flush=True)
with sync_playwright() as pw:
 for engine in engines:
  browser=getattr(pw,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
  for site in os.getenv('CHECK_SITES','codes tech').split():
   for width in map(int,os.getenv('WIDTHS','390 1440').split()):
    row=dict(engine=engine,browser=browser.version,width=width,site=site)
    res['rows'].append(row)
    target(row,browser,width,site)
    save()
  browser.close()
res['end']=dt.datetime.now(dt.timezone.utc).isoformat()
save()
assert all(x['result']=='PASS' for x in res['rows'])
