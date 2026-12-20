"""Offline phrases and all user-visible language choices. No model or external service."""
from runroom import *
out=outdir(sys.argv[3]);rows=[]
def run(b,engine,base,site,w,h):
    errors=[];requests=[]
    ctx,p=fresh(b,engine,w,h,base,errors,network=requests)
    try:
        p.add_init_script("""for(const key of ['Translator','LanguageDetector']){
          Object.defineProperty(globalThis,key,{value:undefined,configurable:true});
        }""")
        p.goto(base,wait_until='domcontentloaded')
        p.wait_for_selector('#preferred')
        choices=p.locator('#preferred option').evaluate_all("xs=>xs.map(x=>x.value)")
        assert len(choices)==len(set(choices))==29
        for k in choices:
            p.select_option('#preferred',k)
            assert p.evaluate("""k=>document.documentElement.lang===k&&
              document.querySelector('#prefer-title').textContent===cawLanguage.message('r.chooseLanguage')&&
              (document.querySelector('#first-language .r-draft').hidden===(k==='en'))""",k),k
        p.click('#first-language .coin-primary')
        for k in choices:
            row=p.evaluate("""async k=>{
              const M=window.cawLanguage;M.switchTo(k,true);
              await Promise.resolve();
              const flags=[document.documentElement.lang===k,localStorage.getItem('caw.language.v1')===k,
                [...document.querySelectorAll('.letterpress [data-style]')].every(b=>b.textContent===M.message('r.paper.'+b.dataset.style)),
                M.message('r.support').length>10, M.message('r.keep').length>10, M.message('r.wallet').length>=1,
                [...document.querySelectorAll('[data-msg="r.wallet"]')].some(n=>n.textContent===M.message('r.wallet'))];
              const source=k==='en'?'ja':'en';
              // Build a local, inert display fixture and run the same renderer as a public post.
              const n=document.createElement('article');n.className='note';n.dataset.note='test';
              const para=document.createElement('p');para.className='note-copy';n.append(para);
              const inp = cawPhrases[source][0]+'! '+cawPhrases[source][15]+'?';
              para.textContent=inp;document.body.append(n);cawPublicReading.register(para,inp);await Promise.resolve();
              const read=n.querySelector('.r-output');
              flags.push(!!read,read?.lang===k,read?.textContent===cawPhrases[k][0]+'! '+cawPhrases[k][15]+'?',
                 para.textContent===inp&&para.hidden);
              n.remove();
              const custom=document.createElement('article');custom.className='note';custom.dataset.note='test2';
              const nx=document.createElement('p');nx.className='note-copy';custom.append(nx);
              const no=inp+' ## Unrecognized tail, do not substitute';nx.textContent=no;
              document.body.append(custom);cawPublicReading.register(nx,no);await Promise.resolve();
              flags.push(!custom.querySelector('.r-output')&&!nx.hidden&&nx.textContent===no);
              custom.remove();
              return [flags,document.documentElement.dir];
            }""",k)
            assert all(row[0]),(k,site,engine,row)
            rows.append(dict(browser=engine,version=b.version,site=site,language=k,direction=row[1],assertions=len(row[0])))
        assert not errors,errors
        assert not [x for x in requests if x[0]!='GET' or x[1].startswith('/api/')],requests[-2:]
        print(engine,site,len(rows),flush=True)
    finally:ctx.close();write(out,'locales',rows)
with sync_playwright() as pw:
    for site in ['tech','codes']:
        with start(sys.argv[1],sys.argv[2],site) as base:
            for engine,w,h in [('chromium',1440,900),('webkit',390,844),('firefox',820,1180)]:
                if sys.argv[4:] and engine not in sys.argv[4:]:continue
                with browser(pw,engine) as b:run(b,engine,base,site,w,h)
