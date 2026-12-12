"""New-device recovery on a fresh disposable --portal. Run with --separate-relay."""
import importlib.util
import json
import os
import sqlite3
from pathlib import Path
import re
import secrets
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from test_dm_history import _PENDING, assert_denied, nonce, send, start, unlock
from test_dm_transfer import username_authority


def suite(name):
    spec = importlib.util.spec_from_file_location(name, Path(__file__).with_name(name + '.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


boards = suite('test-live-boards')
succession = suite('test-succession-browser')
NAME = 'evergreen'
MESSAGES = ['I will meet you at the workshop.', 'Can you see the moon?']


class DisposableOwner:
    """The disposable signing wallet exists before any receiving device does."""
    def __init__(self, browser, origin):
        self.browser = browser
        assert urlsplit(origin).hostname == '127.0.0.1'
        # Test wallet fixture only. No browser, profile, provider or vault data
        # is read from the prior participant. Each device gets an empty context.
        self.init = f"if(location.origin==='{origin}')sessionStorage.tkey='0x{secrets.token_hex(32)}'"

    def new_page(self, *, viewport):
        factory = boards.TouchBrowser(self.browser) if viewport['width'] == 390 else self.browser
        page = factory.new_page(viewport=viewport)
        page.add_init_script(self.init)
        return page


class RelayCheck:
    """Look for literal disclosures without retaining request bodies or logging codes."""
    def __init__(self):
        self.patterns = [s.lower() for s in MESSAGES]
        self.writes = 0
        self.leak = False

    def watch(self, page):
        def check(request):
            path = urlsplit(request.url).path
            if not path.startswith('/direct/'):
                return
            if path == '/direct/backup':
                self.writes += 1
            text = (request.url + str(request.headers) + (request.post_data or '')).lower()
            if any(value in text for value in self.patterns):
                self.leak = True
        page.on('request', check)

    def protect(self, code):
        for value in (code, code.replace('-', '')):
            self.patterns.extend([value.lower(), value.encode().hex()])


def device(fixture, owner, relay, width):
    page = fixture.participant(owner, None, width)
    assert page.evaluate('async () => (await indexedDB.databases()).length === 0')
    if width == 390:
        assert page.evaluate('innerWidth === 390 && navigator.maxTouchPoints > 0')
    relay.watch(page)
    boards.open_board(page, 'workshop')
    page.click('#connect')
    expect(page.locator('#account')).to_contain_text('0x')
    assert int(nonce(page), 16) == 0
    return page


def inbox(page, topic):
    page.click('#enter-feed')
    expect(page.locator('#active-user')).to_contain_text('@' + NAME, timeout=40000)
    boards.open_board(page, topic)


def portable(page):
    if not page.locator('#dm-portable').evaluate('el=>el.open'):
        boards.activate(page, page.locator('#dm-portable summary'))


def create_backup(page, relay):
    prior, writes = nonce(page), relay.writes
    portable(page)
    page.click('#dm-create-code')
    expect(page.locator('#dm-new-code')).to_be_visible()
    code = page.locator('#dm-new-code').text_content().strip()
    if not re.fullmatch(r'[0-9A-Fa-f]{8}(?:-[0-9A-Fa-f]{8}){7}', code):
        raise AssertionError('Recovery code format')
    relay.protect(code)
    assert relay.writes == writes
    boards.check_width(page)
    with page.expect_response('**/direct/backup', timeout=45000) as result:
        page.click('#dm-save-code')
    expect(page.locator('#dm-status')).to_contain_text('Backed up 2', timeout=45000)
    response = result.value
    assert response.ok and relay.writes == writes+1 and not relay.leak
    upload = response.request.post_data_json
    assert set(upload) == {'name', 'box'} and upload['name'] == NAME
    box = upload['box']
    assert set(box) == {'previous', 'count', 'iv', 'body', 'expires', 'signature'}
    assert box['count'] == 2 and box['previous'] == '0x' + '0'*64
    assert re.fullmatch('0x[0-9a-f]{288}', box['body'])
    assert nonce(page) == prior
    return code, upload


def handoff(seller, buyer):
    previous = username_authority(seller, NAME)
    recipient = buyer.evaluate('window.testSigner.address')
    before = int(nonce(seller), 16)
    assert_denied(buyer, buyer.evaluate(_PENDING, NAME))
    buyer.fill('#receive-name', NAME)
    buyer.click('#make-invite')
    expect(buyer.locator('#invite-code')).to_be_visible()
    boards.open_board(seller, 'handoff-review')
    seller.fill('#handoff-code', buyer.input_value('#invite-code'))
    seller.click('#review-handoff')
    review = seller.locator('#handoff-review')
    for text in (recipient, '2 messages', '1 → 2'):
        expect(review).to_contain_text(text, timeout=45000)
    held = seller.evaluate(_PENDING, NAME)
    seller.check('#handoff-consent')
    with seller.expect_request('**/direct/deliver', timeout=65000) as delivery:
        seller.click('#send-name')
    expect(seller.locator('#handoff-result')).to_contain_text('Transfer verified', timeout=65000)
    parcel = delivery.value.post_data_json['parcel']
    assert len(parcel['entries']) == 2
    buyer.evaluate(succession.CHECK_RECEIPT, {
        'hash': parcel['hash'], 'from': previous['owner'], 'to': recipient,
        'credit': '0', 'balance': '100000',
    })
    assert username_authority(buyer, NAME) == {'owner': recipient, 'epoch': 2}
    assert int(nonce(seller), 16) == before+1
    assert_denied(seller, held)
    assert_denied(seller, seller.evaluate(_PENDING, NAME))
    return recipient, parcel['invite']['vault']


def restore(page, code, *, reject=False):
    portable(page)
    field = page.locator('#dm-restore-code')
    expect(field).to_be_visible()
    try:
        field.fill(code)
    except Exception:
        raise AssertionError('Recovery field unavailable') from None
    entries = page.locator('#dm-entries')
    expect(entries).to_be_empty()
    if reject:
        entries.evaluate("""el=>{
          window.showedRecord=false;
          window.watchHistory=new MutationObserver(changes=>{
            if(changes.some(change=>change.addedNodes.length)) window.showedRecord=true;
          });
          watchHistory.observe(el,{childList:true,subtree:true});
        }""")
    boards.activate(page, page.locator('#dm-restore'))
    expect(page.locator('#dm-status')).to_contain_text(
        'Could not restore' if reject else 'Restored 2', timeout=45000)
    if reject:
        expect(entries).to_be_empty()
        assert not page.evaluate('()=>{watchHistory.disconnect();return showedRecord}')
    else:
        expect(entries.locator('article')).to_have_count(2)
        assert entries.locator('article > p').all_text_contents() == MESSAGES
    boards.check_width(page)


def recover(page, recipient, readers, old_code, code, box, original):
    assert page.evaluate('window.testSigner.address') == recipient
    inbox(page, 'pending-recovery')
    with page.expect_response('**/direct/history') as result:
        assert unlock(page, 0) == []
    history = result.value.json()
    assert history['backup'] == box and 'inheritance' not in history
    reader = page.evaluate("""async () => {
      const {vaultFor}=await import('/dm-vault.mjs');
      const cfg=await (await fetch('/config')).json();
      return (await vaultFor(cfg,{name:'evergreen',owner:testSigner.address,epoch:'2'})).key;
    }""")
    assert reader not in readers
    readers.add(reader)
    restore(page, old_code, reject=True)
    assert unlock(page, 0) == []

    # Only change a copy of the response delivered to this browser. The
    # signature is now over a different box. Even the right code must fail.
    altered = []
    def damage(route):
        response = route.fetch()
        data = response.json()
        body = data['backup']['body']
        data['backup']['body'] = body[:-1] + ('1' if body[-1] == '0' else '0')
        altered.append(True)
        route.fulfill(response=response, json=data)
    page.route('**/direct/history', damage, times=1)
    restore(page, code, reject=True)
    assert altered == [True] and unlock(page, 0) == []
    restore(page, code)
    page.reload()
    expect(page.locator('#dm-entries')).to_be_empty()
    boards.open_board(page, 'workshop')
    page.click('#connect')
    expect(page.locator('#account')).to_contain_text(recipient)
    inbox(page, 'saved')
    records = []
    assert unlock(page, 2, records) == MESSAGES
    assert [m['archive'] for m in records] == [m['archive'] for m in original]
    assert int(nonce(page), 16) == 0
    print('PASS fresh device', page.viewport_size['width'],
          'distinct key, wrong code and altered backup denied, two original packets after reload, zero transactions')


def relay_storage(page, relay, upload, old_upload):
    """Observe the actual fixture's two encrypted epochs, not a mock server."""
    home = Path(os.environ['CAW_DM_HOME'])
    path = home / 'participants-v3' / 'dm-history.sqlite'
    assert path.is_file() and not (home / 'recovery').exists()
    db = sqlite3.connect(path.as_uri()+'?mode=ro', uri=True)
    try:
        snapshots = list(db.execute('SELECT target,packet FROM device_backups'))
        assert len(snapshots) == 2 and snapshots[0][0] != snapshots[1][0]
        boxes = [json.loads(packet) for _,packet in snapshots]
        assert upload['box'] in boxes and old_upload['box'] in boxes
        assert db.execute('SELECT count(*) FROM messages').fetchone()[0] == 2
        dump = '\n'.join(db.iterdump()).lower()
        assert not any(value in dump for value in relay.patterns)
    finally:
        db.close()
    # Even when handed the stored ciphertext, an independent reader with a
    # different random code cannot open it. Use the actual public scope here.
    assert page.evaluate("""async ({box,scope})=>{
      const {getBytes,toUtf8Bytes}=await import('/ethers.mjs');
      const {previous,count,expires,iv,body}=box;
      const additionalData=toUtf8Bytes(JSON.stringify([scope,previous,count,expires]));
      const key=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['decrypt']);
      try{
        await crypto.subtle.decrypt({name:'AES-GCM',iv:getBytes(iv),additionalData},key,getBytes(body));
        return false;
      }catch(e){return e.name==='OperationError';}
    }""", {'box':upload['box'], 'scope':next(k for k,v in snapshots if json.loads(v)==upload['box'])})
    print('PASS actual SQLite relay held two isolated encrypted snapshots, no literal code or DM text, unrelated reader failed authentication')


def check(browser, fixture):
    relay = RelayCheck()
    seller = fixture.participant(browser, NAME, 1440)
    peer = fixture.participant(boards.TouchBrowser(browser), 'nightowl', 390)
    for page in (seller, peer):
        relay.watch(page)
        boards.open_board(page, 'messages')
    start(seller, peer)
    send(seller, peer, MESSAGES[1])
    send(peer, seller, MESSAGES[0])
    seller.click('#direct-end')
    expect(peer.locator('#direct-status')).to_contain_text('Chat ended')
    peer.context.close()
    boards.open_board(seller, 'before-transfer')
    original = []
    assert unlock(seller, 2, original) == MESSAGES
    old_code, old_upload = create_backup(seller, relay)
    owner = DisposableOwner(browser, fixture.url)
    buyer = device(fixture, owner, relay, 1440)
    recipient, first_reader = handoff(seller, buyer)
    inbox(buyer, 'handoff-history')
    with buyer.expect_response('**/direct/history') as result:
        assert unlock(buyer, 2) == MESSAGES
    assert not result.value.json().get('backup')
    code, upload = create_backup(buyer, relay)
    assert code != old_code and upload['box'] != old_upload['box']
    buyer.context.close()
    response = seller.request.post(fixture.url+'/direct/backup', data=old_upload, headers={'Origin': fixture.url})
    assert response.status in (400, 403) and response.json() == {}
    response.dispose()
    assert_denied(seller, seller.evaluate(_PENDING, NAME))
    seller.context.close()
    # An unrelated test wallet models an operator with no username rights.
    outsider = fixture.participant(browser, None, 1440)
    assert_denied(outsider, outsider.evaluate(_PENDING, NAME))
    relay_storage(outsider, relay, upload, old_upload)
    outsider.context.close()
    print('PASS signed handoff, old and fresh former-owner reads, stale backup write and unrelated wallet denied')
    readers = {first_reader}
    for width in (390, 1440):
        fresh = device(fixture, owner, relay, width)
        recover(fresh, recipient, readers, old_code, code, upload['box'], original)
        if os.environ.get('CAW_PORTAL_SHOTS'):
            fresh.locator('#dm-status').evaluate("node => node.scrollIntoView({block:'center'})")
            fresh.screenshot(path=Path(os.environ['CAW_PORTAL_SHOTS'])/f'recovered-{width}.png')
        fresh.context.close()
    assert not relay.leak and relay.writes == 2
    assert not fixture.errors, fixture.errors
    print('PASS no literal recovery code or plaintext in observed browser relay requests, no implicit backup writes')


if __name__ == '__main__':
    if '--separate-relay' not in sys.argv:
        raise SystemExit('Use a fresh disposable --portal and --separate-relay')
    portal = succession.load_fixture()
    with portal.client_origin(), sync_playwright() as pw:
        chromium = pw.chromium.launch()
        try:
            check(chromium, portal)
        finally:
            chromium.close()
