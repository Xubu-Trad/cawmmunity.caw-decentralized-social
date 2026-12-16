"""Check the optional first release against separately obtained deployment records."""
import argparse
import json
from hashlib import sha256
from pathlib import Path

from check_archive import identify, require

PIN='e004df685ce1ee1257b08c946018e890fcbd13a77d43cae57de2d2fc8275964b'
BASE='fa43524d6063bf887d21250e80506c2e882172198945e228c3b57013690c546a'

def load_manifest(file):
    data=file.read_bytes()
    require(sha256(data).hexdigest()==PIN,'unexpected first-release manifest')
    report=json.loads(data)
    require(report['candidate']==BASE and report['release']=='HOLD' and
            not report['deploy'] and not report['publicSigning'],'approval outside scope')
    return report

def main():
    p=argparse.ArgumentParser(description=__doc__)
    p.add_argument('manifest',type=Path)
    p.add_argument('domain',choices=['cawmmunity.tech','cawmmunity.codes'])
    p.add_argument('archive',type=Path)
    p.add_argument('expected',help='sha256:… from the host, or predict to inspect before saving')
    args=p.parse_args()
    report=load_manifest(args.manifest)
    result=identify(args.archive,args.domain,report)
    if args.expected!='predict':
        require(result['stored']==args.expected,'saved representation mismatch')
    print(json.dumps({**result,'compared':args.expected!='predict'}))

if __name__=='__main__':main()
