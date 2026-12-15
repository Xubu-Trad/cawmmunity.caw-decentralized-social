"""Require the whole matrix, including three real failures for each old pairing at each width."""
import json
from collections import Counter
from pathlib import Path
from sys import argv

def require(value, why):
    if not value:
        raise ValueError(why)

def verify(root):
    combos={'old':('-P','11','-P','14'),'first':('-A','11','-A','14'),
            'next':('-P','-A','-P','-A'),'both':('-P','-P','-P','-P')}
    result={}
    versions={}
    for mode,(a,b,c,d) in combos.items():
        routes=[('codes'+a,'tech'+b,'boards'),('codes'+a,'tech'+b,'journal'),('tech'+c,'codes'+d,'account-proof')]
        langs=['fa'] if mode=='old' else ['fa','ja','es','en']
        counts=Counter()
        for engine in ('chromium','firefox','webkit'):
            report=json.loads((root/(mode+'-'+engine+'.json')).read_bytes())
            left={(width,lang,*route) for width in (390,1440) for lang in langs for route in routes}
            for row in report['rows']:
                key=tuple(row[p] for p in ('width','choice','from','to','goal'))
                require(key in left,('unknown or duplicate',key))
                left.remove(key)
                require(row['engine']==engine and row['version']==versions.setdefault(engine,row['version']),'engine')
                require(not row.get('cause'),('incomplete navigation',mode,engine,key,row.get('cause')))
                require(row.get('servedBy')=='local captures' and row.get('additional')==[],
                        ('missing or unexpected capture',mode,engine,key))
                require(row['destinationExists'],'target absent from document')
                to='https://cawmmunity.'+row['to'][:-2]+'/'
                goal=row['goal']
                require(row['link']==to+'#'+goal,'wrong link')
                prefix='~'+row['choice']+'/' if mode=='old' else ''
                require(row['url']==to+'#'+prefix+goal,'wrong final URL')
                if mode=='old':
                    require(row['route']=='FAIL' and row['language']=='en','missing negative')
                    # On the old homepage Journal and Boards stayed hidden. In the guide
                    # the account section rendered but the fragment did not address it.
                    require(row['visible']==(goal=='account-proof'),'unexpected legacy state')
                else:
                    require(row['visible'] and row['route']=='PASS_WITHIN_SCOPE' and not row.get('languageLoss'),'route failed')
                if mode in ('next','both'):
                    require(row['language']==row['choice'],'unexpected language')
                if mode=='first':
                    require(row['legacyLink'] and row['language']=='en','legacy endpoint')
                counts[engine]+=1
            require(not left,('missing cases',left))
        result[mode]=dict(counts)
    return {'status':'PASS_WITHIN_SCOPE','source':'signed-out local captures','observed':result,
            'versions':versions,'expectedFailures':sum(result['old'].values()),
            'passed':sum(sum(result[x].values()) for x in ['first','next','both']),
            'live':'NOT_RUN','appleSafari':'NOT_RUN'}

if __name__=='__main__':
    require(len(argv)==2,'Usage: routes.py DIRECTORY')
    print(json.dumps(verify(Path(argv[1])),indent=2))
