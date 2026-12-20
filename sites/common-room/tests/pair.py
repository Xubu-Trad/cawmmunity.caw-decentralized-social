"""Roll forward and back with open senders in both directions.
Only loopback is allowed. A recipient is a new profile pointed at either
exact local worker. Its fragment and theme come from the earlier click.
"""
from runroom import *
out=outdir(sys.argv[3])
rows=[]
def run(b,engine,sites,journey,w,h):
    old=journey=='old';phone=w<700
    for src,dst in [('tech','codes'),('codes','tech')]:
        errors=[]
        sender=sites[journey,src]
        ctx,p=fresh(b,engine,w,h,sender,errors)
        try:
            if old:
                p.goto(sender+'?theme=king',wait_until='domcontentloaded')
                p.click('#gate .choose-language')
                p.click('#language-sheet [data-pick="ja"]')
            else:initial(p,sender,'ja','?theme=king')
            checks=[('guide.money','account-proof')] if src=='tech' else [('nav.journal','journal')]+([] if old else [('r.wallet','wallet')])
            p.evaluate("""()=>{
              window.sentLinks=[];
              window.addEventListener('click',e=>{
                const a=e.target.closest('a[data-cross]');if(!a)return;
                window.sentLinks.push(a.href);
                e.preventDefault();
              });
            }""")
            for key,route in checks:
                for arrival in ('new','old','new'):
                    # Deliberately leave this document and its listeners in place.
                    p.locator('a[data-cross][data-msg="'+key+'"]').first.evaluate("a=>a.click()")
                    url=urlsplit(p.evaluate('sentLinks.at(-1)'))
                    expected='explore' if route=='wallet' else route
                    assert url.hostname=='127.0.0.1' and url.path=='/'+dst+'.html' and url.fragment=='~ja/'+expected,(url,route)
                    assert 'theme=king' in url.query and (route=='wallet')==('practice=1' in url.query)
                    base=sites[arrival,dst]
                    dest=base+'?'+url.query+'#'+url.fragment
                    part='explore' if route=='wallet' and arrival=='old' else route
                    replica,q=fresh(b,engine,w,h,base,errors)
                    try:
                        q.goto(dest,wait_until='domcontentloaded')
                        until(q,"()=>!!window.cawLanguage&&document.documentElement.lang==='ja'")
                        until(q,"r=>location.hash==='#'+r",part)
                        q.locator({'journal':'.commons .notes','wallet':'#trial[open]'}.get(part,'#'+part)).first.wait_for(state='attached')
                        assert not q.locator('#first-language').count()
                        assert q.locator('html').get_attribute('data-theme')=='king'
                        assert not errors,errors
                        rows.append(dict(sender=src,receiver=dst,fromVersion=journey,toVersion=arrival,viewport=[w,h],
                            expected=part,fragment=url.fragment,language='ja',theme='king',browser=engine))
                        write(out,'pair',rows)
                    finally:replica.close()
        finally:ctx.close()
    print(engine,w,journey,len(rows),flush=True)
with sync_playwright() as pw,contextlib.ExitStack() as stack:
    sites={}
    for key,root in [('new',sys.argv[2]),('old',sys.argv[4])]:
        for role in ['codes','tech']:
            sites[key,role]=stack.enter_context(start(sys.argv[1],root,role))
    for engine,w,h in [('chromium',1440,900),('webkit',390,844)]:
        if sys.argv[5:] and engine not in sys.argv[5:]:continue
        with browser(pw,engine) as b:
            for version in ['new','old']:run(b,engine,sites,version,w,h)
