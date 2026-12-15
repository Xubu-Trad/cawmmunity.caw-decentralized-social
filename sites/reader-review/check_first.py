"""Check the optional first release against separately obtained deployment records."""
import argparse
import json
from hashlib import sha256
from pathlib import Path

from check_archive import identify, require

PIN='7f862414b89c51289b52aa4a7e7387b77b7115ed554e8247e316983c5772a7a7'
BASE='0f3767c570cb72cc0645b5846ff9892a0745ab52737e32ed352e8b09bfeefa3a'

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
