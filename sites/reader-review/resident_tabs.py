"""Real clicks from two pre-rollback tabs. Recorded local responses only."""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('pages', type=Path, help='pages from transition.mjs')
parser.add_argument('out', type=Path)
parser.add_argument('--engines', nargs='+', default=['chromium','firefox','webkit'])
parser.add_argument('--widths', nargs='+', type=int, default=[390,1440])
parser.add_argument('--saved-theme', choices=['dream','vale'])
parser.add_argument('--languages', nargs='+', default=['fa'])
args = parser.parse_args()
if not __debug__ or args.out.exists():
    raise RuntimeError('Use assertions and a fresh result path')
root = args.pages.resolve()
pin = sha256((root.parent/'transitions.json').read_bytes()).hexdigest()
releases = {
    'ac4023760ef08d8297ff29a8436412f723d9b4a726261734fd6508a58482cbe5': ('codes16','tech13'),
    '31961d14644bd2d9c5994a34d860747dc00666c6b9f5e8489cfd84a32691992a': ('codes-P','tech-P')
}
codes, tech = releases[pin]
cases = [(codes,'tech11','journal'),(codes,'tech11','boards'),(tech,'codes14','account-proof')]
responses = {}
for key in (codes,tech,'tech11','codes14','codes-A','tech-A'):
    folder = (root/key).resolve()
    assert folder.parent == root
    records = json.loads((folder/'index.json').read_bytes())
    responses[key] = {}
    for path, entry in records.items():
        file = (folder/entry['file']).resolve()
        assert file.is_relative_to(folder)
        responses[key][path] = (entry['status'], entry['headers'], file)

# Require some visible, unobscured **text** in the target, not just
# intersection of an arbitrary section box with the browser.
exposed = r"""section => {
  const node = section.matches('h1,h2,h3,h4,[role=heading]') ? section :
               section.querySelector('h1,h2,h3,h4,[role=heading]') || section
  const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT)
  for(let t;t=walker.nextNode();){
    if(!t.data.trim())continue
    const el=t.parentElement,cs=getComputedStyle(el)
    if(cs.visibility!=='visible'||cs.color==='transparent'||
        /rgba\([^)]+, 0\)/.test(cs.color)||cs.webkitTextFillColor==='rgba(0, 0, 0, 0)')continue
    let alpha=1
    for(let n=el;n;n=n.parentElement)alpha*=Number(getComputedStyle(n).opacity)
    if(alpha<0.1)continue
    const range=document.createRange()
    range.selectNodeContents(t)
    for(const r of range.getClientRects()){
      const l=Math.max(0,r.left),h=Math.max(0,r.top)
      const w=Math.min(innerWidth,r.right)-l,b=Math.min(innerHeight,r.bottom)-h
      if(w<4||b<4)continue
      for (const f of [.5,.25,.75]){
        const top=document.elementFromPoint(l+w*f,h+b/2)
        if(top && (top===el || el.contains(top)))return true
      }
    }
  }
  return false
}"""

def controls(browser):
    page=browser.new_page()
    try:
        page.set_content('<h2 id="goal">Real link destination</h2><div style="position:fixed;inset:0;background:#000"></div>')
        heading=page.locator('#goal')
        assert heading.is_visible() and not heading.evaluate(exposed)
        page.locator('div').evaluate('n=>n.remove()')
        assert heading.evaluate(exposed)
        for css in ('opacity:0','color:transparent','position:fixed;top:150vh'):
            heading.evaluate('(n,s)=>n.style.cssText=s',css)
            assert not heading.evaluate(exposed)
    finally:
        page.close()

def run(browser, width, language, source, legacy, target):
    host = lambda key:'cawmmunity.' + key[:-2]
    origin = 'https://' + host(source) + '/'
    compatible = source[:-2] + '-A'
    active = {host(source):source, host(legacy):codes if legacy=='codes14' else tech}
    misses, errors, loads = [], [], []
    context = browser.new_context(
        viewport={'width':width,'height':880},locale='en-US',reduced_motion='reduce',
        proxy={'server':'http://127.0.0.1:1'}, service_workers='block')
    def respond(route):
        request=route.request
        url=urlsplit(request.url)
        deployment=active.get(url.netloc)
        if url.scheme!='https' or request.method!='GET' or not deployment:
            misses.append('Unexpected origin or method')
            return route.abort()
        path='/api/flock' if url.path.startswith('/api/flock') else url.path
        item=responses[deployment].get(path)
        if not item:
            if path!='/favicon.ico':
                misses.append(path)
            return route.fulfill(status=404,body='Not in local test data')
        status,headers,file=item
        if request.is_navigation_request():
            loads.append(deployment)
        route.fulfill(status=status,headers=headers,body=file.read_bytes())
    context.route('**/*',respond)
    def reader():
        page=context.new_page()
        page.set_default_timeout(20000)
        page.set_default_navigation_timeout(45000)
        page.on('pageerror',lambda e:errors.append(type(e).__name__))
        assert page.goto(origin).status==200
        if args.saved_theme:
            page.locator('#theme-toggle').click()
            page.locator('[data-preset="'+args.saved_theme+'"]').first.click()
            page.wait_for_function('id=>document.documentElement.dataset.theme===id',arg=args.saved_theme)
        page.locator('header .choose-language').first.click()
        page.locator('#language-sheet [data-pick="'+language+'"]').first.click()
        page.wait_for_function('v=>document.documentElement.lang===v',arg=language)
        return page
    def cross(page):
        page.bring_to_front()
        selector='a[data-cross][href$="#'+target+'"]'
        link=page.locator(selector).first
        link.wait_for(state='attached')
        if not link.is_visible():
            page.locator('details:not([open])').filter(has=page.locator(selector)).first.locator('summary').first.click()
        link.wait_for()
        with page.expect_navigation(wait_until='load') as receipt:
            link.click()
        assert receipt.value and receipt.value.status==200
        url=urlsplit(page.url)
        assert url.netloc==host(legacy)
        assert url.query==('theme='+args.saved_theme if args.saved_theme else ''), url.query
        page.wait_for_timeout(250)
        section=page.locator('#'+target)
        assert section.count()==1
        return dict(fragment=url.fragment, visible=section.is_visible(),exposed=section.evaluate(exposed),inView=section.evaluate(
          '(n)=>{const r=n.getBoundingClientRect();return r.top<innerHeight&&r.bottom>0&&r.width>0;}'))
    try:
        # Keep two *actual running documents* from the paired release.
        first=reader()
        second=reader()
        assert loads==[source,source]
        # Roll the sender to compatibility first. No document was reloaded.
        active[host(source)]=compatible
        active[host(legacy)]=legacy
        stale=cross(first)
        assert stale['fragment']=='~'+language+'/'+target, stale
        # A wrong fragment in the legacy guide can leave a visible section
        # elsewhere on the page. Existence alone never passes this assertion.
        second.bring_to_front()
        assert second.reload().status==200
        assert second.locator('html').get_attribute('lang')==language
        refreshed=cross(second)
        assert refreshed==dict(fragment=target,visible=True,inView=True,exposed=True), refreshed
        assert loads==[source,source,legacy,compatible,legacy], loads
        assert not misses and not errors, (misses,errors)
        return dict(sender=source,receiver=legacy,goal=target,language=language,width=width,
                    served=loads,stale=stale,afterReload=refreshed)
    finally:
        context.close()
report={'scope':'Local historical site captures. No hosted deployment or user data.',
        'theme':args.saved_theme,'transitionSha256':pin,'rows':[],'complete':False}
args.out.parent.mkdir(exist_ok=True,parents=True)
with sync_playwright() as p:
    for engine in args.engines:
        assert engine in ('chromium','firefox','webkit')
        br=getattr(p,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
        try:
            controls(br)
            for width in args.widths:
                for lang in args.languages:
                    assert lang in ('en','ja','es','fa')
                    for case in cases:
                        entry=run(br,width,lang,*case)
                        report['rows'].append(dict(browser=engine,version=br.version,**entry))
                        print(engine,width,lang,case[-1],entry['stale']['fragment'],'->',entry['afterReload']['fragment'],flush=True)
                        args.out.write_text(json.dumps(report,indent=2)+'\n')
        finally:
            br.close()
report['complete']=True
args.out.write_text(json.dumps(report,indent=2)+'\n')
