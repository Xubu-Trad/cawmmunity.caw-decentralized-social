"""Check public artwork and executable assets against a separately rebuilt release.
Reads fixed, first-party public files, without cookies or redirects. No response bodies saved.
Python 3.10+. Run once per release, with a new output filename. No crawling or API access.
"""
from pathlib import Path
import datetime as dt
import json, re, http.client, hashlib, sys, time, runpy

here=Path(__file__).resolve().parent
checker=runpy.run_path(str(here.parent/'transport'/'check-delivery.py'))
def utc():
    return dt.datetime.now(dt.timezone.utc).isoformat()

def sample(site,art,files):
    paths={name for name in files if name.endswith(('.js','.css'))}
    entries=list(art.values())
    assert len(entries)==17 and all(len(group)==48 for group in entries)
    for group in entries:
        paths.update(group[k] for k in (('tech','journal','boards','bridge-tech') if site=='tech' else ('codes','bridge-codes')))
    if site=='tech':
        # Include every topic and Journal location, varying the chosen theme.
        for i,key in enumerate(entries[0]):
            if key not in ('tech','codes','journal','boards','bridge-tech','bridge-codes'):
                paths.add(entries[i%len(entries)][key])
    for name in sorted(paths):
        assert re.fullmatch(r'[A-Za-z0-9_-]+\.(?:webp|js|css)',name)
        assert re.fullmatch('[a-f0-9]{64}',files[name])
        yield name

def verify(site,files,art):
    result={'site':site,'documents':[],'files':{},'errors':[]}
    for i in range(3):
        try:
            response=checker['get'](site,files['index.html'])
            result['documents'].append(dict(utc=utc(),**response))
            if not response['recognized']:
                result['errors'].append('unrecognized delivery')
        except Exception as exc:
            result['errors'].append('document '+type(exc).__name__)
        time.sleep(.35)
    conn=http.client.HTTPSConnection('cawmmunity.'+site,timeout=25)
    try:
        for name in sample(site,art,files):
            time.sleep(.4)
            try:
                conn.request('GET','/'+name,headers={'Accept-Encoding':'identity'})
                response=conn.getresponse()
                if response.status!=200 or response.getheader('Content-Encoding','identity')!='identity':
                    result['errors'].append(name+' HTTP '+str(response.status))
                    conn.close()
                    break
                body=response.read(3_000_000)
                actual=hashlib.sha256(body).hexdigest()
                if not 0<len(body)<3_000_000 or actual!=files[name]:
                    result['errors'].append(name+' mismatch')
                    break
                result['files'][name]=actual
            except Exception as exc:
                result['errors'].append(name+' '+type(exc).__name__)
                break
    finally:
        conn.close()
    return result

if __name__=='__main__':
    if len(sys.argv)!=3:raise SystemExit('delivery.py PAIR FRESH_REPORT')
    root=Path(sys.argv[1])
    out=Path(sys.argv[2])
    if out.exists():raise SystemExit('choose a new output')
    release=json.loads((root/'build.json').read_bytes())
    art=json.loads((root/'illustrations.json').read_bytes())
    report={'revision':release['revision'],'started':utc(),'sites':[]}
    for site in ('codes','tech'):
        check=verify(site,release['builds'][site]['files'],art)
        report['sites'].append(check)
        print(site, len(check['files']),check['errors'],flush=True)
    report['finished']=utc()
    with out.open('x') as f:
        json.dump(report,f,indent=2)
        f.write('\n')
    if any(v['errors'] for v in report['sites']):raise SystemExit(1)
