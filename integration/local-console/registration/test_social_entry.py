"""Exercise the packaged public website as an entry to a real disposable EVM.

Only the static website is served from files. The app pages, contracts, local
relay, and browser wallets are the same ones used by test-social-browser.py.
No production requests are required.
"""
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect


def open_portal(site, origin, width):
    target = urlsplit(origin)
    assert target.hostname == '127.0.0.1' and target.scheme == 'http'
    assert 1024 <= target.port <= 65535
    root = Path(__file__).resolve().parents[3] / 'sites/dist/cawmmunity.tech'
    assert (root / 'index.html').is_file(), 'Run node sites/build.mjs first'
    errors = []
    site.on('pageerror', lambda error: errors.append(str(error)))

    def serve(route):
        request = urlsplit(route.request.url)
        if (route.request.method == 'GET' and request.scheme == 'https'
                and request.netloc == 'cawmmunity.tech' and request.path == '/api/flock'):
            # The independently run app must remain accessible if the hosted feed is offline.
            route.fulfill(status=503, json={'error': 'Public service offline for EVM-only test'})
            return
        resource = (root / (request.path.lstrip('/') or 'index.html')).resolve()
        if request.scheme != 'https' or request.netloc != 'cawmmunity.tech' or not (
                resource.is_relative_to(root) and resource.is_file()):
            errors.append(route.request.url)
            route.abort()
            return
        route.fulfill(path=resource)

    site.route('**/*', serve)
    # Exercise reduced-motion navigation in the EVM suite. The panorama and
    # website suites independently verify playback and all animation phases.
    site.emulate_media(reduced_motion='reduce')
    site.goto('https://cawmmunity.tech/#top')
    touch = width < 600
    if touch:
        assert site.evaluate('navigator.maxTouchPoints > 0')

    def activate(locator):
        if touch:
            locator.tap()
        else:
            locator.click()

    for section, route in [('Boards', '/boards'), ('Journal', 'feed')]:
        activate(site.get_by_role('navigation', name='Main').get_by_role('link', name=section, exact=True))
        site.wait_for_url('https://cawmmunity.tech/#' + section.lower())
        port = site.locator('#evm-port')
        expect(port).to_be_visible()
        port.fill(str(target.port))
        link = site.get_by_role('link', name='Open EVM ' + section)
        destination = origin + '/#' + route
        expect(link).to_have_attribute('href', destination)
        expect(link).to_have_attribute('target', '_blank')
        with site.context.expect_page() as opened:
            activate(link)
        app = opened.value
        app.emulate_media(reduced_motion='reduce')
        app.wait_for_url(destination)
        assert app.evaluate('window.opener === null')
        if section == 'Boards':
            expect(app.locator('#boards a[data-topic]')).to_have_count(29)
            app.close()
        else:
            expect(app.locator('#timeline article').first).to_be_visible(timeout=40000)
        assert not errors, errors
        print('PASS public', section, 'to disposable EVM at', width)
    # Retire the static entrance once the two app links are verified. Closing
    # the browser context's initial tab would also close its app window.
    site.goto('about:blank')
    return app
