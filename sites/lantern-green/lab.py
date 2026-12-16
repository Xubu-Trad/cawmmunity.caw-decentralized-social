"""Offline keyboard, touch and layout checks using the actual packaged worker."""
from pathlib import Path
from urllib.parse import urlsplit
import argparse, contextlib, base64, hashlib, json, os, sys, subprocess, traceback
from playwright.sync_api import sync_playwright, expect

HERE = Path(__file__).resolve().parent
def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()

class Lab:
    def __init__(self, folder):
        self.folder = Path(folder)
        self.proc = subprocess.Popen(['node',str(HERE/'fixture.mjs'),str(folder)],
            stdin=subprocess.PIPE,stdout=subprocess.PIPE,text=True,encoding='utf8')
        self.ready = json.loads(self.proc.stdout.readline())
        assert self.ready['ready']
        self.person = 0
        self.writes, self.denied = [], []
        self.cache = {}
        self.fail_next = False
    def read(self,**args):
        self.proc.stdin.write(json.dumps(args)+'\n')
        self.proc.stdin.flush()
        return json.loads(self.proc.stdout.readline())
    def close(self):
        self.proc.stdin.close()
        assert self.proc.wait(timeout=12)==0
    def intercept(self,route):
        req = route.request
        u=urlsplit(req.url)
        if u.netloc not in ['tech.test','codes.test'] or req.method not in ('GET','POST') or u.scheme!='https':
            self.denied.append([u.netloc,req.method])
            route.abort()
            return
        site='cawmmunity.'+u.netloc.split('.')[0]
        path=u.path + ('?'+u.query if u.query else '')
        if req.method=='POST':
            assert u.path=='/api/flock' and u.netloc=='tech.test'
            self.writes.append(req.post_data_json.get('action','unknown'))
            if self.fail_next:
                self.fail_next = False
                route.fulfill(status=503,content_type='application/json',body='{"error":"Offline fixture"}')
                return
        key=(site,path)
        if key not in self.cache:
            call=self.read(site=site,path=path,body=req.post_data,user=self.person)
            data=dict(status=call['status'],headers=call['headers'],body=base64.b64decode(call['bytes']))
            if not path.startswith('/api/'): self.cache[key]=data
        else: data=self.cache[key]
        route.fulfill(**data)

def browser_page(browser,engine,lab,w,h,errors,reduce=True):
    ctx=browser.new_context(viewport={'width':w,'height':h},locale='en-US',has_touch=w<700,
        is_mobile=w<700 and engine!='firefox',service_workers='block',reduced_motion='reduce' if reduce else 'no-preference')
    ctx.route('**/*',lab.intercept)
    page=ctx.new_page()
    page.set_default_timeout(8500)
    page.on('pageerror',lambda e:errors.append(str(e).splitlines()[0][:175]))
    return ctx,page

def go(page,path='journal',site='tech',query=''):
    page.goto('https://'+site+'.test/'+query+'#'+path,wait_until='domcontentloaded')
    expect(page.locator('#gate[data-ready=true]')).to_be_visible()
    expect(page.locator('#caw-intro')).to_be_hidden()
    if path.startswith(('journal','boards/')):
        expect(page.locator('.reader:not([hidden]) :is(.live-grid,.reader-entry,.profile-editor)').first).to_be_visible()
        page.locator('.reader:not([hidden]) .reader-banner img').first.evaluate('(img)=>img.decode()')
    page.evaluate('document.fonts.ready')

def center(locator,offset=0):
    locator.evaluate('(el,off)=>{el.scrollIntoView({block:"center",behavior:"instant"});if(off) window.scrollBy(0,off)}',offset)

def inspect(page):
    return page.evaluate("""() => {
      const dialog=document.querySelector('dialog.lf-surface[open]');
      const card=(dialog||document).querySelector('article.note,article.reader-entry,.lf-card,.writing-desk,.guide-sheet[open]');
      const read=el=>{
        if (!el) return null;
        const r=el.getBoundingClientRect(),s=getComputedStyle(el);
        return {x:r.x, y:r.y, w:r.width,h:r.height,border:s.borderTopColor,radius:s.borderTopLeftRadius,
          glow:s.boxShadow!=='none',color:s.color,overflow:el.scrollWidth-el.clientWidth,
          opacity:s.opacity,animation:s.animationName};
      };
      return {viewport:innerWidth,width:document.documentElement.scrollWidth,scrollY,dir:document.documentElement.dir,
        lang:document.documentElement.lang,theme:document.documentElement.dataset.theme,
        dialog:read(dialog),pane:read(dialog?.querySelector('.lf-viewport')),card:read(card),
        close:read(dialog?.querySelector('.lf-close')),locked:getComputedStyle(document.documentElement).overflow,
        blur:dialog?getComputedStyle(dialog,'::backdrop').backdropFilter:null};
    }""")

def capture(page,out,name,row,strict=True):
    page.wait_for_timeout(140)
    metrics=inspect(page)
    if out:
        file=Path(out)/(name+'.png')
        page.screenshot(path=file,animations='disabled')
        metrics['file']=file.name
        metrics['sha256']=sha(file)
    row.setdefault('checks',{})[name]=metrics
    if not strict: return
    assert metrics['width']<=metrics['viewport']+1, (name,metrics)
    if metrics['dialog']:
        assert metrics['locked']=='hidden'
        assert metrics['dialog']['overflow']<=1 and metrics['pane']['overflow']<=1,(name,metrics)
        assert metrics['close']['w']>=43.9 and metrics['close']['h']>=43.9,(name,metrics)
        assert metrics['dialog']['x']>=6 and metrics['dialog']['y']>=5,(name,metrics)
        assert metrics['dialog']['radius']=='12px' and metrics['dialog']['glow'],(name,metrics)

def small_run(page,out,row,lab):
    go(page)
    trigger=page.locator('.note .lf-open').first
    expect(trigger).to_be_visible()
    center(trigger,45)
    capture(page,out,'guest',row,False)
    trigger.click()
    capture(page,out,'post',row,False)
    page.keyboard.press('Escape')
    page.locator('.guest .lf-pen').click()
    page.locator('#lf-draft').fill('A field note from the workshop. Who else is here?')
    capture(page,out,'compose',row,False)
    page.locator('.lf-close').click()
    page.locator('.guest .lf-message').click()
    page.locator('#lf-draft').fill('I’ll follow the lanterns.')
    capture(page,out,'dm',row,False)
    page.keyboard.press('Escape')
    go(page,'journal/thread')
    page.locator('.lf-thread').click()
    page.locator('.lf-next').click()
    capture(page,out,'thread',row,False)
    page.keyboard.press('Escape')
    lab.person=4
    page.goto('https://tech.test/#boards/workshop')
    page.reload()
    expect(page.locator('.lf-expand-desk')).to_be_visible()
    page.locator('.lf-expand-desk').click()
    page.locator('#ink').fill('Who kept a copy of the last archive?')
    capture(page,out,'desk',row,False)
    page.keyboard.press('Escape')
    assert not lab.writes and not lab.denied

def main(run=small_run):
    opt=argparse.ArgumentParser()
    opt.add_argument('release',type=Path)
    opt.add_argument('output',type=Path)
    opt.add_argument('--widths',default='390,1440')
    opt.add_argument('--browsers',default='chromium')
    opt.add_argument('--capture',action='store_true')
    args=opt.parse_args()
    args.output.mkdir(exist_ok=False)
    report=dict(live=False,AppleSafari='NOT_RUN',fixture='in-memory SQLite',rows=[])
    with sync_playwright() as pw:
        for engine in args.browsers.split(','):
            browser=getattr(pw,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
            for w in map(int,args.widths.split(',')):
                row=dict(width=w,engine=engine,browser=browser.version,errors=[])
                report['rows'].append(row)
                folder=args.output/(engine+'-'+str(w))
                folder.mkdir()
                lab=Lab(args.release)
                ctx,page=browser_page(browser,engine,lab,w,844 if w<700 else 900,row['errors'])
                try:
                    row.update(lab.ready)
                    run(page,folder if args.capture else None,row,lab)
                    row['end']=lab.read(summary=True)
                    assert not lab.denied and not row['errors'],(lab.denied,row['errors'])
                    row['result']='PASS'
                except Exception as e:
                    row['result']='FAIL'
                    row['error']=str(e)[:590]
                    row['line']=[f.lineno for f in traceback.extract_tb(e.__traceback__) if '/playwright/' not in f.filename]
                    print(row['line'],row['errors'],row['error'][:255],flush=True)
                    with contextlib.suppress(Exception):page.screenshot(path=folder/'issue.png',timeout=2000)
                finally:
                    ctx.close()
                    lab.close()
                    row.update(writes=lab.writes,denied=lab.denied)
                    print(engine,w,row['result'],list(row.get('checks',{}).keys())[-1:],flush=True)
                    (args.output/'result.json').write_text(json.dumps(report,indent=2,ensure_ascii=False)+'\n')
            browser.close()
    assert all(r['result']=='PASS' for r in report['rows'])
if __name__=='__main__':main()
