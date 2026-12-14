"""Disposable Chromium integration. Supply only a local compiler artifact file."""
from contextlib import contextmanager
from pathlib import Path
import argparse
import json
import os
import re
import subprocess
from playwright.sync_api import sync_playwright, expect

HERE = Path(__file__).resolve().parent


@contextmanager
def serve(*args):
    process = subprocess.Popen(['node', *args], cwd=HERE, stdout=subprocess.PIPE, text=True)
    try:
        address = process.stdout.readline().strip()
        assert re.fullmatch(r'http://127\.0\.0\.1:\d+', address), address
        yield address
    finally:
        if process.poll() is None:
            process.terminate()
        process.wait(timeout=20)


def open_page(browser, width):
    touch = width == 390
    page = browser.new_page(viewport={'width':width,'height':844 if touch else 900},
                            is_mobile=touch,has_touch=touch,reduced_motion='reduce')
    page.set_default_timeout(15000)
    page.on('pageerror', lambda e:print('PAGE ERROR',str(e)[:180],flush=True))
    return page


def press(page, selector):
    node = page.locator('#'+selector)
    if page.viewport_size['width'] == 390:
        node.tap()
    else:
        node.click()


def fit(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')


def shot(page,label):
    fit(page)
    out = os.getenv('CAW_ADAPTER_SHOTS')
    if out:
        page.screenshot(path=Path(out)/(label+'-'+str(page.viewport_size['width'])+'.png'),full_page=True)


def rehearsal(browser, width, artifacts):
    page = open_page(browser,width)
    with serve('rehearsal-server.mjs',str(artifacts)) as origin:
        # Lose one response *after* the sponsor has accepted it. The next
        # request must be a status read, never another signature or POST.
        page.add_init_script("""{
          const original=window.fetch;
          window.submissions=0;
          window.fetch=async (...args)=>{
            const sending=String(args[0]).endsWith('/submit');
            if(sending)window.submissions++;
            const response=await original(...args);
            if(sending && window.dropOne && response.ok){
              window.dropOne=false;throw TypeError('Lost response');
            }
            return response;
          };
        }""")
        page.goto(origin)
        fixture=page.evaluate("fetch('/fixture').then(r=>r.json())")
        def connect():
            expect(page.locator('#connect')).to_have_attribute('data-ready','true')
            press(page,'connect')
            expect(page.locator('#action')).to_be_visible()
        def status(want):
            page.locator('#notice').filter(has_text=want).or_(
                page.locator('#notice[data-error=true]')).wait_for(timeout=60000)
            assert want in page.inner_text('#notice'),page.inner_text('#notice')
        def rpc(method,params):
            return page.evaluate("""async args=>(await (await fetch('/rpc',{method:'POST',
              headers:{'content-type':'application/json'},body:JSON.stringify(args)})).json()).result""",
              {'method':method,'params':params})
        def run(op,route='0',failover=False,drop=False,**fields):
            page.select_option('#op',op)
            for key,value in fields.items():
                page.fill('#'+key,str(value))
            press(page,'review')
            page.locator('#review:enabled, #reviewPanel:not([hidden])').first.wait_for(timeout=30000)
            assert page.is_visible('#reviewPanel'),page.inner_text('#notice')
            if op not in ('claim','fund'):
                page.select_option('#route',route)
                digest=page.inner_text('#digest')
                assert re.fullmatch('0x[0-9a-f]{64}',digest)
                if op=='publish':
                    assert '5000 tCAW' in page.inner_text('#summary')
                    shot(page,'review')
                press(page,'sign')
                status('Signed on this device')
                if failover:
                    page.evaluate("fetch('/stop-a',{method:'POST'}).then(r=>r.json())")
                    press(page,'submit')
                    expect(page.locator('#notice')).to_contain_text('Route unavailable')
                    assert page.inner_text('#digest')==digest
                    page.select_option('#route','1')
                    route='1'
                    assert page.is_hidden('#sign')
                if route=='self':
                    press(page,'estimate')
                    status('Confirm the network cost')
                    assert 'Sepolia ETH' in page.inner_text('#gas')
            else:
                route='self'
                assert 'Sepolia ETH' in page.inner_text('#summary')
            if drop:
                page.evaluate('window.dropOne=true')
                prior=page.evaluate('window.submissions')
            press(page,'submit')
            if drop:
                status('Response missing')
                assert page.evaluate("fetch('/restart-b',{method:'POST'}).then(r=>r.json())")=={'result':True}
                press(page,'recover')
            status('Signed transaction and receipt checked')
            if drop:
                assert page.evaluate('window.submissions')==prior+1
            tx=page.inner_text('#hash')
            rc=rpc('eth_getTransactionReceipt',[tx])
            assert rc['status']=='0x1'
            assert rc['from'].lower()==fixture[{'self':'user','0':'relayA','1':'relayB'}[route]].lower()
            if op not in ('claim','fund'):
                assert page.locator('#reports article').count()==(2 if op in ['follow','like','recaw'] else 1)
            fit(page)
            print('PASS',width,op,route,'gas',int(rc['gasUsed'],16),flush=True)
            return tx
        try:
            connect()
            run('claim')
            run('fund',amount=1200000)
            run('register',name='nightjar')
            run('deposit',amount=80000,failover=True)
            run('stake',route='self',amount=100)
            run('publish',route='1',drop=True,body='A light above the rooftops.')
            run('follow',route='1',target='evergreen')
            expect(page.locator('[data-name=evergreen] [data-field=direct]')).to_contain_text('0 → 24000')
            peer=page.evaluate("fetch('/peer-post',{method:'POST'}).then(r=>r.json())")
            assert re.fullmatch('0x[0-9a-f]{64}',peer['post'])
            run('like',route='1',target=peer['post'])
            expect(page.locator('[data-name=evergreen] [data-field=direct]')).to_contain_text('24000 → 25600')
            run('recaw',route='1',target=peer['post'])
            expect(page.locator('[data-name=evergreen] [data-field=direct]')).to_contain_text('25600 → 27600')
            run('unstake',route='1',amount=100)
            run('withdraw',route='1',amount=5000)
            tx=run('move',route='1',recipient=fixture['buyer'])
            expect(page.locator('[data-field=owner]')).to_contain_text(fixture['buyer'])
            expect(page.locator('[data-field=epoch]')).to_contain_text('1 → 2')
            expect(page.locator('[data-field=credit]')).to_contain_text('39000 → 39000')
            expect(page.locator('[data-field=rewards]')).to_contain_text('5000 → 5000')
            shot(page,'transfer')
            before=rpc('eth_getTransactionCount',[fixture['relayB'],'latest'])
            page.reload()
            connect()
            expect(page.locator('#outcome')).to_contain_text('recheck required')
            press(page,'recheck')
            status('Signed transaction and receipt checked')
            assert page.inner_text('#hash')==tx
            page.select_option('#op','withdraw')
            page.fill('#name','nightjar')
            page.fill('#amount','1')
            press(page,'review')
            status('no longer owns')
            assert page.is_hidden('#sign') and before==rpc('eth_getTransactionCount',[fixture['relayB'],'latest'])
            print('PASS',width,'failover, lost response, sponsor restart, historical proof and former owner denial',flush=True)
        except Exception:
            print('STATE',page.inner_text('#notice')[:160],page.inner_text('#outcome')[:140],flush=True)
            raise
        finally:
            page.close()


def preview(browser,width,sample):
    page=open_page(browser,width)
    block=sample['block']
    height=int(block['number'],16)
    balance=int(sample['account']['balance'],16)
    eth=str(balance//10**18)+'.'+(str(balance%10**18).zfill(18).rstrip('0') or '0')
    with serve('serve.mjs') as origin:
        page.add_init_script("""{
            const {address,block,account}="""+json.dumps(sample)+""";
            const listeners={};
            let chain='0x1';
            window.calls=[];
            window.changed=()=>listeners.accountsChanged([]);
            const wallet={
                on(key,fn){listeners[key]=fn;},
                removeListener(key){delete listeners[key];},
                async request({method,params}){
                    calls.push(method);
                    switch(method){
                        case 'eth_chainId':return chain;
                        case 'wallet_switchEthereumChain':
                            if(params[0].chainId!=='0xaa36a7')throw Error();
                            chain=params[0].chainId;
                            listeners.chainChanged(chain);
                            return null;
                        case 'eth_accounts':case 'eth_requestAccounts':return [address];
                        case 'eth_getBalance':return account.balance;
                        case 'eth_getBlockByHash':return block;
                        case 'eth_getProof':
                            if(params[0]!==address || params[2].blockHash!==block.hash ||
                                !params[2].requireCanonical)throw Error();
                            return window.altered?{...account,balance:'0x1'}:account;
                        default:throw Error('Unexpected request');
                    }
                }
            };
            // Exercise both discovery paths, with the same provider announced twice.
            window.ethereum=wallet;
            addEventListener('eip6963:requestProvider',()=>dispatchEvent(new CustomEvent(
              'eip6963:announceProvider',{detail:{provider:wallet,info:{name:'Sample wallet'}}})));
        }""")
        page.goto(origin)
        assert page.locator('#action,#sign,#submit,#recheck').count()==0
        assert page.locator('#provider option').count()==1
        assert page.evaluate('window.calls')==[]
        for path in ['/rpc','/fixture','/relays','/?rehearsal=1']:
            assert page.request.get(origin+path).status==404
        press(page,'connect')
        expect(page.locator('#accountState')).to_contain_text('select Ethereum Sepolia')
        assert page.evaluate('window.calls')==['eth_chainId']
        press(page,'switch')
        expect(page.locator('#accountState')).to_contain_text('Sepolia selected')
        press(page,'connect')
        expect(page.locator('#balance')).to_have_text(eth+' Sepolia ETH')
        page.fill('#trusted','0x'+'0'*64)
        press(page,'checkProof')
        expect(page.locator('#proof')).to_contain_text('Unverified')
        page.fill('#trusted',block['hash'])
        press(page,'checkProof')
        expect(page.locator('#proof')).to_contain_text(eth+' Sepolia ETH at block '+str(height))
        shot(page,'preview')
        page.evaluate('window.altered=true')
        press(page,'checkProof')
        expect(page.locator('#proof')).to_contain_text('Unverified')
        page.evaluate('window.changed()')
        expect(page.locator('#balance')).to_have_text('Disconnected')
        expect(page.locator('#address')).to_have_text('')
        expect(page.locator('#proof')).to_have_text('')
        expect(page.locator('#checkProof')).to_be_disabled()
        assert set(page.evaluate('window.calls'))=={'eth_chainId','wallet_switchEthereumChain',
            'eth_requestAccounts','eth_accounts','eth_getBalance','eth_getBlockByHash','eth_getProof'}
        fit(page)
        page.close()
        print('PASS',width,'injected provider, Sepolia proof',height,'wrong chain, wrong hash, altered balance, reset',flush=True)


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    mode=parser.add_mutually_exclusive_group(required=True)
    mode.add_argument('artifacts',type=Path,nargs='?')
    mode.add_argument('--observation',type=Path)
    parser.add_argument('--width',type=int,choices=[390,1440])
    args=parser.parse_args()
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        for width in ([args.width] if args.width else [1440,390]):
            if args.observation:
                preview(browser,width,json.loads(args.observation.read_text()))
            else:
                rehearsal(browser,width,args.artifacts.resolve())
        browser.close()
