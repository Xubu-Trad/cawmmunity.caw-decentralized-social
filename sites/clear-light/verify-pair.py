"""Compare the released parent, preview and pinned candidate. Output contains no visitor or hosting data."""
import hashlib, json, pathlib, re, sys
if not __debug__: raise ValueError('Run with assertions enabled')
a,b,c,out=map(pathlib.Path,sys.argv[1:])
assert not out.exists()
styles=pathlib.Path(__file__).with_name('retry.css').read_bytes().replace(b'\r\n',b'\n')
def file(p): return p.read_bytes()
def value(p): return json.loads(file(p))
def sha(p): return hashlib.sha256(file(p)).hexdigest()
def release(p):
    m=value(p/'release.json')
    listing=p/'preview'/'SHA256SUMS'
    assert sha(listing)==m['inventory']
    manifests={}
    for h,t in [s.split('  ') for s in listing.read_text().splitlines()]:
        d,n=t.split('/')
        assert t not in manifests and d in ('cawmmunity.tech','cawmmunity.codes')
        assert sha(p/d/'public'/n)==sha(p/'preview'/t)==h
        manifests[t]=h
    assert len(manifests)==306
    for site in m['sites']:
        d=site['domain']
        assert site['worker']==sha(p/d/'dist/server/index.js')
    return m,manifests
baseline,old=release(a)
preview,candidate=release(b)
target,final=release(c)
assert old.keys()==candidate.keys()==final.keys()
assert baseline['revision']=='49e7332144fea980f93c2a1ed4c06ce95894c1fc' and baseline['inventory']=='ab11eaa92d446f7fbc8d7082f9833c2bb1e645d224f39b1e845049ed83a71592'
assert re.fullmatch('[0-9a-f]{40}',target['revision']) and preview['revision']=='preview'
assert target['edition']==preview['edition'] and target['edition'] in ('Reading 16.2 · In Clear Light','Reading 16.3 · In Clear Light')
start=target['edition']=='Reading 16.3 · In Clear Light'
if start:
    styles+=b'\n'+pathlib.Path(__file__).with_name('start.css').read_bytes().replace(b'\r\n',b'\n')
scripts=["i-tools.js","i-veil.js","i-scenes.js","i-social.js","i-intro.js","i-journal.js","i-motion.js","edition.js","reading.js"] if start else ['i-social.js']
for m in [target,preview]:
    assert m['publicTransactions'] is False and m['translations']=='draft'
    assert sorted((i['domain'],i['database']) for i in m['sites'])==[('cawmmunity.codes',False),('cawmmunity.tech',True)]
assert target['base']==baseline['inventory']==preview['base']
report={'source':target['revision'],'stamp':target['stamp'],'parent':baseline['revision'],'releaseDigest':sha(c/'release.json'),'inventory':target['inventory'],'assetsChecked':len(final),'sites':[]}
for site in target['sites']:
    d=site['domain']
    cross='codes.html' if d.endswith('tech') else 'tech.html'
    pages={d+'/index.html',d+'/'+cross}
    script=d+'/i-social.js'
    names={k for k in final if k.startswith(d+'/')}
    changes=pages|{d+'/'+n for n in scripts}|{d+'/reading.css'}
    assert {k for k in names if old[k]!=final[k]}==changes
    for m in [target,preview]:
        assert changes=={k for k in m['changed'] if k.startswith(d+'/')}
    assert {k for k in names if candidate[k]!=final[k]}==pages
    for k in pages:
        for p,meta in [(a,baseline),(b,preview)]:
            assert file(p/'preview'/k).replace(meta['stamp'].encode(),target['stamp'].encode())==file(c/'preview'/k)
    essential=['.openai/hosting.json','build-worker.mjs']
    if d.endswith('tech'): essential+=['flock-api.mjs','drizzle/0000_flock.sql','drizzle/0001_note_photos.sql']
    assert all(sha(a/d/k)==sha(b/d/k)==sha(c/d/k) for k in essential)
    assert old[script]!=candidate[script]==final[script]
    assert file(c/d/'public/reading.css')==file(a/d/'public/reading.css')+b'\n'+styles
    assert final[script]==('ecd156b1d9deac076584cdfbd1375c2c5ca9e7a72c71cc09ca211d0b8a31fca5' if start else '0b890ad7a88107221f7ac2404d3a4ec9ecd244f949e903c93336b110a962d50e')
    report['sites'].append({'domain':d,'client':final[script],'worker':site['worker'],'assets':len(names),'changed':sorted(changes),'onlyReleaseStampDiffersFromPreview':True,'unchangedInfrastructure':essential,'styling':final[d+'/reading.css']})
assert len({v['client'] for v in report['sites']})==1
report['complete']=True
with out.open('x',encoding='utf8') as f: json.dump(report,f,indent=2);f.write('\n')
print('checked',len(final),'in each of 3 builds. SHA-256',report['sites'][0]['client'])
