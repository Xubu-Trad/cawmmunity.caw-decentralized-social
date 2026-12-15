"""Read signed-out public landing pages only. Never submit or authenticate."""
import argparse
import datetime as dt
import hashlib
import json
import os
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


def landing(browser, width, site, expected):
    host = 'cawmmunity.' + site
    origin = 'https://' + host
    ctx = browser.new_context(viewport={'width': width, 'height': 900}, locale='en-US',
                              reduced_motion='reduce', service_workers='block')
    row = dict(site=site, width=width, version=browser.version)
    try:
        page = ctx.new_page()
        # Keep each run independent. Only fetch public assets on these two hosts.
        def allow(route):
            req = route.request
            url = urlsplit(req.url)
            if req.method in ('GET', 'HEAD') and url.scheme == 'https' and url.hostname in (host, 'www.' + host):
                return route.continue_()
            return route.abort()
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
        if expected is not None:
            for asset in ('reading.js', 'reading.css', 'ledger.js', 'ledger.css'):
                res = ctx.request.get(origin+'/'+asset, max_redirects=0)
                if res.status != 200 or hashlib.sha256(res.body()).hexdigest() != expected[host+'/'+asset]:
                    raise ValueError('different or missing '+asset)
            if 'frame-ancestors' not in response.headers.get('content-security-policy', ''):
                raise ValueError('missing response policy')
            from screens import switch
            for lang in ('ja','fa','es','en'):
                switch(page, lang)
                expect(page.locator('html')).to_have_attribute('dir', 'rtl' if lang=='fa' else 'ltr')
            row['switched'] = ['ja','fa','es','en']
        alias = ctx.request.get('https://www.'+host+'/?theme=vale', max_redirects=0)
        row.update(www=alias.status, location=alias.headers.get('location'))
        if alias.status != 308 or row['location'] != origin+'/?theme=vale':
            raise ValueError('www redirect differs')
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
    args=parser.parse_args()
    if args.report.exists():
        raise FileExistsError(args.report)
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
                        row=landing(browser,width,site,expected)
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
