"""Check only the offline contribution tool. No translations are approved here."""
import hashlib, json, os, re, sys
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import expect, sync_playwright

html, report = (Path(f).resolve() for f in sys.argv[1:])
checks = []


def test_copy(page, browser, width, scratch):
    failures = []
    page.set_default_timeout(12500)
    page.on('pageerror', lambda err: failures.append(str(err)[:160]))
    page.on('request', lambda req: failures.append('external request')
            if req.url.startswith(('http:', 'https:', 'ws:', 'wss:')) else None)
    page.route(re.compile(r'^(https?|wss?)://'), lambda route: route.abort())
    page.goto(html.as_uri())
    d = page.locator
    assert d('#language option').count() == 25
    assert d('#line option').count() == 960
    assert d('#line').input_value() == 'home.status'
    assert 'Sepolia' in d('#reference').inner_text()
    assert d('#export').is_disabled()
    langs = d('#language')
    editor = d('#draft')
    for loc in ['hi', 'zh-Hans', 'zh-Hant', 'ur', 'ar']:
        langs.select_option(loc)
        assert editor.get_attribute('lang') == loc
        assert editor.get_attribute('dir') == ('rtl' if loc in ('ar', 'ur') else 'ltr')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth + 1')
    editor.fill('غير مكتمل')
    d('#add').click()
    assert editor.get_attribute('aria-invalid') == 'true'
    assert d('#export').is_disabled()
    langs.select_option('hi')
    assert not editor.input_value()
    langs.select_option('ar')
    assert editor.input_value() == 'غير مكتمل'
    arabic = 'Sepolia · بانتظار المراجعة'
    editor.fill(arabic)
    d('#add').click()
    d('#next').click()
    assert d('#line').input_value() == 'home.lead'
    editor.fill('اختبار')
    assert d('#export').is_disabled()
    d('#part').select_option('editing')
    assert d('#line option').count() == 1
    d('#forget').click()
    assert d('#export').is_enabled()
    d('#part').select_option('done')
    assert d('#line option').count() == 1
    assert editor.input_value() == arabic
    with page.expect_download() as waiting:
        d('#export').click()
    target = Path(scratch) / (browser + str(width) + '.json')
    waiting.value.save_as(str(target))
    raw = target.read_bytes()
    source = json.loads(raw)
    assert source['language'] == 'ar' and source['publication'] == 'HOLD'
    assert source['entries'] == [['home.status', arabic]]
    assert source['total'] == 960
    page.reload()
    langs.select_option('ar')
    assert not editor.input_value()

    def receive(content, error):
        page.evaluate("document.querySelector('#message').textContent = ''")
        d('#file').set_input_files({'name': 'translation.json', 'mimeType': 'application/json',
                                    'buffer': content})
        # Observe the result without injecting a string evaluator into the protected page.
        expect(d('#message')).to_have_text(re.compile(r'\S'), timeout=12500)
        assert d('#message').get_attribute('data-error') == error, d('#message').inner_text()

    receive(raw, 'false')
    assert editor.input_value() == arabic
    for invalid in [raw.replace(b'HOLD', b'APPROVED'),
                    raw.replace(source['source'].encode(), b'0' * 64),
                    raw.replace(arabic.encode(), b'Sepolia - alternate'),
                    b'\xff\x80']:
        assert invalid != raw
        receive(invalid, 'true')
        assert editor.input_value() == arabic
        assert d('#count').inner_text().casefold() == '1 of 960 lines added'
        assert d('#meter').evaluate('p => [p.value,p.max]') == [1,960]
    langs.select_option('hi')
    receive(raw, 'true')
    assert not editor.input_value()
    langs.select_option('ar')
    assert editor.input_value() == arabic
    d('#query').fill('home.lead')
    assert d('#line').input_value() == 'home.lead'
    assert not failures, failures
    return {'browser':browser,'width':width,'held':True,'draftSha256':hashlib.sha256(raw).hexdigest(),
            'rejected':5,'externalRequests':0,'pageErrors':0}


with sync_playwright() as pw, TemporaryDirectory() as scratch:
    for engine in ['chromium', 'firefox', 'webkit']:
        browser = getattr(pw,engine).launch(executable_path=os.getenv('CAW_' + engine.upper() + '_BIN'))
        for width in [390, 1440]:
            page = browser.new_page(viewport={'width':width,'height':860},offline=engine!='webkit')
            checks.append(test_copy(page, engine, width, scratch))
            page.close()
            print('PASS',engine,width,flush=True)
        browser.close()
assert len({x['draftSha256'] for x in checks}) == 1
with report.open('x') as out:
    json.dump({'pageSha256':hashlib.sha256(html.read_bytes()).hexdigest(),'checks':checks,
               'linguisticReview':'NOT_RUN','safari':'NOT_RUN','publication':'HOLD'},out,indent=2)
    out.write('\n')
