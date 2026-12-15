"""Browser tests. No personal wallet required. No external connections."""
from prepare import BROWSER, HERE, build, edit
from playwright.sync_api import sync_playwright, expect
from contextlib import contextmanager
from tempfile import TemporaryDirectory
from pathlib import Path
import gzip
import hashlib
import argparse
import os
import json
import re
import subprocess

G = '0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9'


@contextmanager
def server(target,*parts):
    p=subprocess.Popen(['node',*parts],cwd=target,stdout=subprocess.PIPE,text=True)
    try:
        url=p.stdout.readline().strip()
        assert re.fullmatch(r'http://127\.0\.0\.1:\d+',url),url
        yield url
    finally:
        if p.poll() is None:
            p.terminate()
        p.wait(timeout=30)


def launch(browser,width):
    mobile=width<=390
    touch=mobile and browser.browser_type.name!='firefox'
    page=browser.new_page(viewport={'width':width,'height':844 if mobile else 956},
        is_mobile=touch,has_touch=touch,reduced_motion='reduce')
    page.set_default_timeout(30000)
    page.on('pageerror',lambda err:print('PAGE ERROR',str(err)[:200],flush=True))
    page.on('console',lambda msg: print('CONSOLE',msg.text[:150],flush=True) if msg.type=='error' else None)
    return page


def fit(page):
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    assert page.evaluate("""Array.from(document.querySelectorAll('button,summary,select'))
        .filter(n=>n.getBoundingClientRect().height)
        .every(n=>n.getBoundingClientRect().height>=40 && n.getBoundingClientRect().right<=innerWidth+1)""")


def snap(page,path,tag):
    fit(page)
    if path and page.context.browser.browser_type.name!='webkit':
        page.screenshot(path=path/(tag+'-'+str(page.viewport_size['width'])+'.jpg'),quality=87)


def press(page,id):
    node=page.locator('#'+id)
    if page.evaluate('navigator.maxTouchPoints>0'):
        node.tap()
    else:
        node.click()


def lang(p,key):
    press(p,'language-'+key)
    expect(p.locator('html')).to_have_attribute('lang',key)
    fit(p)


def trial(browser,width,target,artifacts,shots):
    page=launch(browser,width)
    with server(target,'rehearsal-server.mjs',str(artifacts)) as origin:
        # Wait for the server to accept the operation before dropping its reply.
        # The site does not contain this test harness or a seed.
        sends=[]
        page.on('request',lambda req:sends.append(1) if req.url.endswith('/submit') else None)
        page.add_init_script("""{
          const raw=fetch;
          window.fetch=async (...args)=>{
            const method=args[0]==='/rpc' && JSON.parse(args[1].body).method;
            if(method==='eth_sendTransaction')window.sent=(window.sent||0)+1;
            if(method==='eth_gasPrice' && window.shift)
              return new Response(JSON.stringify({result:'0x12345678'}));
            const response=await raw(...args);
            if(window.drop && response.ok && (args[0].endsWith('/submit') ||
                (args[0]==='/rpc' && JSON.parse(args[1].body).method==='eth_sendTransaction'))){
              window.drop=false;throw TypeError('Simulated interruption after submission');
            }
            return response;
          }
        }""")
        page.goto(origin)
        fixture=page.evaluate("fetch('/fixture').then(r=>r.json())")
        def connect(p):
            expect(p.locator('#connect')).to_have_attribute('data-ready','true')
            press(p,'connect')
            expect(p.locator('#action')).to_be_visible(timeout=25000)
            expect(p.locator('#readStatus')).to_have_attribute('data-msg','balance.verified')
            fit(p)
        def wait():
            expect(page.locator('#readName')).to_be_enabled(timeout=60000)
        def get(id):
            return page.locator('#'+id).text_content()
        def run(op,route='1',drop=False,**values):
            page.select_option('#op',op)
            for name,value in values.items():
                page.fill('#'+name,str(value))
            press(page,'review')
            wait()
            assert page.is_visible('#reviewPanel'),get('notice')
            text=get('summary')
            digest=get('digest')
            def identity():
                return page.evaluate('window.recordHash()')
            ref=identity()
            lang(page,'ja')
            assert get('digest')==digest and identity()==ref
            assert get('rawReview')==text or get('rawReview').split('\n')[0] in text
            lang(page,'en')
            assert get('summary')==text and identity()==ref
            if op=='move':
                assert fixture['buyer'] in text and 'Staked · 50 tCAW' in text
            signed=op not in ('claim','fund')
            if signed:
                page.select_option('#route',route)
                press(page,'sign')
                wait()
                assert 'Signed on this device' in get('notice'),get('notice')
                if route=='self':
                    press(page,'estimate')
                    wait()
                    assert 'wei' in get('quoteInfo')
            else:
                assert 'wei' in get('quoteInfo')
            ready=identity()
            lang(page,'ja')
            assert get('digest')==digest and identity()==ready
            if op=='publish':
                page.locator('#reviewPanel').scroll_into_view_if_needed()
                snap(page,shots,'payment')
            prior=len(sends)
            if drop:
                page.evaluate('window.drop=true')
            press(page,'submit')
            wait()
            lang(page,'en')
            if drop:
                assert page.is_disabled('#review') and page.is_hidden('#submit')
                key=get('lastId')
                assert re.fullmatch('0x[0-9a-f]{64}',key)
                if signed:
                    assert key==digest and len(sends)==prior+1
                    assert page.evaluate("fetch('/stop-a',{method:'POST'}).then(r=>r.json())")=={'result':True}
                saved=page.evaluate("Object.entries(localStorage).filter(([k])=>k.startsWith('caw.flights.'))")
                assert len(saved)==1
                assert sorted(json.loads(saved[0][1]))==['digest','kind','state']
                assert page.evaluate('sessionStorage.length')==0
                # Original sponsor is now gone, including its status endpoint.
                page.reload()
                connect(page)
                assert page.is_disabled('#review')
                assert page.input_value('#reference')==key
                page.fill('#reference','0x'+'f'*64)
                press(page,'find')
                wait()
                assert page.is_disabled('#review')
                page.fill('#reference',key)
                press(page,'find')
                wait()
                assert page.is_enabled('#review'),get('searchState')
                assert len(sends)==prior+(1 if signed else 0)
                assert 'checked locally' in get('lastState')
                if signed:
                    assert get('entry-name')=='@nightjar'
                    assert page.locator('#reports article').count()==1
                    # A new browser profile can rediscover a receipt without the site DB.
                    other=launch(browser,width)
                    other.goto(origin)
                    connect(other)
                    assert other.evaluate('localStorage.length')==0
                    other.locator('#rescue summary').click()
                    assert other.input_value('#reference')==''
                    other.fill('#selectedName','unrelated')
                    press(other,'discover')
                    expect(other.locator('#searchState')).to_have_attribute('data-msg','balance.missing',timeout=60000)
                    assert other.input_value('#reference')==''
                    other.fill('#selectedName','nightjar')
                    press(other,'discover')
                    expect(other.locator('#searchState')).to_have_attribute('data-msg','balance.included',timeout=60000)
                    assert other.input_value('#reference')==key
                    assert other.inner_text('#hash')==get('hash')
                    assert other.locator('#entry-available').text_content()==get('entry-available')
                    assert other.evaluate('localStorage.length')==0
                    other.close()
            else:
                assert 'Signed transaction and receipt checked' in get('notice'),get('notice')
            assert re.fullmatch('0x[0-9a-f]{64}',get('hash'))
            assert 'checked locally' in get('lastState')
            assert 'ETH' in get('entry-eth')
            print('PASS',width,op,'loss+reload' if drop else route if signed else 'wallet',flush=True)
            fit(page)

        try:
            connect(page)
            assert get('entry-personal')=='0 tCAW'
            page.select_option('#op','claim')
            press(page,'review')
            wait()
            page.evaluate('window.shift=true')
            press(page,'submit')
            wait()
            assert page.get_attribute('#notice','data-msg')=='balance.again',get('notice')
            assert not get('lastId') and not page.evaluate('window.sent')
            page.evaluate('window.shift=false')
            print('PASS',width,'price changed before submission, no pending attempt',flush=True)
            run('claim',drop=True)
            assert get('entry-personal')=='2,000,000,000,000 tCAW'
            run('fund',amount=1200000)
            assert get('entry-personal')=='1,999,998,800,000 tCAW' and get('entry-custody')=='1,200,000 tCAW'
            run('register',name='nightjar')
            assert get('entry-custody')=='200,000 tCAW'
            run('deposit',amount=80000)
            run('stake',route='self',amount=100)
            assert get('entry-available')=='79,900 tCAW' and get('entry-stake')=='100 tCAW'
            run('publish',route='0',drop=True,body='月の光 • Original post')
            assert get('entry-available')=='74,900 tCAW',get('entry-available')
            run('follow',name='nightjar',target='evergreen')
            peer=page.evaluate("fetch('/peer-post',{method:'POST'}).then(r=>r.json())")
            run('like',target=peer['post'])
            run('recaw',target=peer['post'])
            assert page.locator('#reports article').count()==2
            run('unstake',amount=50)
            run('withdraw',amount=5000)
            assert get('entry-available')=='38,950 tCAW'
            assert get('entry-custody')=='125,000 tCAW' and get('entry-pool')=='5,000 tCAW'
            assert get('entry-epoch')=='1'
            page.locator('#record summary').click()
            page.locator('#ledger').evaluate("e=>e.scrollIntoView()")
            snap(page,shots,'held')
            run('move',recipient=fixture['buyer'])
            assert get('entry-epoch')=='2' and get('entry-owner')==fixture['buyer']
            assert get('entry-available')=='38,950 tCAW' and get('entry-stake')=='50 tCAW'
            assert get('entry-pool')=='5,000 tCAW' and get('entry-direct')=='0 tCAW'
            assert get('entry-custody')=='125,000 tCAW'
            assert 'different address' in get('readStatus')
            returned=launch(browser,width)
            returned.goto(origin)
            connect(returned)
            assert returned.evaluate('localStorage.length')==0
            returned.locator('#rescue summary').click()
            returned.fill('#selectedName','nightjar')
            press(returned,'discover')
            expect(returned.locator('#searchState')).to_have_attribute('data-msg','balance.included',timeout=60000)
            for field in ('hash','entry-epoch','entry-owner','entry-stake','entry-available','entry-pool'):
                assert returned.locator('#'+field).text_content()==get(field),field
            assert 'different address' in returned.inner_text('#readStatus')
            assert returned.evaluate('localStorage.length')==0
            returned.close()
            print('PASS',width,'transfer recovered by name on fresh profile',flush=True)
            page.select_option('#op','withdraw')
            page.fill('#amount','1')
            press(page,'review')
            wait()
            assert page.is_hidden('#sign') and page.is_hidden('#submit')
            page.fill('#selectedName','evergreen')
            press(page,'readName')
            wait()
            assert get('entry-direct')=='27,600 tCAW'
            page.fill('#selectedName','missinguser')
            press(page,'readName')
            wait()
            assert get('entry-personal')=='Unavailable'
            assert len(sends)==9,len(sends)
            print('PASS_WITHIN_SCOPE',width,'former owner denied, independent read, payer, recipient, two dropped responses, replacement, recovery from name without saved reference, no rebroadcast',flush=True)
        except Exception:
            print('STATE', {key:get(key)[:120] for key in ['notice','readStatus','searchState','lastState','outcome','entry-available','entry-pool'] if page.locator('#'+key).count()},flush=True)
            raise
        finally:
            page.close()


def historical():
    payload=(BROWSER.parent/'pilot/snapshots/second.gz').read_bytes()
    assert hashlib.sha256(payload).hexdigest()=='d21e744f721cb01539529b9c06062a207ea03775b4e2eb72c4c5fe2164fab8ca'
    files=json.loads(gzip.decompress(payload))
    account=json.loads(files['proof/proof.json'])['final']
    finality=json.loads(files['record/sources/head/bridge/finality.json'])
    return dict(address=account['address'].lower(),account=account,block=finality['execution'],at=finality['at'],
                witness=dict(bootstrap=json.loads(files['record/sources/head/link.json'])['bootstrap'],
                             update=finality['update'],execution=finality['execution']),
                root='0xb09cd9a0625e4708197d0c1ee0e0c8a6166e2d6de9cc556b606c920094789a5a')


def preview(browser,width,target,path,shots):
    with server(target,'serve.mjs') as origin:
        page=launch(browser,width)
        sample=json.loads(path.read_text()) if path else historical()
        if not path:
            # Historical evidence only. No clock control in the distributed entry.
            page.add_init_script("window.refTime="+str(sample['at']*1000)+";Date.now=()=>window.refTime;")
            print('HISTORICAL',sample['at'],flush=True)
        block=sample['block']
        # No wallet extension and no personal data. Only the public proof fixture.
        page.add_init_script("""{
          const {block,address,account}="""+json.dumps(sample)+""";
          const fns={};
          let network='0x1';
          window.calls=[];
          window.changed=()=>fns.accountsChanged([]);
          window.ethereum={on(k,f){fns[k]=f},removeListener(k){delete fns[k]},
          async request({method,params}){
            calls.push(method);
            switch(method){
              case 'eth_chainId':return network;
              case 'wallet_switchEthereumChain':
                network=params[0].chainId;
                fns.chainChanged(network);
                return null;
              case 'eth_getBlockByNumber':return params[0]==='0x0'?{hash:window.wrong?block.hash:'"""+G+"""'}:block;
              case 'eth_requestAccounts':case 'eth_accounts': return [address];
              case 'eth_getBalance':return account.balance;
              case 'eth_getBlockByHash':return block;
              case 'eth_getProof':return window.bad?{...account,balance:'0x1'}:account;
              default:throw Error('Unapproved method');
            }
          }};
        }""")
        page.goto(origin)
        expect(page.locator('#ledger')).to_be_visible()
        assert page.evaluate('calls')==[]
        assert not page.locator('#action,#sign,#submit,#recheck').count()
        js=page.request.get(origin+'/entry.js').body()
        for token in [b'eth_sendTransaction',b'eth_sign',b'personal_sign',b'/fixture',b'/submit',b'/rpc',b'/relays',b'caw.flights.']:
            assert token not in js,token
        for url in ['/rpc','/fixture','/relays','/?rehearsal=1']:
            assert page.request.get(origin+url).status==404
        fit(page)
        press(page,'connect')
        expect(page.locator('#accountState')).to_contain_text('select Ethereum Sepolia')
        assert 'eth_requestAccounts' not in page.evaluate('calls')
        press(page,'switch')
        page.evaluate('window.wrong=true')
        press(page,'connect')
        assert 'eth_requestAccounts' not in page.evaluate('calls')
        page.evaluate('window.wrong=false')
        press(page,'connect')
        expect(page.locator('#address')).to_contain_text(sample['address'],ignore_case=True)
        page.fill('#trusted',block['hash'])
        press(page,'checkProof')
        expect(page.locator('#entry-eth')).to_have_text('2.5 ETH')
        assert page.inner_text('#entry-personal')=='Unavailable'
        lang(page,'ja')
        assert page.inner_text('#entry-eth')=='2.5 ETH'
        assert page.locator('#entry-height').text_content()==str(int(block['number'],16))
        page.evaluate('window.scrollTo(0,0)')
        snap(page,shots,'preview')
        if not path:
            page.locator('#seal summary').click()
            page.check('#signedHead')
            assert page.is_disabled('#trusted')
            page.fill('#beacon','0x'+'f'*64)
            page.set_input_files('#witness',dict(name='record.json',mimeType='application/json',
                buffer=json.dumps(sample['witness']).encode('utf-8')))
            requests=page.evaluate("calls.filter(s=>s==='eth_getProof').length")
            press(page,'checkProof')
            expect(page.locator('#proof')).to_have_attribute('data-msg','balance.rejected')
            assert page.evaluate("calls.filter(s=>s==='eth_getProof').length")==requests
            page.fill('#beacon',sample['root'])
            press(page,'checkProof')
            expect(page.locator('#proof')).to_have_attribute('data-msg','balance.sealed',timeout=45000)
            assert page.inner_text('#entry-eth')=='2.5 ETH'
            assert page.inner_text('#proof').find('11796832')!=-1
            lang(page,'en')
            assert 'committee' in page.inner_text('#proof')
            page.locator('#proof').evaluate("node=>node.scrollIntoView({block:'center',behavior:'instant'})")
            fit(page)
            snap(page,shots,'finality')
            page.locator('#ledger').evaluate("node=>node.scrollIntoView({block:'start',behavior:'instant'})")
            snap(page,shots,'balance')
            page.evaluate('window.refTime+=7201000')
            press(page,'checkProof')
            expect(page.locator('#proof')).to_have_attribute('data-msg','balance.rejected',timeout=45000)
            assert '2.5' not in page.inner_text('#ledger')
            page.evaluate('window.refTime-=7201000')
        page.evaluate('window.bad=true')
        press(page,'checkProof')
        expect(page.locator('#readStatus')).to_have_attribute('data-msg','balance.unverified',timeout=45000)
        page.evaluate('window.changed()')
        assert not page.inner_text('#address')
        assert '2.5' not in page.inner_text('#ledger')
        assert not any('send' in method or 'sign' in method for method in page.evaluate('calls'))
        print('PASS_WITHIN_SCOPE',width,'public proof',int(block['number'],16),'no activation or writes',flush=True)
        page.close()


if __name__=='__main__':
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('engine',choices=['chromium','webkit','firefox'])
    cli.add_argument('--widths',type=int,nargs='+',default=[390,1440])
    cli.add_argument('--artifacts',type=Path)
    source=cli.add_mutually_exclusive_group()
    source.add_argument('--observation',type=Path)
    source.add_argument('--historical',action='store_true')
    cli.add_argument('--shots',type=Path)
    args=cli.parse_args()
    if not args.artifacts and not args.observation and not args.historical:
        cli.error('Supply --artifacts, --observation or --historical')
    if args.shots:
        args.shots.mkdir(exist_ok=False,parents=True)
    with TemporaryDirectory(prefix='ledger-',dir=BROWSER) as folder,sync_playwright() as pw:
        target=Path(folder)
        build(target)
        # Test instrument only. Records no packet, body, key, signature or digest.
        edit(target,'dispatch.mjs',[("const clear=()=>", """window.recordHash=()=>keccak256(new TextEncoder().encode(
          JSON.stringify(pending,(_,x)=>typeof x==='bigint'?String(x):x)));
        const clear=()=>""")])
        engine=getattr(pw,args.engine)
        browser=engine.launch(executable_path=os.getenv('CAW_'+args.engine.upper()+'_BIN'))
        print(args.engine,browser.version,flush=True)
        for width in args.widths:
            if args.observation or args.historical:
                preview(browser,width,target,args.observation.resolve() if args.observation else None,args.shots)
            if args.artifacts:
                trial(browser,width,target,args.artifacts.resolve(),args.shots)
        browser.close()
