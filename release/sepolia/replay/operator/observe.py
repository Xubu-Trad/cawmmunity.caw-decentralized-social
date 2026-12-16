"""Opt-in read-only Sepolia controls. No keys, cookies, wallet or transaction submission.
Uses fixed public endpoints. Keep raw files local. Receipt and proof checks run separately.
"""
import argparse, datetime, hashlib, json, ssl, time
from pathlib import Path
from urllib import request, error

SOURCES={
    'panda':'https://rpc.sepolia.ethpandaops.io',
    'publicnode':'https://ethereum-sepolia-rpc.publicnode.com',
    'thirdweb':'https://sepolia.rpc.thirdweb.com',
    'tenderly':'https://sepolia.gateway.tenderly.co'
}
HISTORY="0x0000f90827f1c53a10cb7a02335b175320002935"
TARGET="0xdc1cbfea6d8a45809ba775d0f6f3180018ff1d74c60212f1095e7b0caf3c0ef5"
MIDDLE="0x01b685aaae4fc7fb90151087a71a7029e1a896064765d2d05ed5506ef58b3954"
TIP="0x2fd9f342013e9e4cbe612c90bfc69a6b99adf14fccf9162828940fee865eb5cf"

def prove(slots,anchor):
    return 'eth_getProof',[HISTORY,['0x%064x'%s for s in slots],{'blockHash':anchor,'requireCanonical':True}]

queries={
 'network':('eth_chainId',[]),
 'block':('eth_getBlockByHash',[TARGET,False]),
 'receipts':('eth_getBlockReceipts',[TARGET]),
 'pair':prove([4679,4740],MIDDLE),
 'link':prove([12334502%8191],TIP),
 'middle':('eth_getBlockByHash',[MIDDLE,False]),
 'child':('eth_getBlockByNumber',[hex(12332134),False]),
 'parent':('eth_getBlockByNumber',[hex(12332133),False]),
 'tip':('eth_getBlockByHash',[TIP,False]),
 'pre':('eth_getBlockByNumber',[hex(12332194),False])
}

# Compare the timestamp and parent beacon root at the same ring keys
# on the execution parent and target (the target timestamp selects both).
BEACON="0x000f3df6d732807ef1319fb7b8bb8522d0beac02"
PRE="0x6d6791d496050bdc0fe8e4d1bf11f88d60793274542d7dbd5552bc69d351828f"
keys=['0x%064x'%n for n in [1797204564%8191,1797204564%8191+8191]]
states={'network':queries['network'],**{
    label:('eth_getProof',[BEACON,keys,{'blockHash':anchor,'requireCanonical':True}])
    for label,anchor in [('before',PRE),('after',TARGET)]
}}

class NoRedirect(request.HTTPRedirectHandler):
    def redirect_request(self, *args):return None

def read(src,folder,plan=queries):
    folder.mkdir(mode=0o700,parents=True,exist_ok=False)
    opener=request.build_opener(NoRedirect(),request.HTTPSHandler(context=ssl.create_default_context()))
    record={'source':src,'endpoint':SOURCES[src],'checked':False,'independentOperator':False,'results':{}}
    for key,(method,params) in plan.items():
        row={'method':method,'params':params,'at':datetime.datetime.now(datetime.timezone.utc).isoformat()}
        record['results'][key]=row
        raw=json.dumps({'jsonrpc':'2.0','id':1,'method':method,'params':params}).encode()
        try:
            req=request.Request(SOURCES[src],data=raw,headers={'Content-Type':'application/json','Accept':'application/json','User-Agent':'CAW-historical-rehearsal/1'})
            with opener.open(req,timeout=20) as handle:
                if handle.geturl()!=SOURCES[src] or handle.status!=200:raise ValueError('unexpected endpoint')
                data=handle.read(4*1024*1024+1)
            if len(data)>4*1024*1024:raise ValueError('oversize')
            response=json.loads(data)
            if response.get('jsonrpc')!='2.0' or response.get('id')!=1:raise ValueError('wrong envelope')
            result=response.get('result')
            if 'error' in response:
                row['rpcError']=int(response['error']['code'])
            elif result is None:row['null']=True
            elif key=='network' and result!='0xaa36a7':row['wrongNetwork']=True
            else:
                row['sha256']=hashlib.sha256(data).hexdigest()
                row['bytes']=len(data)
                with (folder/(key+'.json')).open('xb') as out:out.write(data)
        except Exception as exc:
            row['failure']=type(exc).__name__
            if isinstance(exc,error.HTTPError):row['http']=int(exc.code)
        print(src,key,str(row.get('bytes') or row.get('http') or row.get('rpcError') or row.get('failure') or 'unavailable'),flush=True)
        if key=='network' and 'sha256' not in row:break
        time.sleep(.25)
    (folder/'observation.json').write_text(json.dumps(record,indent=2)+'\n')
    return len(record['results'])==len(plan) and all('sha256' in r for r in record['results'].values())

if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('--online',action='store_true',required=True)
    p.add_argument('--state',action='store_true',help='Capture the two beacon ring reads in a separate folder')
    p.add_argument('out',type=Path)
    p.add_argument('providers',choices=list(SOURCES),nargs='+')
    args=p.parse_args()
    answers=[read(src,args.out/src,states if args.state else queries) for src in args.providers]
    if not all(answers):raise SystemExit(2)
