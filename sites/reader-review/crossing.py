"""Exercise a staggered release with captured responses only and no upstream fetch."""
import argparse,json,os,sys
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright,expect
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('pages',type=Path)
parser.add_argument('out',type=Path)
parser.add_argument('--mode',choices=['both','old','first','next'],default='both')
parser.add_argument('--engines',nargs='+',default=['chromium','firefox','webkit'])
parser.add_argument('--widths',type=int,nargs='+',default=[390,1440])
parser.add_argument('--language',nargs='+',default=['fa','ja','es','en'])
parser.add_argument('--availability',action='store_true',help='Exercise the visible fee link in the guide disclosure')
args=parser.parse_args()
if not __debug__:raise RuntimeError('Checks require Python assertions')
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'reading'))
from screens import switch
assert not args.out.exists()
records={}
for path in args.pages.iterdir():
    if path.is_dir():
        source=json.loads((path/'index.json').read_bytes())
        records[path.name]={k:{'status':v['status'],'headers':v['headers'],'file':path/v['file']} for k,v in source.items()}
def check(browser,width,source,dest,lang,goal,engine):
    name='https://cawmmunity.'
    marked=source in ('tech-P','codes-P')
    c=browser.new_context(viewport={'width':width,'height':850},locale='en-US',
                          reduced_motion='reduce',offline=engine=='chromium',
                          proxy={'server':'http://127.0.0.1:1'},service_workers='block')
    available={'cawmmunity.'+x[:-2]:x for x in (source,dest)}
    missed=[]
    def local(route):
        r=route.request
        url=urlsplit(r.url)
        if url.scheme!='https' or url.netloc not in available or r.method!='GET':
            missed.append('external or unsupported')
            return route.abort()
        reply=records[available[url.hostname]].get(url.path)
        if not reply:
            if url.path.startswith('/api/'):reply=records[available[url.hostname]]['/api/flock']
            else:
                if url.path != '/favicon.ico':missed.append(url.path)
                return route.fulfill(status=404,body='Missing local resource')
        route.fulfill(status=reply['status'],headers=reply['headers'],body=reply['file'].read_bytes())
    # Firefox and WebKit GTK can stop this top-level request before a handler can fulfill it in offline mode.
    # Every request is fulfilled or aborted locally. There is no route continuation or fetch.
    c.route('**/*',local)
    result={'from':source,'to':dest,'choice':lang,'goal':goal,'width':width}
    try:
        page=c.new_page()
        page.set_default_timeout(9000)
        response=page.goto(name+source[:-2]+'/')
        assert response.status==200
        switch(page,lang)
        if args.availability:
            summary=page.locator('details.availability summary')
            summary.focus()
            page.keyboard.press('Enter')
            link=page.locator('details.availability a[data-cross][href$="#explore"]')
            expect(link).to_be_visible()
        else:
            link=page.locator('a[data-cross][href$="#'+goal+'"]').first
        expect(link).to_be_attached()
        result['link']=link.get_attribute('href')
        with page.expect_navigation(wait_until='load'):
            if link.is_visible():link.click()
            else:link.evaluate('e=>e.click()')
        page.wait_for_load_state('domcontentloaded')
        landing=urlsplit(page.url)
        target=name+dest[:-2]+'/'
        result.update(url=page.url,language=page.locator('html').get_attribute('lang'),
            destinationExists=page.locator('[id="'+goal+'"]').count()==1,
            servedBy='local captures',additional=missed)
        result['route']=('PASS_WITHIN_SCOPE' if
            landing.fragment==goal and page.url.startswith(target) and result['destinationExists'] else 'FAIL')
        if dest not in ('codes14','tech11') and marked and result['language']!=lang:result['languageLoss']=True
        if dest in ('codes14','tech11') and not marked and landing.fragment==goal:result['legacyLink']=True
        if landing.query or missed:result['route']='FAIL'
        if result['destinationExists']:
            result['visible']=page.locator('[id="'+goal+'"]').first.is_visible()
            if not result['visible']:result['route']='FAIL'
    except Exception as exc:
        result.update(route='FAIL',cause=str(exc).splitlines()[0][:150],additional=missed)
    finally:
        c.close()
    return result
tests={
  'old':[('codes-P','tech11','journal'),('codes-P','tech11','boards'),('tech-P','codes14','account-proof')],
  'first':[('codes-A','tech11','journal'),('codes-A','tech11','boards'),('tech-A','codes14','account-proof')],
  'next':[('codes-P','tech-A','journal'),('codes-P','tech-A','boards'),('tech-P','codes-A','account-proof')],
  'both':[('codes-P','tech-P','journal'),('codes-P','tech-P','boards'),('tech-P','codes-P','account-proof')]}
if args.availability:
    for mode,rows in tests.items():
        source,dest,_=rows[0]
        tests[mode]=[(source,dest,'explore')]
report={'source':'local worker captures only, requests fulfilled or aborted in all engines, loopback-only proxy fallback, offline flag in Chromium','rows':[]}
with sync_playwright() as p:
    for engine in args.engines:
        b=getattr(p,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
        try:
            for width in args.widths:
                for lang in args.language:
                    for view,dest,goal in tests[args.mode]:
                        result=check(b,width,view,dest,lang,goal,engine)
                        print(engine,width,lang,view,dest,goal,result['route'],result.get('url',result.get('cause','')),result.get('language',''),result.get('additional',[]),flush=True)
                        report['rows'].append(dict(engine=engine,version=b.version,**result))
        finally:b.close()
with args.out.open('x',encoding='utf-8') as f:f.write(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
if args.mode=='old':
    # This negative control must reach the other website with an unusable fragment.
    for row in report['rows']:
        assert row['route']=='FAIL' and not row.get('cause') and not row.get('additional')
        assert urlsplit(row['url']).fragment=='~'+row['choice']+'/'+row['goal']
    print('Expected old link failures observed')
    sys.exit(0)
if any(x['route']!='PASS_WITHIN_SCOPE' or x.get('languageLoss') for x in report['rows']):sys.exit(1)
