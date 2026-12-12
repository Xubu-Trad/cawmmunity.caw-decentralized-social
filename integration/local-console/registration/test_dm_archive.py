"""On a disposable portal, exercise device-bound history with the DM relay blocked."""
from contextlib import contextmanager
from urllib.parse import urlsplit

from playwright.sync_api import expect

from test_dm_history import connect, nonce
from test_dm_transfer import username_authority


@contextmanager
def _without_relay(page):
    attempted = []

    def reject(route):
        attempted.append(urlsplit(route.request.url).path)
        route.abort()

    page.route('**/direct/**', reject)
    try:
        yield
        assert not attempted, attempted
    finally:
        page.unroute('**/direct/**', reject)


def _select(page, data):
    expect(page.locator('#dm-open-file')).to_be_visible()
    page.set_input_files('#dm-import', {
        'name': 'history.caw', 'mimeType': 'application/octet-stream', 'buffer': data,
    })


def _reject_file(page, data):
    # A failure must never expose a partially verified conversation, even briefly.
    entries = page.locator('#dm-entries')
    expect(entries).to_be_empty()
    entries.evaluate("""root => {
        window.archiveRendered = false;
        window.archiveWatch = new MutationObserver(changes => {
            if (changes.some(change => change.addedNodes.length)) window.archiveRendered = true;
        });
        window.archiveWatch.observe(root, {childList: true, subtree: true});
    }""")
    try:
        _select(page, data)
        expect(page.locator('#dm-status')).to_contain_text('Cannot open', timeout=45000)
        expect(entries).to_be_empty()
        assert not page.evaluate('window.archiveRendered')
    finally:
        page.evaluate('window.archiveWatch.disconnect()')


def _open(page, data, messages):
    _select(page, data)
    expect(page.locator('#dm-status')).to_contain_text(
        f'Opened {len(messages)} messages from file', timeout=45000)
    expect(page.locator('#dm-entries article')).to_have_count(len(messages))
    assert page.locator('#dm-entries article > p').all_text_contents() == messages
    expect(page.locator('#dm-lock')).to_be_visible()


def _save(page):
    with page.expect_download(timeout=65000) as downloaded:
        page.click('#dm-export')
    file = downloaded.value
    assert file.failure() is None and file.suggested_filename == 'caw-inbox.caw'
    return file.path().read_bytes()


def check_next_file(page, messages, prior):
    # Simulate the page being backgrounded for the wallet approval.
    page.evaluate("""() => {
        const original = window.ethereum.request;
        window.ethereum.request = async function(q) {
            if (q.method === 'personal_sign') {
                window.ethereum.request = original;
                Object.defineProperty(document,'hidden',{configurable:true, value:true});
                document.dispatchEvent(new Event('visibilitychange'));
                delete document.hidden;
                window.hiddenDuringExport = !document.querySelector('#dm-entries article');
            }
            return original.call(this,q);
        };
    }""")
    data = _save(page)
    assert data and data != prior and page.evaluate("window.hiddenDuringExport")
    expect(page.locator('#dm-entries')).to_be_empty()
    with _without_relay(page):
        page.reload()
        connect(page, 'evergreen')
        page.click('#dm-saved')
        _open(page, data, messages)
        expect(page.locator('#dm-status')).to_contain_text('NFT epoch 3')
    assert int(nonce(page), 16) == 0
    print('PASS third owner saved a new file across simulated wallet switch and opened it after reload without relay')


def check_archive(buyer, seller, messages, fixture):
    before = nonce(buyer), nonce(seller)
    names = ['evergreen', 'nightowl']
    parties = [page.evaluate('window.testSigner.address') for page in (buyer, seller)]
    data = _save(buyer)
    assert data
    for text in [*names, *messages, *parties, fixture.config['registry']]:
        assert text.encode().lower() not in data.lower(), 'Archive contains cleartext'

    with _without_relay(buyer):
        buyer.reload()
        connect(buyer, 'evergreen')
        buyer.click('#dm-saved')
        expect(buyer.locator('#dm-entries')).to_be_empty()
        _open(buyer, data, messages)
        buyer.click('#dm-lock')
        corrupted = bytearray(data)
        corrupted[len(data) // 2] ^= 1
        _reject_file(buyer, bytes(corrupted))
        _open(buyer, data, messages)
        buyer.locator('#dm-status').evaluate("node => node.scrollIntoView({block:'center'})")
        fixture.layout(buyer, 'archive-recovery')
    assert (nonce(buyer), nonce(seller)) == before
    print('PASS encrypted .caw reopened twice after reload, no relay requests, no nonce changes, '
          'corruption rejected before rendering')
    return data


def check_revoked(buyer, data):
    before = nonce(buyer)
    assert username_authority(buyer, 'evergreen')['owner'] != buyer.evaluate('window.testSigner.address')
    with _without_relay(buyer):
        expect(buyer.locator('#dm-entries')).to_be_empty(timeout=20000)
        if buyer.locator('#dm-open-file').is_visible():
            _reject_file(buyer, data)
            print('PASS former owner could no longer open the same encrypted file in the app')
        else:
            expect(buyer.locator('#dm-open-file')).to_be_hidden()
            print('PASS former owner lost the saved inbox and file controls after transfer')
    assert nonce(buyer) == before
