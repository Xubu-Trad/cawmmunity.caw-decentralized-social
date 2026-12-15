"""Bundle a signed-out local reader separately from the distributable Ledger.
Never load a Journal database, account or hosting credentials. No upload.
"""
import argparse
from pathlib import Path
from zipfile import ZIP_STORED, ZipFile, ZipInfo
import json, re, runpy

here = Path(__file__).resolve().parent
edition = runpy.run_path(str(here.parent / 'edition/pack.py'))
read, digest, need = map(edition.get, ['read', 'digest', 'need'])


def bundle(preview, ledger, dest):
    index = read(preview/'SHA256SUMS', 65536)
    items = {'preview/SHA256SUMS': index, 'preview.mjs': read(here/'preview.mjs',32768)}
    for line in index.decode('ascii').splitlines():
        m = re.fullmatch(r'([0-9a-f]{64})  (cawmmunity\.(?:codes|tech)/[a-z0-9][a-z0-9.-]+)',line)
        need(m, 'unexpected name')
        pin, name = m.groups()
        body = read(preview/name,8*1024*1024)
        need(digest(body)==pin and 'preview/'+name not in items, 'incorrect preview digest')
        items['preview/'+name]=body
    need(len(items)==202,'unexpected file count')
    for domain in ('cawmmunity.tech','cawmmunity.codes'):
        need(len([k for k in items if k.startswith('preview/'+domain+'/')])==100,'unexpected site')
        need(items['preview/'+domain+'/ledger.js']==read(ledger/'entry.js',4*1024*1024),'different Ledger')
    items['READ-ME.txt']=(
        'CAW | Signed-out reading preview\n\nExtract the archive first. Open a terminal in this folder and run\n\n'
        '    node preview.mjs\n\nUse the two local addresses it prints. Press Enter to stop.\n'
        'Built and checked with Node.js 24.20.0. No npm install or wallet needed.\n'
        'Interface drafts. No live Journal account or shared storage here. No transactions.\n'
        'External links leave this preview. See the separate digest record before running any code.\n'
    ).encode('ascii')
    car, info=edition['ledger'](ledger)
    dest.mkdir()
    zipfile=dest/'reading-preview.zip'
    with ZipFile(zipfile,'x',compression=ZIP_STORED) as release:
        for name,body in sorted(items.items()):
            meta=ZipInfo(name,(1980,1,1,0,0,0))
            meta.create_system=3
            meta.external_attr=0o100644 << 16
            release.writestr(meta,body)
    with ZipFile(zipfile) as archive:
        need(archive.testzip() is None and set(items)==set(archive.namelist()),'zip check')
        for name,body in items.items():
            need(archive.read(name)==body,'unpack '+name)
    with (dest/'ledger.car').open('xb') as f:
        f.write(car)
    info.update(profile='caw-ledger-unixfs-v1',carSha256=digest(car),bytes=len(car),uploaded=False,
                independentlyPinned=False,independentOperator=False,
                companion=dict(inventory=digest(index),sha256=digest(zipfile.read_bytes()),files=len(items)))
    (dest/'artifacts.json').write_text(json.dumps(info,indent=2,sort_keys=True)+'\n',encoding='utf8',newline='\n')
    return info


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    for label in ('preview','ledger','output'):
        cli.add_argument(label,type=Path)
    args=cli.parse_args()
    info=bundle(args.preview,args.ledger,args.output)
    print(info['root'],info['carSha256'],info['companion']['sha256'])
