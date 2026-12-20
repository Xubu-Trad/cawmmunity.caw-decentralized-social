"""Exercise artwork, related preferences and safe import in an empty profile."""
from runroom import *
out=outdir(sys.argv[3]);rows=[]
def run(b,engine,base,site,w,h):
    errors=[];network=[]
    row={'site':site,'engine':engine,'version':b.version,'screen':[w,h],'passed':[],'ok':False}
    rows.append(row)
    ctx,p=fresh(b,engine,w,h,base,errors,allow_downloads=True,network=network)
    modal=p.locator('dialog.theme-picker')
    def step(test,name):
        assert test,name
        row['passed'].append(name)
    def save(tag):shot(p,out,site+'-'+engine+'-'+tag)
    def open_theme():
        if not modal.is_visible():p.locator('#theme-toggle').click()
        modal.wait_for()
    def editor():
        open_theme()
        if not p.locator('details.customize[open]').count():p.locator('details.customize summary').first.click()
    def upload(name,mime,data):
        p.locator('#design-file').set_input_files({'name':name,'mimeType':mime,'buffer':data})
        until(p,"()=>document.querySelector('.customize [role=status]').dataset.msg!=='theme.wait'")
    try:
        initial(p,base,ext='#top')
        open_theme()
        presets=p.locator('.theme-picker [data-preset]').evaluate_all("all=>all.map(e=>e.dataset.preset)")
        step(len(presets)==12 and len(set(presets))==12 and presets[0]=='vale','Twelve immediately visible presets')
        step(p.locator('[data-preset=punk]').inner_text().lower().strip()=='cyberpunk','New Cyberpunk label')
        step(p.locator('#lf-color option').count()>=14,'Expanded panel selector')
        p.select_option('#lf-color','garnet')
        step(p.locator('html[data-custom-panel]').count()==1,'Palette reaches social UI')
        p.select_option('#lf-color','green')
        step(p.locator('html[data-custom-panel]').count()==0,'Restore original Lantern Green')
        font='[data-veil-choice=type]'
        for face in ['clear','serif','folio','wire','space','lora','quill','plex','crest']:
            p.select_option(font,'face-'+face)
            step(p.evaluate("""async()=>{let a=document.querySelector('#main .hero p,#main .mast p');
             const f=getComputedStyle(a).fontFamily;
             return !!(await document.fonts.load('16px '+f,'Weekly')).length}"""),'Self-hosted font '+face)
        p.select_option(font,'original')
        p.click('.r-frame summary')
        buttons=p.locator('.r-frame .borders button')
        step(buttons.count()==16,'16 frame positions including off')
        for b0 in buttons.all():
            b0.click()
            tag=b0.get_attribute('value')
            step(p.locator('html').get_attribute('data-frame')==tag and
                 p.locator('#folio-frame').is_visible()==(tag!='none'),'Selected frame '+tag)
        p.click('.r-frame [value=cypher]')
        p.keyboard.press('Escape');modal.wait_for(state='hidden')
        for name in presets:
            open_theme()
            p.locator('[data-preset="'+name+'"]').click()
            modal.wait_for(state='hidden')
            until(p,"""key=>document.documentElement.dataset.theme===key &&
            document.querySelector('[data-scene-art]').complete &&
            document.querySelector('[data-scene-art]').naturalWidth>0""",arg=name)
            dim=p.locator('[data-scene-art]').evaluate("im=>[im.naturalWidth,im.naturalHeight,im.src.split('/').at(-1)]")
            row.setdefault('paintings',{})[name]=dim
            step(p.locator('html').get_attribute('data-frame')=='cypher','One-click '+name)
            if name not in ['xubu','vale','ryoshi','cipher','shiba','punk'] and (engine=='chromium' or name in ['hunter','dream','king']):save(name)
        p.reload(wait_until='domcontentloaded')
        step(p.locator('html').get_attribute('data-frame')=='cypher' and not p.locator('#first-language').count(),'Frame and language survive reload')
        open_theme();p.click('.r-more-themes')
        step(p.locator('.r-library [data-canvas]').count()==12,'12 blank color canvases')
        p.click('[data-canvas=cobalt]')
        until(p,"document.querySelector('#design-art').value==='blank'")
        step(p.input_value('#design-paper')=='cobalt' and not p.locator('#design-preview').is_visible(),'Blank cobalt canvas')
        p.fill('#design-name','Indigo')
        p.click('#design-save');modal.wait_for(state='hidden')
        step(p.locator('html').get_attribute('data-theme')=='blank' and not p.locator('[data-scene-art]').is_visible(),'Paint without illustration')
        editor()
        p.select_option('#design-art','paper-jade')
        p.fill('#design-name','Glass')
        step(p.locator('.r-chips button').count()>=44,'Canvas, panel and title chips')
        p.locator('[data-reset=panel] + .r-chips button[value="#2263e8"]').click()
        step(p.input_value('#design-panel')=='#2263e8' and p.input_value('#design-hex').lower()=='#2263e8','Panel swatch synchronizes hex')
        pos=len(network)
        for name,mime,raw in [('text.svg','image/svg+xml',b'<svg/>'),('wrong.png','image/jpeg',png(10,6)),
            ('damaged.png','image/png',png(2,3)[:-6]),('too-wide.png','image/png',png(18000,2)),
            ('mixed.png','image/png',png(8,8)+b'word'),('extra.json','application/json',b'{"format":"caw-banner/v2","extra":true}')]:
            upload(name,mime,raw)
            state=p.locator('.customize [role=status]').get_attribute('data-msg')
            step(state in ['theme.badFile','theme.tooBig'] and not p.input_value('#design-file'),'Reject '+name)
        for k,(ww,hh) in enumerate([(1050,130),(145,1180)]):
            upload('record.png','image/png',png(ww,hh))
            p.locator('#design-preview').wait_for()
            until(p,"()=>document.querySelector('#design-preview').src.startsWith('data:image/jpeg')&&document.querySelector('#design-preview').complete")
            dim=p.locator('#design-preview').evaluate("im=>[im.naturalWidth,im.naturalHeight,getComputedStyle(im).objectFit, atob(im.src.split(',')[1]).includes('fixture-only-removed')]")
            step(dim==[ww,hh,'contain',False],'Auto-fit and clean '+str(ww)+' × '+str(hh))
            p.select_option('#design-fit','cover')
            p.evaluate("""()=>{for(let field of ['focus','vertical']){const e=document.getElementById('design-'+field);
             e.value='36';e.dispatchEvent(new Event('input',{bubbles:true}))}}""")
            step(p.locator('#design-preview').evaluate("im=>im.style.objectPosition")=='36% 36%','Two-axis focus')
            if not k:p.click('#design-center')
        with p.expect_download() as d:p.click('#design-export')
        payload=d.value.path().read_bytes();d.value.delete();record=json.loads(payload)
        step(record['format']=='caw-banner/v2' and record['vertical']==36,'Export v2 with positioning')
        upload('banner.json','application/json',payload)
        step(p.input_value('#design-fit')=='cover','Import v2')
        for key in ('fit','vertical'):del record[key]
        record['format']='caw-banner/v1'
        upload('legacy.json','application/json',json.dumps(record).encode())
        step(p.input_value('#design-fit')=='contain','Older banner still opens without distortion')
        p.fill('#design-name','Quiet steps')
        p.click('#design-save');modal.wait_for(state='hidden')
        p.reload(wait_until='domcontentloaded')
        p.locator('[data-scene-art][data-personal]').wait_for()
        im=p.locator('[data-scene-art]').evaluate("el=>[el.naturalWidth,el.naturalHeight,getComputedStyle(el).objectFit,el.src.slice(0,15)]")
        step(im[2:] == ['contain','data:image/jpeg'],'Reload local JPEG with full-image fit')
        step(not [path for method,path in network[pos:] if method!='GET' or path.startswith('/api/')],'No upload from custom studio')
        step(not errors,'No browser errors')
        row['ok']=True
    except Exception:
        print(site,engine,row['passed'][-3:],errors,flush=True)
        try:save('failure')
        except Exception:pass
        raise
    finally:
        print(site,engine,len(row['passed']),row['ok'],flush=True);ctx.close();write(out,'studio',rows)
with sync_playwright() as pw:
    for site in ['tech','codes']:
        with start(sys.argv[1],sys.argv[2],site) as base:
            for engine,w,h in [('chromium',1440,900),('webkit',390,844),('firefox',820,1180)]:
                if sys.argv[4:] and engine not in sys.argv[4:] and site+'-'+engine not in sys.argv[4:]:continue
                with browser(pw,engine) as b:run(b,engine,base,site,w,h)
