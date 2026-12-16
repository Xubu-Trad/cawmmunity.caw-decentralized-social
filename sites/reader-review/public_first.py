"""Compare the first site's deployed public pages after separate authorization. Signed-out GETs only."""
import argparse
import datetime as dt
from hashlib import sha256
import json
import os
from pathlib import Path
import sys

from check_first import load_manifest, require, BASE
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'reading'))
from public import landing
from playwright.sync_api import sync_playwright

def inventory(path,manifest,domain):
    raw=(path/'SHA256SUMS').read_bytes()
    require(sha256(raw).hexdigest()==manifest['inventory'],'wrong first-release inventory')
    lookup={line[66:]:line[:64] for line in raw.decode().splitlines()}
    require(len(lookup)==200 and lookup[domain+'/i18n.js']==manifest['changes'][domain+'/i18n.js']['to'],
            'wrong language reader')
    return lookup

def check_js(data,expected):
    digest=sha256(data).hexdigest()
    require(digest==expected,'language reader differs')
    return digest

def paired_inventory(folder,manifest,domain):
    original=Path(__file__).resolve().parents[1]/'reading/candidate.json'
    require(sha256(original.read_bytes()).hexdigest()==BASE,'unexpected paired release')
    source=json.loads(original.read_bytes())
    reference=source['ledger']['companion']['inventory']
    require(manifest['sourceInventory']==reference,'unexpected original inventory')
    original_reader=manifest['changes'][domain+'/i18n.js']['from']
    return inventory(folder,{'inventory':reference,'changes':{domain+'/i18n.js':{'to':original_reader}}},domain)

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('folder',type=Path,help='Output directory of separate.mjs')
    p.add_argument('domain',choices=['cawmmunity.tech','cawmmunity.codes'])
    p.add_argument('report',type=Path)
    p.add_argument('--after-publication',action='store_true',required=True)
    p.add_argument('--paired',type=Path,help='When switching back to the paired release, pass the paired preview here')
    p.add_argument('--captures',type=Path,help='New directory for private signed-out visual evidence')
    a=p.parse_args()
    require(not a.report.exists(),'use a fresh result')
    manifest=load_manifest(a.folder/'separate.json')
    domain=a.domain
    expected=inventory(a.folder/'preview',manifest,domain)
    variant='first'
    if a.paired:
        expected=paired_inventory(a.paired,manifest,domain)
        variant='paired'
    result={'variant':variant,'at':dt.datetime.now(dt.timezone.utc).isoformat(),'domain':domain,'appleSafari':'NOT_RUN','visits':[]}
    if a.captures: a.captures.mkdir()
    with sync_playwright() as p:
        for engine in ('chromium','firefox','webkit'):
            browser=getattr(p,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
            try:
                for width in (390,1440):
                    site=domain.split('.')[1]
                    folder=a.captures/f'{engine}-{site}-{width}' if a.captures else None
                    row=landing(browser,width,site,expected,folder)
                    result['visits'].append(dict(engine=engine,**row))
                    context=browser.new_context(viewport={'width':width,'height':900},service_workers='block')
                    try:
                        response=context.request.get('https://'+domain+'/i18n.js',max_redirects=0)
                        require(response.status==200,'missing reader')
                        result['visits'][-1]['reader']=check_js(response.body(),expected[domain+'/i18n.js'])
                    except Exception as exc:
                        result['visits'][-1].update(statusCheck='FAIL',readerFailure=str(exc).splitlines()[0][:120])
                    finally:
                        context.close()
            finally:browser.close()
    with a.report.open('x',encoding='utf8') as out:out.write(json.dumps(result,indent=2)+'\n')
    require(len(result['visits'])==6 and all(x['statusCheck']=='PASS_WITHIN_SCOPE' for x in result['visits']),
            'public version differs or a check failed')

if __name__=='__main__':main()
