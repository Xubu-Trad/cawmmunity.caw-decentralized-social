"""Read signed-out public landing pages only. Never submit or authenticate."""
import argparse
import datetime as dt
import hashlib
import json
import os
import re
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright, expect


def delivery(raw, pin):
    # Record the response digest even when an edge has appended one element
    # before </body>. No execution allowance, CSP change or implicit approval.
    digest = lambda data: hashlib.sha256(data).hexdigest()
    result={'html':digest(raw), 'workerPageMatches':digest(raw)==pin, 'edgeAddition':'none'}
    if not result['workerPageMatches']:
        opening = raw.rfind(b'<script>')
        closing = raw.rfind(b'</script></body>')
        if opening < 0 or closing < opening or closing-opening > 8192:
            raise ValueError('unrecognized homepage change')
        snippet = raw[opening:closing+len(b'</script>')]
        body = snippet[len(b'<script>'):-len(b'</script>')]
        if b'<' in body or b'/cdn-cgi/challenge-platform/scripts/jsd/main.js' not in body:
            raise ValueError('unrecognized host addition')
        worker = raw[:opening]+raw[closing+len(b'</script>'):]
        if digest(worker)!=pin:
            raise ValueError('different worker homepage bytes')
        result.update(workerPageMatches=True,edgeAddition='observed separately, provider review pending',
                      edgeBytes=len(snippet),edgeSha256=digest(snippet))
    result['workerPage']=pin
    return result


def verify_delivery(name, response, host, expected):
    """Check the release, including the one script that differs between the two rollouts."""
    data=response.body()
    digest=hashlib.sha256(data).hexdigest()
    headers=response.headers
    def require(ok, reason):
        if not ok:
            raise ValueError(name+' '+reason)
    require(response.status==200,'unavailable')
    if name.endswith('.html'):
        delivery(data,expected[host+'/'+name])
        match=re.search(br'<meta http-equiv="Content-Security-Policy" content="([^"]+)"',data,re.I)
        require(match,'document policy missing')
        wanted=match.group(1).decode()+"; frame-ancestors 'none'; object-src 'none'"
        require(headers.get('content-security-policy')==wanted,'response policy differs')
        require(headers.get('x-frame-options')=='DENY','framing rule differs')
        require(headers.get('referrer-policy')=='no-referrer','referrer policy differs')
        require('payment=()' in headers.get('permissions-policy','').split(', '),'payment policy differs')
    else:
        require(digest==expected[host+'/'+name],'different bytes')
    require(headers.get('cache-control')=='no-store','cache policy differs')
    require(headers.get('cross-origin-resource-policy')=='same-origin','resource policy differs')
    require(headers.get('x-content-type-options')=='nosniff','content policy differs')
    return digest


def capture(page, folder, name, records, area=None):
    """Only signed-out landing UI or an educational panel. Never capture a board or a session."""
    if folder is None:
        return
    if name not in ('home','languages','availability','fee-example','ledger'):
        raise ValueError('unexpected view')
    if urlsplit(page.url).fragment not in ('','explore'):
        raise ValueError('unexpected view address')
    if page.locator('#journal [data-body]:visible, #journal textarea:visible').count():
        raise ValueError('unexpected discussion content')
    page.evaluate('document.fonts.ready')
    target=page if area is None else area
    data=target.screenshot(type='jpeg',quality=88,animations='disabled',timeout=20000)
    with (folder/(name+'.jpg')).open('xb') as output:
        output.write(data)
    records.append(dict(name=name,sha256=hashlib.sha256(data).hexdigest(),
                        lang=page.locator('html').get_attribute('lang')))


def exercise(page,pictures,site,expected,row):
    """Use one set of steps for local Worker rehearsals and approved publication checks."""
    host='cawmmunity.'+site
    origin='https://'+host
    if expected is None:
        raise ValueError('a reviewed inventory is required')
    if pictures is not None:
        capture(page,pictures,'home',row['captures'])
    from screens import switch
    for lang in ('ja','fa','es','en'):
        switch(page, lang)
        expect(page.locator('html')).to_have_attribute('dir', 'rtl' if lang=='fa' else 'ltr')
    row['switched'] = ['ja','fa','es','en']
    if pictures is not None:
        page.locator('header .choose-language').first.click()
        expect(page.locator('#language-search')).to_be_focused()
        capture(page,pictures,'languages',row['captures'])
        page.keyboard.press('Escape')
        panel=page.locator('details.availability')
        panel.locator('summary').click()
        expect(panel).to_have_attribute('open','')
        capture(page,pictures,'availability',row['captures'],panel)
        if site=='tech':
            panel.locator('a[href="#explore"]').click()
            table=page.locator('details.fee-table')
            table.wait_for()
            if not table.evaluate('e=>e.open'):
                table.locator('summary').click()
            page.locator('#example-amount').fill('40000')
            page.locator('#example-amount').blur()
            capture(page,pictures,'fee-example',row['captures'],table)
        result=page.goto(origin+'/ledger.html',wait_until='load')
        if page.url!=origin+'/ledger.html':
            raise ValueError('unexpected Ledger location')
        verify_delivery('ledger.html',result,host,expected)
        explanation=page.locator('details.availability')
        explanation.locator('summary').click()
        capture(page,pictures,'ledger',row['captures'],explanation.locator('.access-explainer'))


def landing(browser, width, site, expected, pictures=None):
    host = 'cawmmunity.' + site
    origin = 'https://' + host
    ctx = browser.new_context(viewport={'width': width, 'height': 900}, locale='en-US',
                              reduced_motion='reduce', service_workers='block')
    row = dict(site=site, width=width, version=browser.version)
    try:
        page = ctx.new_page()
        if pictures is not None:
            pictures.mkdir()
            row['captures']=[]
        observed = {'otherOriginBlocked':0,'writeBlocked':0,'apiSkipped':0,
                    'workers':0,'serviceWorkerPolicy':'blocked for this check'}
        row['observed'] = observed
        def worker(_):
            observed['workers']+=1
        page.on('worker',worker)
        # Keep each run independent. Only fetch public assets on these two hosts.
        # Retain counts only, never URLs, payloads or cookie names or values.
        def allow(route):
            req = route.request
            url = urlsplit(req.url)
            if req.method not in ('GET','HEAD'):
                observed['writeBlocked']+=1
                return route.abort()
            if url.scheme!='https' or url.netloc not in (host, 'www.'+host):
                observed['otherOriginBlocked']+=1
                return route.abort()
            if pictures and url.path.startswith('/api/'):
                observed['apiSkipped']+=1
                return route.abort()
            return route.continue_()
        page.route('**/*', allow)
        response = page.goto(origin + '/', wait_until='load', timeout=60000)
        row.update(url=page.url, status=response.status, title=page.title(),
                   heading=page.locator('h1').first.inner_text(timeout=10000),
                   tls=(response.security_details() or {}).get('subjectName'),
                   selector=page.locator('header .choose-language').count(),
                   reading_script=page.locator('script[src="reading.js"]').count(),
                   html=hashlib.sha256(response.body()).hexdigest())
        if response.status != 200 or page.url != origin + '/':
            raise ValueError('unexpected HTTPS navigation')
        if ('developer guide' if site == 'codes' else 'community.caw') not in row['title'].lower():
            raise ValueError('wrong landing page')
        previous={'tech':'05a958f852ef29ca27c4b386e6771047016f9b0c148f867fa441d218cbc1eecf',
                  'codes':'82268a438c026c65610a4086651c2be2b05a74d6a1d1a40f58266bfa12bad98e'}
        pin=expected[host+'/index.html'] if expected is not None else previous[site]
        row.update(delivery(response.body(),pin))
        row.update(cache=response.headers.get('cache-control'),policyPresent=bool(response.headers.get('content-security-policy')))
        if expected is not None:
            assets={'index.html':verify_delivery('index.html',response,host,expected)}
            for asset in ('i18n.js','reading.js','reading.css','ledger.js','ledger.css','ledger.html'):
                res = ctx.request.get(origin+'/'+asset, max_redirects=0)
                assets[asset]=verify_delivery(asset,res,host,expected)
            row['assets']=assets
        if expected is None:
            if pictures is not None: capture(page,pictures,'home',row['captures'])
        else:
            exercise(page,pictures,site,expected,row)
        alias = ctx.request.get('https://www.'+host+'/?theme=vale', max_redirects=0)
        row.update(www=alias.status, location=alias.headers.get('location'))
        if alias.status != 308 or row['location'] != origin+'/?theme=vale':
            raise ValueError('www redirect differs')
        cookies = ctx.cookies([origin+'/','https://www.'+host+'/'])
        observed['cookies']={'count':len(cookies),
            'secure':sum(bool(c['secure']) for c in cookies),
            'httpOnly':sum(bool(c['httpOnly']) for c in cookies),
            'sameSiteLaxOrStrict':sum(c.get('sameSite') in ('Lax','Strict') for c in cookies)}
        del cookies
        observed['currentController']=page.evaluate("!!navigator.serviceWorker?.controller")
        if expected is not None and (observed['otherOriginBlocked'] or observed['writeBlocked']):
            raise ValueError('unexpected request in the reviewed reading path')
        row['statusCheck'] = 'PASS_WITHIN_SCOPE'
    except Exception as exc:
        row.update(statusCheck='FAIL', failure=str(exc).split('\n')[0][:160])
    finally:
        ctx.close()
    return row


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('report', type=Path)
    parser.add_argument('--candidate', type=Path, help='Only after release, provide the reviewed preview directory')
    parser.add_argument('--sites', nargs='+', choices=['codes','tech'], default=['tech','codes'])
    parser.add_argument('--engines', nargs='+', choices=['chromium','firefox','webkit'],
                        default=['chromium','firefox','webkit'])
    parser.add_argument('--captures',type=Path,help='New directory for private signed-out visual evidence')
    args=parser.parse_args()
    if args.report.exists():
        raise FileExistsError(args.report)
    if args.captures: args.captures.mkdir()
    expected = None
    if args.candidate:
        raw=(args.candidate/'SHA256SUMS').read_bytes()
        digest=json.loads(Path(__file__).with_name('candidate.json').read_text())['ledger']['companion']['inventory']
        if hashlib.sha256(raw).hexdigest() != digest:
            raise ValueError('different candidate inventory')
        expected={line[66:]:line[:64] for line in raw.decode().splitlines()}
    report={'at':dt.datetime.now(dt.timezone.utc).isoformat(), 'checksCandidate':bool(expected),
            'appleSafari':'NOT_RUN', 'live':[]}
    with sync_playwright() as pw:
        for engine in args.engines:
            browser=getattr(pw,engine).launch(executable_path=os.getenv('CAW_'+engine.upper()+'_BIN'))
            try:
                for width in (390,1440):
                    for site in args.sites:
                        pictures=args.captures/f'{engine}-{site}-{width}' if args.captures else None
                        row=landing(browser,width,site,expected,pictures)
                        report['live'].append(dict(engine=engine, **row))
                        print(engine,width,site,row['statusCheck'],row.get('failure',''),flush=True)
            finally:
                browser.close()
    with args.report.open('x', encoding='utf8') as out:
        json.dump(report, out, ensure_ascii=False, indent=2)
        out.write('\n')
    if not all(row['statusCheck']=='PASS_WITHIN_SCOPE' for row in report['live']):
        raise SystemExit(1)


if __name__=='__main__':
    main()
