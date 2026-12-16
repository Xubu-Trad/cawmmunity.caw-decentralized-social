"""Run the proposed post-release interaction checks on local Worker fixtures only."""
import argparse
from hashlib import sha256
import json
import os
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
from check_first import load_manifest, require
from public_first import inventory, paired_inventory
from public import exercise,verify_delivery


def check(browser, engine, folder, site, release, width, pins, output):
    host='cawmmunity.'+site
    index=json.loads((folder/'index.json').read_bytes())
    skipped=[]
    misses=[]
    def fulfill(route):
        request=route.request
        url=urlsplit(request.url)
        if url.scheme!='https' or url.netloc!=host or request.method!='GET':
            misses.append('external or unsupported')
            return route.abort()
        if url.path.startswith('/api/'):
            skipped.append('api')
            return route.abort()
        item=index.get(url.path)
        if not item:
            if url.path!='/favicon.ico':
                misses.append('uncaptured')
            return route.fulfill(status=404,body='Missing local asset')
        path=(folder/item['file']).resolve()
        if path.parent!=folder.resolve():
            misses.append('path')
            return route.abort()
        data=path.read_bytes()
        asset=host+('/index.html' if url.path=='/' else url.path)
        if pins.get(asset)!=sha256(data).hexdigest():
            misses.append('unreviewed response')
            return route.abort()
        return route.fulfill(status=item['status'],headers=item['headers'],body=data)
    context=browser.new_context(viewport={'width':width,'height':900},locale='en-US',
        reduced_motion='reduce',service_workers='block',offline=engine=='chromium',
        proxy={'server':'http://127.0.0.1:1'})
    context.route('**/*',fulfill)
    result=dict(width=width,site=site,variant=release,engine=engine,version=browser.version,
                captures=[],misses=misses,skipped=skipped)
    pictures=output/f'{engine}-{site}-{release}-{width}'
    pictures.mkdir()
    try:
        page=context.new_page()
        response=page.goto('https://'+host+'/')
        verify_delivery('index.html',response,host,pins)
        exercise(page,pictures,site,pins,result)
        expected=['home','languages','availability']+(['fee-example'] if site=='tech' else [])+['ledger']
        require([x['name'] for x in result['captures']]==expected and not misses,'view or route missing')
        require(result['switched']==['ja','fa','es','en'],'missing language')
        result['status']='PASS_WITHIN_SCOPE'
    except Exception as exc:
        result.update(status='FAIL',cause=str(exc).splitlines()[0][:150])
    finally:
        context.close()
    print(engine,site,release,width,result['status'],result.get('cause',''),misses[:3],flush=True)
    return result


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    for name in ('first','paired','pages','out'):
        parser.add_argument(name,type=Path)
    parser.add_argument('engine',choices=['chromium','firefox','webkit'])
    a=parser.parse_args()
    require(__debug__,'enable assertions')
    manifest=load_manifest(a.first/'separate.json')
    a.out.mkdir()
    rows=[]
    with sync_playwright() as pw:
        browser=getattr(pw,a.engine).launch(executable_path=os.getenv('CAW_'+a.engine.upper()+'_BIN'))
        try:
            for site in ('codes','tech'):
                host='cawmmunity.'+site
                for variant,lookup in (('A',inventory(a.first/'preview',manifest,host)),
                                       ('P',paired_inventory(a.paired,manifest,host))):
                    for width in (390,1440):
                        rows.append(check(browser,a.engine,a.pages/(site+'-'+variant),site,variant,width,lookup,a.out))
        finally:
            browser.close()
    report=dict(candidate=manifest['candidate'],local=True,hosted=False,published=False,
                appleSafari='NOT_RUN',rows=rows)
    with (a.out/'local.json').open('x') as f:
        json.dump(report,f,indent=2)
        f.write('\n')
    require(len(rows)==8 and all(x['status']=='PASS_WITHIN_SCOPE' for x in rows),'incomplete local exercise')

if __name__=='__main__':
    main()
