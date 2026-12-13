"""Local Chromium checks for scenes, preferences, responsive heights and flight."""
import os, time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

port=int(os.environ.get('CAW_TEST_PORT',34736))
assert 1024<=port<=65535
origin=f'http://127.0.0.1:{port}'
widths=(320,390,768,1024,1440)
routes={
 'feed':'#feed','following':'#following','threads':'#threads','thread':'#thread/0x'+'1'*64,
 'compose':'#compose','profile':'#profile','messages':'#messages','wallet':'#wallet',
 'transfer':'/quantum-transfer','checkpoint':'/checkpoint','watch':'/checkpoint/following?from=wallet'
}
short={'following','threads','messages','compose','watch','transfer'}
shots={'following':'following','threads':'threads','compose':'compose','transfer':'crossing',
       'checkpoint':'archive','watch':'watch'}
def reached(phase,offset_ms=0):
 # Wait for the actual canvas state, then sample inside that phase. A fixed
 # delay after navigation would count time spent loading the illustration.
 end=time.monotonic()+12
 while time.monotonic()<end:
  seen,elapsed=page.evaluate("""phase=>{
   const start=skyFrames.started[phase];
   return [skyFrames.order,start===undefined?-1:performance.now()-start];
  }""",phase)
  if elapsed>=offset_ms:
   assert page.locator('.sky canvas').get_attribute('data-phase')==phase,(phase,seen)
   return
  page.wait_for_timeout(40)
 raise AssertionError((phase,seen,errors))


def open_view(key):
 route=routes[key]
 page.goto(origin+('/' if route.startswith('#') else '')+route)
 social=key not in ('wallet','transfer','checkpoint','watch')
 view=page.locator(f'.mast[data-scene="{key}"] .sky' if social else f'.landscape[data-scene="{key}"]')
 expect(view).to_be_visible()
 return view,social


def check_plate(view,theme,key):
 # Independently check the assignment and the visible strip of the decoded sheet.
 # A correct file name alone would still pass if every page showed the first row.
 sheets=(('feed','following','threads','thread','compose','profile'),
         ('messages','wallet','transfer','checkpoint','watch'))
 sheet=0 if key in sheets[0] else 1
 row=sheets[sheet].index(key)
 plate=f'{theme}{sheet}-{row}'
 expect(page.locator('html')).to_have_attribute('data-theme',theme)
 clip=view.locator('.scene-plate')
 expect(clip).to_have_attribute('data-panel',plate)
 art=clip.locator(f'img[src$="theme-{theme}{sheet}.png"]')
 expect(art).to_be_visible()
 # These are the separator lines measured in the new paintings. A centered
 # sample can still pass when part of the next illustration leaks into view.
 edges={
  'xubu0':[0,227,428,629,857,1090,1374],
  'xubu1':[0,228,456,686,915,1143,1374],
  'eileen0':[0,227,456,685,914,1143,1374],
  'eileen1':[0,228,456,685,914,1143,1374]
 }.get(f'{theme}{sheet}',[0,228,457,686,915,1144,1374])
 assert art.evaluate("""async (img,[start,end])=>{
   await img.decode();
   const box=img.getBoundingClientRect(),clip=img.closest('.scene-plate').getBoundingClientRect();
   const scale=img.naturalHeight/box.height;
   const top=(clip.top-box.top)*scale,bottom=(clip.bottom-box.top)*scale;
   return img.naturalWidth>0 && img.naturalHeight>0 &&
     clip.width>0 && clip.height>0 && top>start && bottom<end &&
     box.bottom>=clip.bottom-1 && box.top<=clip.top+1 &&
     box.right>=clip.right-1 && box.left<=clip.left+1;
 }""",edges[row:row+2]),(theme,key,plate)
 assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(theme,key)
 return clip.get_attribute('data-panel')


def check_secrets():
 # Repeated clicks of an already selected color must still count. A different
 # swatch interrupts a sequence, including after returning to the same color.
 root=page.locator('html')
 seen={390:set(),1440:set()}
 def swatch(color):
  return page.locator(f'[data-tint="{color}"]')
 def locked():
  expect(root).to_have_attribute('data-theme','vale')
 def open_picker():
  page.click('#appearance')
  page.click('#reset-color')
  locked()
 def verify(name):
  page.click('#theme-done')
  check_plate(page.locator('.mast[data-scene="feed"] .sky'),name,'feed')
  print('PASS hidden theme',name)
  page.reload()
  for key in routes:
   view,_=open_view(key)
   for w,panels in seen.items():
    page.set_viewport_size(dict(width=w,height=844 if w==390 else 900))
    panel=check_plate(view,name,key)
    assert panel not in panels,(name,key,w,panel)
    panels.add(panel)
    if key=='feed':
     page.evaluate('window.scrollTo(0,0)')
     snap('theme-'+name,w)
  page.set_viewport_size(dict(width=390,height=844))
  open_view('feed')
  print('PASS 11 unique visible banners at 390 and 1440 px',name)
 def repeat(color,count,keys=False):
  button=swatch(color)
  for i in range(count):
   if keys:button.press('Space')
   else:button.click()
   if i+1<count:locked()

 page.set_viewport_size(dict(width=390,height=844))
 open_view('feed')
 open_picker()
 repeat('#39ff77',6)
 verify('xubu')
 open_picker()
 swatch('#ffd335').click()
 locked()
 swatch('#39ff77').click()
 locked()
 repeat('#ffd335',9)
 verify('eileen')
 open_picker()
 repeat('#35e5ff',4,keys=True)
 verify('cipher')
 open_picker()
 orange=swatch('#ff724a')
 orange.click()
 locked()
 orange.hover()
 page.mouse.down()
 try:
  page.wait_for_timeout(1200)
 finally:
  page.mouse.up()
 verify('gilgamesh')
 open_picker()
 repeat('#ff68bc',3)
 verify('shiba')
 open_picker()
 swatch('#a789ff').click()
 verify('enkidu')
 assert len(seen[390])==66 and seen[390]==seen[1440]
 page.click('#appearance')
 selector=page.locator('#art-select')
 expect(selector).to_be_visible()
 expect(selector).to_have_value('enkidu')
 names={'vale':'The Moonlit Vale','dream':'A Hunter’s Dream','xubu':'Xubu Trad','eileen':'Eileen the Crow',
        'cipher':'White Hat','gilgamesh':'Gilgamesh','enkidu':'Enkidu','shiba':'Shiba Inu'}
 options=selector.locator('option')
 expect(options).to_have_count(len(names))
 assert options.evaluate_all('items=>Object.fromEntries(items.map(o=>[o.value,o.label]))')==names
 for w in seen:
  page.set_viewport_size(dict(width=w,height=844 if w==390 else 900))
  check_plate(page.locator('#palette .sample'),'enkidu','feed')
  snap('palette',w)
 selector.select_option('xubu')
 page.click('#theme-done')
 check_plate(page.locator('.mast[data-scene="feed"] .sky'),'xubu','feed')
 open_picker()
 page.click('#theme-done')
 page.reload()
 locked()
 assert page.evaluate('document.documentElement.style.getPropertyValue("--pick")')=='#39ff77'
 print('PASS ordinary taps, interrupted sequence, keyboard, zero-tap hold, 66 themed banners, reload, picker and reset')


def snap(key,w):
 if os.environ.get('CAW_PORTAL_SHOTS'):
  page.screenshot(path=Path(os.environ['CAW_PORTAL_SHOTS'])/f'{key}-{w}.png')

with sync_playwright() as pw:
 browser=pw.chromium.launch()
 page=browser.new_page(viewport=dict(width=1440,height=900))
 errors=[]
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('response',lambda r:errors.append((r.url,r.status)) if r.status>=400 else None)
 page.add_init_script("""window.skyFrames={order:[],started:{},count:0};
 const sample=()=>{
   const phase=document.querySelector('.sky canvas')?.dataset.phase;
   if(phase){
     skyFrames.count++;
     if(phase!==skyFrames.order.at(-1)){
       skyFrames.order.push(phase);
       skyFrames.started[phase]=performance.now();
     }
   }
   requestAnimationFrame(sample);
 };
 requestAnimationFrame(sample);""")
 canvas=page.locator('.sky canvas')
 for w in (1440,390):
  page.set_viewport_size(dict(width=w,height=900 if w>400 else 844))
  page.goto(origin)
  expect(canvas).to_have_count(1)
  reached('approach')
  expect(canvas).to_be_visible()
  reached('trace',2500)
  snap('trace',w)
  reached('crest',550)
  # Inspect actual nontransparent pixels where the skywritten emblem sits.
  assert canvas.evaluate("""c=>{
    const data=c.getContext('2d').getImageData(c.width*.45,c.height*.10,c.width*.32,c.height*.8).data;
    let count=0;
    for(let i=3;i<data.length;i+=4)if(data[i]>24)count++;
    return count>50;
  }""")
  snap('flight',w)
  reached('smoke',800)
  snap('smoke',w)
  expect(canvas).to_be_hidden()
  snap('feed',w)
  stats=page.evaluate('window.skyFrames')
  assert stats['order']==['approach','trace','crest','smoke'] and stats['count']>30,stats
  print('PASS skywriting approach, trace, crest, smoke and clear, width',w,'frames',stats['count'])
  page.click('#fly')
  expect(canvas).to_be_visible()
  page.click('#fly')
  expect(canvas).to_be_hidden()
 print('PASS auto flight, clear banner, manual replay and stop')
 page.emulate_media(reduced_motion='reduce')
 page.reload()
 page.wait_for_selector('.sky img')
 page.locator('.sky img').evaluate('e=>e.decode()')
 page.wait_for_timeout(750)
 assert page.evaluate('skyFrames.count===0')
 expect(canvas).to_be_hidden()
 page.click('#fly')
 expect(canvas).to_be_visible()
 page.goto(origin+'/#threads')
 expect(canvas).to_be_hidden()
 page.click('#appearance')
 page.fill('#tint-code','#BB74FF')
 page.select_option('#banner-size','half')
 page.click('#theme-done')
 page.reload()
 page.wait_for_selector('.sky img')
 assert page.evaluate('document.documentElement.dataset.panorama')=='half'
 assert page.evaluate('document.documentElement.style.getPropertyValue("--pick")')=='#bb74ff'
 assert abs(page.locator('.sky').bounding_box()['height']-390*.33*.5)<3
 page.goto(origin+'/checkpoint/following?from=wallet')
 page.wait_for_selector('.landscape')
 assert page.evaluate('document.documentElement.style.getPropertyValue("--pick")')=='#bb74ff'
 page.goto(origin)
 page.click('#appearance')
 page.click('#reset-color')
 page.select_option('#banner-size','alternate')
 page.click('#theme-done')
 assert page.evaluate('document.documentElement.style.getPropertyValue("--pick")')=='#39ff77'
 print('PASS reduced motion, manual flock flight, cancel on navigation, persisted compact height, custom accent across pages and green reset')
 expect(page.locator('html')).to_have_attribute('data-theme','vale')
 art=set()
 for key in routes:
  view,social=open_view(key)
  src=view.evaluate("""async e=>{
    const img=e.querySelector('img')||new Image();
    if(!img.src)img.src=getComputedStyle(e,'::before').backgroundImage.split('"')[1];
    await img.decode();
    if(img.naturalWidth<1000)throw Error(img.src);
    return img.src.split('/').pop()
  }""")
  assert src=='vale'+str(list(routes).index(key))+'.webp',(key,src)
  art.add(src)
  if social and key!='feed':expect(page.locator('#fly')).to_be_hidden()
  for w in widths:
   page.set_viewport_size(dict(width=w,height=844 if w<400 else 900))
   page.evaluate('window.scrollTo(0,0)')
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(key,w)
   height=view.bounding_box()['height']
   ratio=.75 if key in short else 1 if key=='feed' else 1.2
   if social:
    expected={320:121,390:128.7,768:202,1024:225.28,1440:295}[w]*ratio
    assert abs(height-expected)<3,(key,w,height,expected)
   if w in (390,1440) and key in shots:snap(shots[key],w)
  print('PASS scene',key,src)
 assert len(art)==len(routes) and not errors,errors
 print('PASS 11 unique decoded illustrations at 320, 390, 768, 1024 and 1440 px')
 page.goto(origin+'/#/boards')
 page.click('#catalog-switch')
 thumbnails=page.locator('.folio .thumbnail .scene-plate img')
 expect(thumbnails).to_have_count(29)
 assert thumbnails.evaluate_all("""async imgs=>{
   await Promise.all(imgs.map(img=>img.decode()));
   return imgs.every(img=>/\\/vale\\d+\\.webp$/.test(img.src) && img.naturalWidth>1000 &&
     getComputedStyle(img).objectFit==='cover') && new Set(imgs.map(img=>img.src)).size===12
 }""")
 expect(page.locator('.relic')).to_have_count(0)
 page.click('#appearance')
 page.select_option('#art-select','dream')
 page.click('#theme-done')
 page.reload()
 expect(page.locator('html')).to_have_attribute('data-theme','dream')
 page.click('#catalog-switch')
 expect(page.locator('.folio .thumbnail .relic')).to_have_count(18)
 page.click('#appearance')
 page.select_option('#art-select','vale')
 page.click('#theme-done')
 expect(page.locator('.relic')).to_have_count(0)
 expect(thumbnails).to_have_count(29)
 print('PASS all 12 landscapes across 29 topics, original Dream selection, persistence and portrait removal')
 check_secrets()
 assert not errors,errors
 browser.close()
