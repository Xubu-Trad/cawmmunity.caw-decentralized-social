"""Fetch only unmodified, redistributable Latin font files with their own licenses.
Use pinned font lock for repeats. No package install, lifecycle commands or site callbacks.
"""
import base64,io,hashlib,sys,json,tarfile
from urllib.request import urlopen
from pathlib import Path
from urllib.parse import quote
assets=Path(sys.argv[1])
assets.mkdir(exist_ok=True)
listing=assets/'record.json'
lock=json.loads(listing.read_text()) if listing.exists() else {}
out={}
def get(url,limit):
    with urlopen(url,timeout=40) as r:
        assert r.url==url
        data=r.read(limit+1)
        assert len(data)<=limit
        return data
for slug in ['atkinson-hyperlegible','source-serif-4','literata','ibm-plex-mono','space-grotesk','lora','crimson-pro','ibm-plex-sans']:
    base='https://registry.npmjs.org/@fontsource/'
    if slug in lock:
        dist=lock[slug]
    else:
        attrs=json.loads(get(base+slug+'/latest',120000))
        assert attrs['name']=='@fontsource/'+slug
        dist=dict(version=attrs['version'],integrity=attrs['dist']['integrity'],source=attrs['dist']['tarball'])
    assert dist['source']==base+slug+'/-/'+slug+'-'+dist['version']+'.tgz'
    pkg=get(dist['source'],10000000)
    assert 'sha512-'+base64.b64encode(hashlib.sha512(pkg).digest()).decode()==dist['integrity']
    with tarfile.open(fileobj=io.BytesIO(pkg),mode='r:gz') as ar:
        entries={'font-'+slug+'.woff2':'package/files/'+slug+'-latin-400-normal.woff2','font-'+slug+'.txt':'package/LICENSE'}
        digests={}
        for name,path in entries.items():
            item=ar.getmember(path)
            assert item.isfile() and item.size<180000
            data=ar.extractfile(item).read()
            if path.endswith('woff2'):
                assert data[:4]==b'wOF2'
            else:
                assert b'OPEN FONT LICENSE' in data.upper()
            digests[name]=hashlib.sha256(data).hexdigest()
            if slug in lock:assert digests[name]==dist['digests'][name]
            (assets/name).write_bytes(data)
            print(name,len(data),flush=True)
    out[slug]={**dist,'digests':digests}
    listing.write_text(json.dumps(out,indent=2)+'\n')
