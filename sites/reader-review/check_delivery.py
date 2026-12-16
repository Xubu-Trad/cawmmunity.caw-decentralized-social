"""Run the release identity checks on captured local Worker responses. Never contact the domains."""
from pathlib import Path
import json
import sys
from check_first import load_manifest,require
from public_first import inventory,paired_inventory
from public import verify_delivery

class Captured:
    def __init__(self, folder, name):
        index=json.loads((folder/'index.json').read_bytes())
        record=index['/'+name]
        self.status=record['status']
        self.headers=record['headers']
        self.data=(folder/record['file']).read_bytes()

    def body(self):
        return self.data


def run(first,paired,pages):
    manifest=load_manifest(first/'separate.json')
    refused=[]
    valid=[]
    for site in ('codes','tech'):
        domain='cawmmunity.'+site
        refs={'A':inventory(first/'preview',manifest,domain),'P':paired_inventory(paired,manifest,domain)}
        for key,other in (('A','P'),('P','A')):
            folder=pages/(site+'-'+key)
            lookup=refs[key]
            for name in ('index.html','reading.js','reading.css','i18n.js','ledger.js','ledger.css','ledger.html'):
                sample=Captured(folder,name)
                require(verify_delivery(name,sample,domain,lookup)==lookup[domain+'/'+name],'delivery mismatch')
                valid.append((site,key,name))
            def reject(name,sample,label):
                try:
                    verify_delivery(name,sample,domain,lookup)
                except ValueError as exc:
                    refused.append((site,key,label,str(exc)))
                else:
                    raise ValueError('expected a different result for '+label)
            reject('i18n.js',Captured(pages/(site+'-'+other),'i18n.js'),'wrong rollout script')
            for name,header in (('index.html','content-security-policy'),('ledger.html','x-frame-options'),
                                ('ledger.js','cache-control'),('reading.css','cross-origin-resource-policy'),
                                ('index.html','referrer-policy'),('index.html','permissions-policy'),
                                ('i18n.js','x-content-type-options')):
                sample=Captured(folder,name)
                del sample.headers[header]
                reject(name,sample,'missing '+header)
    require(len(valid)==28 and len(refused)==32,'missing checks')
    return dict(source='LOCAL_WORKER_CAPTURES',live=False,files=valid,refused=refused)


if __name__=='__main__':
    if len(sys.argv)!=4:
        raise SystemExit('Expected first, paired/preview and proof/pages directories')
    print(json.dumps(run(*map(Path,sys.argv[1:])),indent=2))
