"""Verify public response bytes and navigation using only the local workers."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright, expect
from qa import inventory
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'reader-review'))
from check_capture import check
from check_delivery import Captured
from public import verify_delivery

MODES={'first':'A','paired':'P','english':'E'}

def pins(root):
    return {line[66:]:line[:64] for line in (root/'preview/SHA256SUMS').read_text().splitlines()}

def delivery(root,pages):
    verified={}
    for mode,key in MODES.items():
        part=root/mode
        manifest=inventory(part)
        lookup=pins(part)
        for name in ('codes','tech'):
            host='cawmmunity.'+name
            src=pages/(name+'-'+key)
            registry=json.loads((src/'index.json').read_bytes())
            worker=next(site for site in manifest['sites'] if site['domain']==host)
            files=[k.split('/')[1] for k in lookup if k.startswith(host+'/')]
            assert set(registry)=={'/','/api/flock'}|{'/'+f for f in files}
            assert len(files)==worker['assets']
            for f in files+['']:
                data=Captured(src,f)
                target=f or 'index.html'
                other='tech' if name=='codes' else 'codes'
                if key!='E' and target==other+'.html':
                    assert data.status==308 and not data.body()
                    assert data.headers.get('location')=='https://cawmmunity.'+other+'/'
                    assert data.headers.get('cache-control')=='no-store'
                    continue
                assert data.status==200,(host,target,data.status)
                assert hashlib.sha256(data.body()).hexdigest()==lookup[host+'/'+target]
                if key!='E':
                    # Images alone use the inherited five-minute public cache.
                    if Path(target).suffix in ('.webp','.svg','.jpg','.png','.ico','.avif','.gif'):
                        assert data.headers['content-type'].startswith('image/')
                        assert data.headers['cache-control']=='public, max-age=300'
                        assert data.headers['cross-origin-resource-policy']=='same-origin'
                        assert data.headers['x-content-type-options']=='nosniff'
                    else:
                        verify_delivery(target,data,host,lookup)
                    continue
                # The early edition inherits the complete English host's response rules.
                # Verify every prior response header byte for byte, including cache behavior.
                legacy=pages/('tech11' if name=='tech' else 'codes14')
                old=Captured(legacy,f.replace('-king.webp','-vale.webp'))
                assert data.headers==old.headers,(name,target)
                assert data.headers.get('x-content-type-options')=='nosniff'
                assert data.headers.get('referrer-policy')=='no-referrer'
                if target.endswith('.html'):
                    def policy(document):
                        return next(l.strip() for l in document.splitlines() if b'Content-Security-Policy' in l)
                    assert policy(data.body())==policy(old.body())
            refused=[]
            if key!='E':
                for f,h in [('index.html','content-security-policy'),('ledger.html','x-frame-options'),
                            ('ledger.js','cache-control'),('reading.css','cross-origin-resource-policy'),
                            ('index.html','referrer-policy'),('index.html','permissions-policy'),
                            ('i18n.js','x-content-type-options'),('i18n.js',None)]:
                    record=Captured(src,f) if h else Captured(pages/(name+('-A' if key=='P' else '-P')),f)
                    if h:del record.headers[h]
                    try: verify_delivery(f,record,host,lookup)
                    except ValueError:refused.append(h or 'other-variant')
                    else:raise ValueError('Accepted mismatched '+str(h))
            verified[name+'-'+key]={'worker':worker['worker'],'files':len(files),'refused':refused,
                   'posture':'existing English hosting rules' if key=='E' else 'reading rules'}
    return verified

def report(args):
    result=delivery(args.root,args.pages)
    if not args.engine:
        print(json.dumps(result,indent=2))
        return
    assert args.out and not args.out.exists()
    args.out.mkdir()
    rows=[]
    with sync_playwright() as p:
        engine=args.engine
        b=getattr(p,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
        try:
            for site in ('codes','tech'):
                for mode in ('first','paired'):
                    label=MODES[mode]
                    lookup=pins(args.root/mode)
                    for width in (390,1440):
                        rows.append(check(b,engine,args.pages/(site+'-'+label),site,label,width,lookup,args.out))
        finally:b.close()
    result={'workers':result,'rows':rows,'hosted':False,'physicalApple':False}
    (args.out/'capture.json').write_text(json.dumps(result,ensure_ascii=False,indent=2)+'\n')
    assert len(rows)==8 and all(x['status']=='PASS_WITHIN_SCOPE' for x in rows)

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('root',type=Path)
    p.add_argument('pages',type=Path)
    p.add_argument('--engine',choices=['chromium','webkit','firefox'])
    p.add_argument('--out',type=Path)
    report(p.parse_args())
