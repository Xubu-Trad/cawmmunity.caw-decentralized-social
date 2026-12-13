"""Exercise packaged UI and worker with recorded Sepolia responses and accelerated waits."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
here=Path(__file__).resolve().parent
guide=here.parents[2]/'sites/dist/cawmmunity.codes'
def load(name):
    return json.loads((here.parent/'observer'/(name+'.json')).read_text())
prior,rotation,tip,proof=map(load,['previous-period','rotation','advanced-tip','beacon-state'])
origin='https://localhost/'
headers={'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'content-type','Access-Control-Allow-Methods':'GET, POST, OPTIONS'}
calls=[]
def intercept(route):
    request=route.request
    url=request.url
    if url.startswith(origin):
        filename=url[len(origin):].split('?')[0] or 'index.html'
        assert '/' not in filename
        if filename=='proof-reader.js':
            prefix=f'Date.now=()=>{tip["at"]*1000};const wait=self.setTimeout;self.setTimeout=(fn,n)=>wait(fn,10);'
            return route.fulfill(body=prefix+(guide/filename).read_text(),content_type='text/javascript')
        return route.fulfill(path=guide/filename)
    if request.method=='OPTIONS':
        return route.fulfill(status=204,headers=headers)
    if '/bootstrap/' in url: data=prior['bootstrap']
    elif '/updates?' in url: data=[prior['transition'],*rotation['transitions']]
    elif url.endswith('/finality_update'): data=tip['update']
    else:
        body=request.post_data_json
        calls.append(body)
        if failure or len(calls)==1: return route.fulfill(status=429,headers=headers,body='busy')
        value={'eth_getBlockByHash':tip['execution'],'eth_getProof':proof}[body['method']]
        data=dict(id=1,jsonrpc='2.0',result=value)
    route.fulfill(json=data,headers=headers)

with sync_playwright() as pw:
    browser=pw.chromium.launch()
    page=browser.new_page(reduced_motion='reduce')
    page.route('**/*',intercept)
    page.add_init_script(f'Date.now=()=>{tip["at"]*1000}')
    page.goto(origin+'#account-proof')
    page.fill('#proof-root','0xcb039f9f97e8da8b189d6640c936936c81e97c5d69f0adff6a3045664c646990')
    for failure in [False,True]:
        calls.clear()
        page.click('#proof-check')
        expect(page.locator('#proof-check')).to_be_enabled(timeout=20000)
        print(page.inner_text('#proof-status'))
        assert len(calls)==3 and calls[0]==calls[1]
        if failure:
            assert calls[1]==calls[2]
            expect(page.locator('#proof-result')).to_be_empty()
            expect(page.locator('#proof-status')).to_contain_text('429')
        else:
            expect(page.locator('#proof-result')).to_contain_text('12331761')
    browser.close()
