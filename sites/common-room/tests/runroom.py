"""QA support for immutable release workers. All application writes use loopback."""
import sys,os,json,subprocess,contextlib,datetime,threading
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
def outdir(folder):
    target=Path(folder)
    target.mkdir(exist_ok=True,parents=True)
    return target

@contextlib.contextmanager
def start(launcher,pair,site):
    assert site in ['tech','codes'] and Path(pair).is_dir()
    server=subprocess.Popen(['node',str(launcher),str(Path(pair).resolve()),'0',site],
        stdout=subprocess.PIPE,text=True,stdin=subprocess.DEVNULL)
    try:
        url=server.stdout.readline().strip()
        assert url.startswith('http://127.0.0.1:') and urlsplit(url).port
        yield url+'/'
    finally:
        server.terminate();server.wait(timeout=15)
@contextlib.contextmanager
def browser(pw,engine):
    b=getattr(pw,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
    try:yield b
    finally:b.close()
def fresh(b,engine,w,h,base,errors,locale='en-US',mobile=None,allow_downloads=False,auth=False,network=None):
    phone=w<1025 if mobile is None else mobile
    ctx=b.new_context(viewport={'width':w,'height':h},reduced_motion='reduce',
        has_touch=phone,is_mobile=engine!='firefox' and phone,
        service_workers='block',accept_downloads=allow_downloads,locale=locale)
    assert not ctx.cookies()
    live=base.startswith('https://')
    if live:assert base in ('https://cawmmunity.codes/','https://cawmmunity.tech/') and not auth
    else:assert base.startswith('http://127.0.0.1:')
    def route(r):
        url=r.request.url
        if url.startswith(('blob:','data:')):return r.continue_()
        path=urlsplit(url).path
        if network is not None:network.append([r.request.method,path[:65]])
        if url.startswith(base) and (auth or r.request.method=='GET') and not path.startswith('/auth'):
            return r.continue_()
        errors.append('blocked '+r.request.method+' '+path[:60]);r.abort()
    ctx.route('**/*',route)
    p=ctx.new_page();p.set_default_timeout(29000);p.set_default_navigation_timeout(40000)
    p.on('pageerror',lambda e:errors.append(e.message[:156]))
    return ctx,p
def shot(p,out,name):
    p.evaluate("() => document.fonts.ready")
    p.wait_for_timeout(150)
    p.screenshot(path=str(out/(name+'.png')),animations='disabled',timeout=30000)
def initial(p,base,lang='en',ext=''):
    p.goto(base+ext,wait_until='domcontentloaded',timeout=35000)
    p.locator('#preferred').wait_for()
    assert p.locator('#preferred option').count()==29
    p.select_option('#preferred',lang)
    p.click('#first-language .coin-primary')
    p.locator('#first-language').wait_for(state='hidden')
    assert p.locator('html').get_attribute('lang')==lang
    p.locator('#folio-frame').wait_for(state='attached')
    p.wait_for_timeout(160)
def write(out,name,data):
    (out/(name+'.json')).write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n')

def until(p,check,arg=None,timeout=25):
    """Poll the fixed test expression without enabling eval in site policy."""
    from time import monotonic
    end=monotonic()+timeout
    while monotonic()<end:
        if p.evaluate(check,arg):return
        p.wait_for_timeout(95)
    raise AssertionError('Condition not met: '+check[:100])

import struct,zlib,binascii
def png(w,h):
    def part(name,data):
        return struct.pack('>I',len(data))+name+data+struct.pack('>I',binascii.crc32(name+data))
    scan=b'\0'+b'\x15\x51\x3f'*(w//2)+b'\xc1\x86\x3b'*(w-w//2)
    return (b'\x89PNG\x0d\x0a\x1a\n'+part(b'IHDR',struct.pack('>IIBBBBB',w,h,8,2,0,0,0))+
        part(b'tEXt',b'Label\x00fixture-only-removed')+part(b'IDAT',zlib.compress(scan*h))+part(b'IEND',b''))
