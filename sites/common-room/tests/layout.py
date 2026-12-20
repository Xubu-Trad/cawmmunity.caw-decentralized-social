"""Full display, text scaling, account-free first visits, layout persistence."""
from runroom import *
out=outdir(sys.argv[3]);record=[];fail=[]
def run(b,engine,site,base,w,h,mobile):
    errors=[]
    ctx,p=fresh(b,engine,w,h,base,errors,locale='ja-JP',mobile=mobile)
    stamp=site+'-'+engine+'-'+str(w)
    row={'browser':engine,'version':b.version,'site':site,'initial':[w,h],'mobile':mobile,'checks':[]}
    record.append(row)
    def image(tag):
        shot(p,out,stamp+'-'+tag)
    def expect(condition,name):
        row['checks'].append([name,bool(condition)])
        if not condition:
            fail.append([stamp,name]);print('fail',stamp,name,flush=True)
    def geometry(tag,scroll=False,plain=False,seal=True):
        p.evaluate('() => document.fonts.ready')
        p.wait_for_timeout(280)
        read=p.evaluate("""()=>{const box=s=>{const e=document.querySelector(s);if(!e||!e.getClientRects().length)return null;
             const b=e.getBoundingClientRect();return [b.left,b.top,b.right,b.bottom].map(x=>Math.round(x*100)/100)};
          const root=document.documentElement, f=document.querySelector('#folio-frame'),vv=visualViewport;
          return {v:[vv.width,vv.height,vv.offsetLeft,vv.offsetTop],scroll:scrollY,
            overflow:root.scrollWidth-root.clientWidth,width:root.clientWidth,
            font:getComputedStyle(root).fontSize,frame:box('#folio-frame'),
            layers:document.querySelectorAll('#folio-frame').length,
            fixed:f.parentNode===document.body&&getComputedStyle(f).position==='fixed'&&getComputedStyle(f).pointerEvents==='none',
            art:box('#main .hero .scene,#main .mast .scene'),seal:box('#seal summary'),mode:box('#reading-mode'),
            lang:root.lang,dir:root.dir,title:document.title,shown:box('.letterpress')};}""")
        row.setdefault('geometry',{})[tag]=read
        vw,vh,ox,oy=read['v'];f=read['frame'];s=read['seal'];a=read['art']
        valid=read['overflow']<=1 and read['layers']==1 and abs(read['width']-vw)<=2
        if not scroll and tag in ['home','large']:valid=valid and abs(vw-w)<2 and abs(vh-h)<2
        if plain:valid=valid and not f and not a and bool(read['shown'])
        else:
            edges=[f[0]-ox,f[1]-oy,vw-f[2]+ox,vh-f[3]+oy] if f else []
            valid=valid and read['fixed'] and bool(edges) and all(2.9<=x<=9 for x in edges) and max(edges)-min(edges)<=1
            if seal and not scroll:
                valid=valid and a and s and s[3]-s[1]>=43 and 10<=a[2]-s[2]<=75 and 10<=a[3]-s[3]<=60
                valid=valid and a[0]>=f[0]+2 and a[2]<=f[2]-2
        if plain and s:
            area=read['shown']
            valid=valid and (s[1]>=area[3]+3 or s[3]<=area[1]-3 or s[0]>=area[2]+3 or s[2]<=area[0]-3)
        if tag=='large':
            valid=valid and read['font']=='32px' and read['mode'][0]>=-1 and read['mode'][2]<=w+1
        expect(valid,tag)
        if not valid:
            print('geometry',read,flush=True);image('fail-'+tag)
    try:
        initial(p,base,'ja')
        expect(p.locator('html').get_attribute('lang')=='ja' and p.evaluate("localStorage.getItem('caw.language.v1')")== 'ja','Language saved')
        geometry('home')
        if w in (390,820,1440):image('ja')
        p.evaluate('window.scrollTo(0,Math.floor(innerHeight*1.2))')
        geometry('below',scroll=True)
        p.evaluate('window.scrollTo(0,0)')
        if w==390:
            p.evaluate("document.documentElement.style.setProperty('font-size','32px','important')")
            geometry('large',seal=False);image('32')
            p.evaluate("document.documentElement.style.removeProperty('font-size')")
        p.click('#gate .choose-language')
        p.locator('#language-sheet [data-pick="fa"]').click()
        geometry('persian')
        expect(p.locator('html').get_attribute('dir')=='rtl','RTL')
        p.click('#gate .choose-language')
        p.locator('#language-sheet [data-pick="en"]').click()
        p.reload(wait_until='domcontentloaded')
        expect(p.locator('html').get_attribute('lang')=='en' and not p.locator('#first-language').count(),'Second visit remembers English')
        p.click('#plain-toggle')
        for i,name in enumerate(['gothic','tablet','wire','folio','mono']):
            p.click('.letterpress [data-style="'+name+'"]')
            if i:p.click('#letter-shade')
            geometry(name,plain=True,seal=False)
            if (engine=='chromium' and w==1440 and i<3 or engine=='webkit' and w==390 and i==1):image('plain-'+name)
        p.reload(wait_until='domcontentloaded')
        expect(p.locator('html').get_attribute('data-paper')=='mono' and p.locator('#letter-shade').is_visible(),'Letterpress reload')
        p.click('#plain-toggle');geometry('restore')
        if not mobile:
            p.set_viewport_size({'width':h,'height':w})
            geometry('rotation')
            p.set_viewport_size({'width':w,'height':h})
            geometry('return')
        if site=='tech':
            p.goto(base+'#boards')
            p.wait_for_selector('#board-search')
            geometry('boards',seal=False)
            cards=p.locator('.reader-chapter a[data-code]')
            expect(cards.count()==29 and len(set(cards.evaluate_all('list=>list.map(x=>x.dataset.code)')))==29,'Unique public directory')
            if w in (390,1440):image('boards')
            p.goto(base+'#journal/profile')
            p.wait_for_selector('.commons .guest')
            expect(not p.locator('.profile-editor,#ink,#pen-name,[data-act=export],[data-local-continue]').count(),'Anonymous despite stored preferences')
            geometry('profile',seal=False)
        expect(not errors,'Browser errors '+str(errors))
        print(stamp,len(row['checks']),flush=True)
    finally:ctx.close();write(out,'layout',record)
with sync_playwright() as pw:
    for site in ('tech','codes'):
        with start(sys.argv[1],sys.argv[2],site) as base:
            for engine in ('chromium','webkit','firefox'):
                if sys.argv[4:] and engine not in sys.argv[4:] and site+'-'+engine not in sys.argv[4:]:continue
                with browser(pw,engine) as b:
                    sizes=[(390,844,True),(1440,900,False),(820,1180,False)]
                    if engine=='webkit':sizes+=[(844,390,True),(810,1080,True),(1080,810,True)]
                    if engine=='chromium':sizes+=[(360,800,True),(412,915,True)]
                    if os.getenv('CAW_WIDTH'):sizes=[i for i in sizes if str(i[0])==os.getenv('CAW_WIDTH')]
                    if os.getenv('CAW_SMOKE'):sizes=sizes[:2]
                    for w,h,mobile in sizes:run(b,engine,site,base,w,h,mobile)
assert not fail,fail
