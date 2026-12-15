"""Run with the EVM, signing process and sponsor already stopped."""
import argparse
import json
import threading
from functools import partial
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from time import perf_counter
from playwright.sync_api import sync_playwright, expect

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('site',type=Path)
parser.add_argument('data',type=Path)
parser.add_argument('shots',type=Path)
args=parser.parse_args()
controls=json.loads((args.data/'controls.json').read_text())
args.shots.mkdir(exist_ok=True)


class Server(SimpleHTTPRequestHandler):
    def log_message(self,*args):
        pass

    def end_headers(self):
        self.send_header('Cache-Control','no-store')
        self.send_header('Content-Security-Policy',"connect-src 'none'; frame-ancestors 'none'")
        super().end_headers()


def test(browser,width,origin):
    touch=width<900
    page=browser.new_page(viewport={'width':width,'height':860},has_touch=touch,is_mobile=touch,
                          reduced_motion='reduce' if width in (320,820) else 'no-preference')
    page.set_default_timeout(9000)
    errors=[]
    traffic=[]
    page.on('pageerror',lambda err:errors.append(str(err)[:100]))
    page.on('request',lambda req:traffic.append((req.method,req.url)))
    page.add_init_script("""window.walletCalls=0;
        window.ethereum={request(){window.walletCalls++; throw Error('Unexpected wallet request')}};""")
    page.goto(origin)
    el=page.locator
    def click(selector):
        item=el(selector)
        item.tap() if touch else item.click()
    def fits():
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),width
    def fill(action):
        el('#file').set_input_files(args.data/(action+'.json'))
        el('#digest').fill(controls['saved'][action])
        el('#anchor').fill(controls['anchor'])
    fits()
    if width in (320,820):
        expect(el('html')).to_have_attribute('data-veil','off')
    click('summary')
    el('[data-veil-choice=motion]').select_option('off')
    el('[data-veil-choice=type]').select_option('book')
    expect(el('html')).to_have_attribute('data-veil','off')
    fits()
    click('summary')
    times=[]
    try:
        for op in controls['saved']:
            fill(op)
            start=perf_counter()
            click('#verify')
            expect(el('#status')).to_contain_text('Verified against')
            times.append(round(1000*(perf_counter()-start)))
            expect(el('#details article')).to_have_count(2 if op in ['like','recaw','follow'] else 1)
            fits()
            if op=='publish':
                click('#details button')
                expect(el('dialog')).to_be_visible()
                expect(el('#terms')).to_contain_text(controls['outputs'][op])
                expect(el('#terms')).to_contain_text('The last lantern')
                assert page.evaluate("document.querySelector('dialog').contains(document.activeElement)")
                page.keyboard.press('Escape')
                expect(el('dialog')).to_be_hidden()
                expect(el('#details button')).to_be_focused()
                el('#anchor').fill(controls['outputs'][op])
                expect(el('#details article')).to_have_count(0)
                click('#verify')
                expect(el('#status')).to_contain_text('Unresolved')
                expect(el('#terms')).to_have_text('')
            if op=='move':
                expect(el('#details')).to_contain_text('38950')
                page.screenshot(path=args.shots/f'archive-{width}.png',full_page=True)
        # Reset during a worker read must never re-display a previous result.
        page.evaluate("""()=>{const f=document.querySelector('form'); f.requestSubmit(); f.reset();}""")
        page.wait_for_timeout(300)
        expect(el('#status')).to_contain_text('Awaiting evidence')
        expect(el('#details article')).to_have_count(0)
        el('#file').set_input_files({'name':'incomplete.json','mimeType':'application/json','buffer':b'{"schema":0}'})
        el('#digest').fill(controls['saved']['publish'])
        el('#anchor').fill(controls['anchor'])
        click('#verify')
        expect(el('#status')).to_contain_text('Unresolved')
        click('button[type=reset]')
        assert page.evaluate('window.walletCalls')==0
        assert page.evaluate("Object.keys(localStorage).every(k=>k.startsWith('caw.veil.')) && sessionStorage.length===0")
        assert all(m=='GET' and url.startswith(origin+'/') and '?' not in url for m,url in traffic)
        assert all(url.split('/')[-1] in ['','index.html','archive.css','archive.js','veil.js','veil.css',
            'mark.svg','vale.webp','proof.js','cinzel.woff2','favicon.ico'] for _,url in traffic)
        assert not errors,errors
        print('PASS_WITHIN_SCOPE',width,len(times),'receipts, no wallet or data calls, time range (ms)',min(times),max(times),flush=True)
    except Exception:
        print(width,el('#status').inner_text(),errors,flush=True)
        page.screenshot(path=args.shots/f'failed-{width}.png',full_page=True)
        raise
    finally:
        page.close()


with ThreadingHTTPServer(('127.0.0.1',0),partial(Server,directory=str(args.site))) as server:
    threading.Thread(target=server.serve_forever,daemon=True).start()
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        print('Chromium',browser.version,flush=True)
        for width in [1440,390,820,320]:
            test(browser,width,'http://127.0.0.1:'+str(server.server_port))
        browser.close()
    server.shutdown()
