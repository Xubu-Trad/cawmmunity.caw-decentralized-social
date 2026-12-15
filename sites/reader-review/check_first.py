"""Check the optional first release against separately obtained deployment records."""
import argparse
import json
from hashlib import sha256
from pathlib import Path

from check_archive import identify, require

PIN='a24b7415e6552c61f989ea3514fc5e9c28a4c31bfbc7a6c1f798aee3cc95df9d'
BASE='c1193ad07af7e6a9c72ebf1ac54c028c5d3e11766ca963a630cbb00ab507cb9b'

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
