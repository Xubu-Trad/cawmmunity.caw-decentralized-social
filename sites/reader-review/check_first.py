"""Check the optional first release against separately obtained deployment records."""
import argparse
import json
from hashlib import sha256
from pathlib import Path

from check_archive import identify, require

PIN='2d9eb39b56513f8e1b52ec0fa2ea9d025dd5f16f280e6f1b089612db0e8ac3ee'
BASE='8827ee49527fbafab240f84a045ba56c927c11bb6538d4d321fda209cefae99a'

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
