"""Public website smoke test. Only anonymous GETs to the two approved domains.
Run using Playwright's synchronous Python runtime with the expected HSTS age
and a new report filename. No cookies, content or personal details are logged.
"""
import sys,datetime,os,json,re
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
minimum=int(sys.argv[1])
destination=Path(sys.argv[2])
sites=['codes','tech'] if len(sys.argv)==3 else sys.argv[3:]
assert minimum>0 and not destination.exists() and sites and all(s in ('codes','tech') for s in sites)
tests=[]
def check(browser,eng,w,h,site):
    base='https://cawmmunity.'+site+'/'
    item={'site':site,'engine':eng,'version':browser.version,'profile':[w,h],'errors':[]}
    tests.append(item)
    rows=[]
    def block(route):
        req=route.request
        if req.url.startswith(('blob:','data:')):
            return route.continue_()
        path=urlsplit(req.url).path
        if (not req.url.startswith(base) or req.method!='GET' or path.startswith(('/auth','/signin','/signout')) or
            (path.startswith('/api/') and (path!='/api/flock' or req.headers.get('x-caw-view')!='public' or
            'x-caw-context' in req.headers))):
            item['errors'].append('non-public request blocked')
            return route.abort()
        return route.continue_()
    def record(response):
        if not response.url.startswith(base):return
        path=urlsplit(response.url).path
        kind='api' if path=='/api/flock' else response.request.resource_type
        match=re.fullmatch(r'max-age=(\d+);?',response.headers.get('strict-transport-security','').strip(),re.I)
        rows.append((kind,response.status,int(match[1]) if match else 0))
        if kind=='api' and ('no-store' not in response.headers.get('cache-control','') or 'x-caw-context' in response.headers):
            item['errors'].append('public session guards')
    ctx=browser.new_context(viewport={'width':w,'height':h},locale='en-US',is_mobile=(eng=='webkit'),
        has_touch=(eng=='webkit'),service_workers='block',accept_downloads=False,reduced_motion='reduce')
    try:
        assert not ctx.cookies()
        ctx.route('**/*',block)
        page=ctx.new_page()
        page.on('response',record)
        page.set_default_timeout(45000)
        page.goto(base+('#journal/profile' if site=='tech' else ''),wait_until='domcontentloaded')
        page.wait_for_selector('#preferred')
        item['reading']=page.locator('meta[name="caw-version"]').get_attribute('content')
        page.select_option('#preferred','en')
        page.click('#first-language .coin-primary')
        page.locator('#first-language').wait_for(state='hidden')
        if site=='tech':
            page.wait_for_selector('.commons .guest')
            item['guestOnly']=not bool(page.locator(
                '#pen-name,.profile-editor,[data-local-continue],[data-act=export],a[href^="/signout-with-chatgpt"]').count())
            if not item['guestOnly']:item['errors'].append('guest controls')
        else:
            page.wait_for_selector('#seal summary')
        page.wait_for_timeout(700)
    except Exception as e:item['errors'].append(type(e).__name__)
    finally:ctx.close()
    item['responses']=dict(Counter(k for k,_,_ in rows))
    item['maxAges']=dict(Counter(t for _,_,t in rows))
    item['missingOrShort']=dict(Counter(k for k,_,t in rows if t<minimum))
    item['statuses']=dict(Counter(s for _,s,_ in rows))
    if any(k not in item['responses'] for k in (['document','script','stylesheet']+(['api'] if site=='tech' else []))):
        item['errors'].append('incomplete coverage')
    if any(s!=200 for _,s,_ in rows):item['errors'].append('unexpected HTTP status')
    if item['missingOrShort']:item['errors'].append('HSTS missing or short')
    print(site,eng,item['responses'],item['missingOrShort'],item['errors'],flush=True)
with sync_playwright() as pw:
    for eng,w,h in [('webkit',390,844),('firefox',1440,900)]:
        b=getattr(pw,eng).launch(executable_path=os.getenv('CAW_'+eng.upper()+'_BIN'))
        try:
            for site in sites:check(b,eng,w,h,site)
        finally:b.close()
with destination.open('x',encoding='utf8') as stream:
    json.dump({'at':datetime.datetime.now(datetime.timezone.utc).isoformat(),'minimum':minimum,'tests':tests},
        stream,indent=2,ensure_ascii=False)
if any(item['errors'] for item in tests):sys.exit(1)
