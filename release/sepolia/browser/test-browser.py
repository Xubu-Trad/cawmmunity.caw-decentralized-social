"""Read-only Chromium tests against the packaged guide. --live contacts public Sepolia."""
import json, sys, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

here=Path(__file__).resolve().parent
guide=here.parents[2]/'sites/dist/cawmmunity.codes'
root='0xcb039f9f97e8da8b189d6640c936936c81e97c5d69f0adff6a3045664c646990'
class Quiet(SimpleHTTPRequestHandler):
    def log_message(self,*args): pass

def check(browser,url,width,anchor):
    page=browser.new_page(viewport={'width':width,'height':844}, reduced_motion='reduce')
    page.on('pageerror',lambda error:print(str(error)[:180]))
    page.on('requestfailed',lambda r:print(r.url.split('/')[2],r.failure))
    page.goto(url+'/#account-proof')
    status=page.locator('#proof-status')
    result=page.locator('#proof-result')
    run=page.locator('#proof-check')
    page.fill('#proof-root',anchor)
    run.click()
    expect(run).to_be_enabled(timeout=130000)
    print(width,status.inner_text(),result.inner_text(),flush=True)
    assert 'Beacon-roots storage verified' in result.inner_text()
    assert 'No CAW account checked' in result.inner_text()
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    page.locator('#account-proof summary').click()
    page.fill('#proof-name','nightjar')
    expect(result).to_be_empty()
    run.click()
    expect(status).to_contain_text('Provide both')
    page.click('#proof-reset')
    expect(result).to_be_empty()
    page.close()

if __name__=='__main__':
    if '--live' not in sys.argv: sys.exit('Use --live TRUSTED_ROOT [HTTPS_ORIGIN]')
    with ThreadingHTTPServer(('127.0.0.1',0),partial(Quiet,directory=str(guide))) as server,sync_playwright() as pw:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        url=sys.argv[3] if len(sys.argv)>3 else 'http://127.0.0.1:'+str(server.server_port)
        browser=pw.chromium.launch()
        for width in (1440,390): check(browser,url,width,sys.argv[2])
        browser.close()
        server.shutdown()
