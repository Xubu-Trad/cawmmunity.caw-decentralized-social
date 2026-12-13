"""Supply the JSON output from CAW_BROWSER_FIXTURE=1 deployment-local.mjs."""
from pathlib import Path
import json, subprocess, sys
from playwright.sync_api import sync_playwright, expect

here=Path(__file__).resolve().parent
guide=here.parents[2]/'sites/dist/cawmmunity.codes'
worker=subprocess.check_output(['node','--input-type=module','-e',
    'import {bundle} from "./build.mjs";process.stdout.write(await bundle("local-test.mjs"))'],cwd=here)
report=json.loads(Path(sys.argv[1]).read_text())
samples=report['state']['browser']
assert len(samples)==10 and b'Local rejection' not in (guide/'proof-reader.js').read_bytes()
def intercept(route):
    url=route.request.url
    assert url.startswith("https://localhost/")
    path=url.split('/',3)[-1].split('?')[0] or 'index.html'
    if path=='proof-reader.js':
        return route.fulfill(body=worker,content_type="text/javascript")
    assert '/' not in path
    route.fulfill(path=guide/path)
def exercise(browser,width):
    page=browser.new_page(viewport={'width':width,'height':860},reduced_motion='reduce')
    page.route("**/*",intercept)
    page.goto('https://localhost/#account-proof')
    page.locator('#account-proof summary').click()
    page.fill('#proof-root','0x'+'ab'*32)
    page.fill('#proof-name','nightjar')
    status=page.locator('#proof-status')
    result=page.locator('#proof-result')
    def verify(sample):
        page.set_input_files('#proof-record',{'name':'local.json','mimeType':'application/json',
            'buffer':json.dumps(dict(sample,anchors=report['anchors'])).encode()})
        expect(result).to_be_empty()
        page.click('#proof-check')
        expect(page.locator('#proof-check')).to_be_enabled()
    for sample in samples:
        verify(sample)
        text=result.inner_text()
        expected=next(row for row in report['state']['checks'] if row['label']==sample['label'])
        assert sample['owner'] in text, status.inner_text()
        for label,key in [('Available','credit'),('Staked','stake'),('Lifetime direct','direct'),('Lifetime staking','rewards')]:
            assert f"{label} · {expected[key]}.0 test CAW" in text,text
        assert f"Ownership epoch {expected['epoch']}" in text
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
    wrong=dict(samples[-1],tip=dict(samples[-1]['tip'],stateRoot='0x'+'12'*32))
    verify(wrong)
    expect(status).to_contain_text('Local rejection')
    expect(result).to_be_empty()
    print('PASS',width,'two local views, ten snapshots, false root rejected')
    page.close()
with sync_playwright() as pw:
    browser=pw.chromium.launch()
    for width in (1440,390): exercise(browser,width)
    browser.close()
