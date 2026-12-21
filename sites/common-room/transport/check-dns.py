"""Read-only DNSSEC publication check with BIND delv, dnspython and HTTPS RDAP.
An RDAP match is separate evidence. Only an authenticated parent DS completes the chain.
"""
import sys,subprocess,json,socket,datetime,http.client,concurrent.futures
from pathlib import Path
if not __debug__: raise RuntimeError("Run Python with normal assertion checks enabled.")
import dns.exception,dns.name,dns.rdata,dns.rdatatype,dns.rrset,dns.query,dns.dnssec,dns.message,dns.flags
REG={'tech':'rdap.radix.host','codes':'rdap.identitydigital.services'}
def parent_keys(tld):
    for resolver in ['1.1.1.1','8.8.8.8']:
        result=subprocess.run(['delv','@'+resolver,tld+'.','DNSKEY'],capture_output=True,text=True,timeout=30)
        rows=[s.split() for s in result.stdout.splitlines()]
        if '; fully validated' in result.stdout and result.returncode==0:
            keys=[' '.join(r[4:]) for r in rows if len(r)>7 and r[0]==tld+'.' and r[3]=='DNSKEY']
            if keys: return dns.rrset.from_text_list(tld+'.',300,'IN','DNSKEY',keys)
    raise ValueError('Parent DNSKEY was not authenticated by delv')
def rdap(tld):
    con=http.client.HTTPSConnection(REG[tld],timeout=20)
    try:
        con.request('GET','/rdap/domain/cawmmunity.'+tld)
        r=con.getresponse()
        assert r.status==200
        obj=json.loads(r.read(100000))
        assert obj['ldhName'].lower()=='cawmmunity.'+tld
        return [dns.rdata.from_text(1,'DS',f"{d['keyTag']} {d['algorithm']} {d['digestType']} {d['digest']}") for d in obj['secureDNS']['dsData']]
    finally:
        con.close()
def ask(s,name,kind):
    req=dns.message.make_query(name,kind,want_dnssec=True,flags=0,payload=1232)
    addr=socket.gethostbyname(s)
    for attempt_number in range(3):
        try:
            msg,_=dns.query.udp_with_fallback(req,addr,timeout=5)
            break
        except (dns.exception.Timeout,TimeoutError):
            if attempt_number==2: raise
    assert msg.flags&dns.flags.AA and msg.rcode()==0,(s,kind,msg.rcode(),msg.flags)
    data=next((r for r in msg.answer if r.name==name and r.rdtype==dns.rdatatype.from_text(kind)),None)
    if data is None:
        if kind=='DS' and any(r.rdtype==dns.rdatatype.SOA for r in msg.authority): return None,None
        raise ValueError(s+' no '+kind+' record for '+str(name))
    sig=next(r for r in msg.answer if r.name==name and r.rdtype==dns.rdatatype.RRSIG and r.covers==data.rdtype)
    return data,sig
def corresponds(zone,k,ds):
    return dns.dnssec.key_id(k)==ds.key_tag and k.algorithm==ds.algorithm and dns.dnssec.make_ds(zone,k,ds.digest_type)==ds
def validate(tld):
    domain='cawmmunity.'+tld
    name=dns.name.from_text(domain+'.')
    keys_of_parent=parent_keys(tld)
    registry=rdap(tld)
    assert registry
    entry={'registryKeyTags':[d.key_tag for d in registry],'parentKeySetValidated':True,'parents':{},'namecheap':{}}
    delegated=[]
    parents=sorted(set(s.strip() for s in subprocess.check_output(['dig','@1.1.1.1',tld+'.','NS','+short'],text=True).splitlines() if s.endswith('.')))[:3]
    assert len(parents)>=2 and all(s.endswith((".trs-dns.com.",".trs-dns.net.",".trs-dns.info.",".nic.codes.")) for s in parents), "Unexpected parent service, recheck before proceeding"
    for server in parents:
        records,sig=ask(server,name,'DS')
        if records is None:
            entry['parents'][server]='waiting for DS'
            continue
        dns.dnssec.validate(records,sig,{keys_of_parent.name:keys_of_parent})
        assert set(records)==set(registry)
        entry['parents'][server]='validated DS matches RDAP'
        delegated.append(server)
    for server in ['dns1.registrar-servers.com','dns2.registrar-servers.com']:
        keys,sig=ask(server,name,'DNSKEY')
        trust=[k for k in keys if any(corresponds(name,k,d) for d in registry)]
        assert trust
        signing_keys=dns.rrset.from_rdata_list(name,keys.ttl,trust)
        dns.dnssec.validate(keys,sig,{name:signing_keys})
        got=[]
        for q,k in [(name,'A'),(dns.name.from_text('www.'+domain+'.'),'CNAME')]:
            data,signatures=ask(server,q,k)
            dns.dnssec.validate(data,signatures,{name:keys})
            got.append(k)
        entry['namecheap'][server]={'registryDigestMatched':True,'dnskeySignaturesValid':True,'validatedRecords':got}
    entry['authorityChainComplete']=len(delegated)==len(parents)
    return entry
def attempt(t):
    try:return validate(t)
    except Exception as e:
        print(t,type(e).__name__,file=sys.stderr)
        return {'error':type(e).__name__}
with concurrent.futures.ThreadPoolExecutor(2) as ex:
    domains=dict(zip(REG,ex.map(attempt,REG)))
report={'utc':datetime.datetime.now(datetime.timezone.utc).isoformat(),'domains':domains}
with open(sys.argv[1],'x') as f:json.dump(report,f,indent=2)
print(json.dumps(report,indent=1))
if any('error' in r for r in domains.values()): sys.exit(1)
if not all(r.get('authorityChainComplete') for r in domains.values()): sys.exit(2)
