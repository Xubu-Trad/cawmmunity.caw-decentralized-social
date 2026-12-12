"""Interrupt transfer and recovery in a private test-persistent-browser deployment.

CAW_TEST_CRASH must replace the supervisor, Anvil and relay without a graceful
save, preserving their endpoints. The independent client and browser stay up.
"""
import argparse
import importlib.util
import json
import os
from pathlib import Path
import re
import subprocess
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

from test_dm_history import _PENDING, assert_denied, nonce, send, start, unlock
from test_dm_transfer import username_authority

spec = importlib.util.spec_from_file_location(
    'persistent', Path(__file__).with_name('test-persistent-browser.py'))
app = importlib.util.module_from_spec(spec)
spec.loader.exec_module(app)
recovery, boards = app.recovery, app.boards
NAME, PEER = app.NAME, app.PEER


def crash(fixture, portal, phase, txids):
    before = [app.canonical(fixture, tx) for tx in txids]
    height = fixture.rpc({'method': 'eth_blockNumber', 'params': []})
    print('Crashing during', phase, 'at', height, flush=True)
    subprocess.run(['bash', os.environ['CAW_TEST_CRASH']], check=True, timeout=150)
    with urlopen(portal + '/config', timeout=10) as res:
        assert json.load(res) == fixture.config
    assert fixture.rpc({'method': 'eth_blockNumber', 'params': []}) == height
    assert [app.canonical(fixture, tx) for tx in txids] == before
    print('PASS identical deployment, block height, transaction bodies and receipts after', phase)


def interrupt(page, operation, fixture, portal, txids):
    """Keep a real UI request in flight during the crash, then lose that request."""
    interrupted = []

    def drop(route):
        try:
            assert route.request.method == 'POST'
            crash(fixture, portal, operation, txids)
            interrupted.append(operation)
        finally:
            route.abort()

    page.route('**/direct/' + operation, drop, times=1)
    return interrupted


def close_device(page):
    # Stop polling before closing the Chromium context so the disposable
    # wallet's in-flight RPC callbacks can return to the browser.
    page.goto('about:blank')
    page.wait_for_load_state('networkidle')
    page.context.close()


def publish_and_chat(fixture, client, width, relay):
    seller = fixture.participant(client, NAME, width)
    peer = fixture.participant(client, PEER, width)
    if width == 390:
        for page in (seller, peer):
            assert page.evaluate('navigator.maxTouchPoints > 0 && innerWidth === 390')
    sender = seller.evaluate('window.testSigner.address')
    author = peer.evaluate('window.testSigner.address')
    authorities = {NAME: {'owner': sender, 'epoch': 1}, PEER: {'owner': author, 'epoch': 1}}
    boards.open_board(peer, 'compose')
    peer.fill('#body', app.POST)
    boards.activate(peer, peer.locator('#publish'))
    fixture.pay(peer, '5,000')
    card = peer.locator('#timeline article').filter(has_text=app.POST)
    expect(card).to_be_visible(timeout=40000)
    post = card.get_attribute('data-hash')
    assert re.fullmatch(r'0x[0-9a-f]{64}', post)
    assert app.canonical(fixture, post)[0].lower() == author.lower()
    for page in (seller, peer):
        relay.watch(page)
        boards.open_board(page, 'messages')
    start(seller, peer)
    send(seller, peer, recovery.MESSAGES[1])
    send(peer, seller, recovery.MESSAGES[0])
    seller.click('#direct-end')
    expect(peer.locator('#direct-status')).to_contain_text('Chat ended')
    close_device(peer)
    boards.open_board(seller, 'before-transfer')
    return seller, authorities, post


def lose_wallet_response(seller, buyer, fixture, portal, post):
    recipient = buyer.evaluate('window.testSigner.address')
    assert_denied(buyer, buyer.evaluate(_PENDING, NAME))
    buyer.fill('#receive-name', NAME)
    buyer.click('#make-invite')
    expect(buyer.locator('#invite-code')).to_be_visible()
    boards.open_board(seller, 'handoff-review')
    seller.fill('#handoff-code', buyer.input_value('#invite-code'))
    seller.click('#review-handoff')
    for text in (recipient, '2 messages', '1 → 2'):
        expect(seller.locator('#handoff-review')).to_contain_text(text, timeout=45000)
    held = seller.evaluate(_PENDING, NAME)
    mined = []

    def committed(tx):
        assert re.fullmatch(r'0x[0-9a-f]{64}', tx) and not mined
        crash(fixture, portal, 'wallet response', [post, tx])
        mined.append(tx)

    # Only the disposable test wallet observes the hash. The app must recover
    # it after reloading without a second confirmation or a manually entered hash.
    seller.expose_function('fixtureCommitted', committed)
    seller.evaluate("""() => {
      const request = window.ethereum.request.bind(window.ethereum);
      window.ethereum.request = async q => {
        const value = await request(q);
        if (q.method === 'eth_sendTransaction') {
          await window.fixtureCommitted(value);
          throw Error('Test wallet response lost');
        }
        return value;
      };
    }""")
    seller.check('#handoff-consent')
    seller.click('#send-name')
    expect(seller.locator('#retry-handoff')).to_be_visible(timeout=90000)
    assert len(mined) == 1
    expect(seller.locator('#receipt-hash')).to_have_value('')
    assert_denied(seller, held)
    assert_denied(seller, seller.evaluate(_PENDING, NAME))
    return recipient, mined[0]


def check(browser, fixture, portal, width):
    client = boards.TouchBrowser(browser) if width == 390 else browser
    relay = recovery.RelayCheck()
    seller, authorities, post = publish_and_chat(fixture, client, width, relay)
    original = []
    assert unlock(seller, 2, original) == recovery.MESSAGES
    old_code, old_upload = recovery.create_backup(seller, relay)
    sender = authorities[NAME]['owner']
    before = int(nonce(seller), 16)
    owner = recovery.DisposableOwner(browser, fixture.url)
    buyer = recovery.device(fixture, owner, relay, width)
    recipient, transfer = lose_wallet_response(seller, buyer, fixture, portal, post)
    authorities[NAME] = {'owner': recipient, 'epoch': 2}
    assert username_authority(buyer, NAME) == authorities[NAME]
    proof = {'hash': transfer, 'from': sender, 'to': recipient, 'credit': '0', 'balance': '100000'}
    buyer.evaluate(recovery.succession.CHECK_RECEIPT, proof)
    assert int(nonce(seller), 16) == before+1
    print('PASS one mined transfer survived the missing wallet response', width)

    seller.goto('about:blank')
    app.reconnect(seller, fixture, sender, post, authorities)
    expect(seller.locator('#receipt-hash')).to_have_value('')
    interrupted = interrupt(seller, 'deliver', fixture, portal, [post, transfer])
    with seller.expect_request('**/direct/deliver', timeout=90000) as first:
        seller.click('#retry-handoff')
    expect(seller.locator('#retry-handoff')).to_be_enabled(timeout=90000)
    assert interrupted == ['deliver']
    parcel = first.value.post_data_json['parcel']
    assert parcel['hash'] == transfer and len(parcel['entries']) == 2
    assert int(nonce(seller), 16) == before+1
    recovery.inbox(buyer, 'handoff-history')
    assert unlock(buyer, 0) == []
    print('PASS receipt discovered after reload, delivery lost during crash, buyer still locked', width)

    # No manual hash, second transfer, or second charge on retry.
    seller.goto('about:blank')
    app.reconnect(seller, fixture, sender, post, authorities)
    with seller.expect_request('**/direct/deliver', timeout=45000) as retry:
        seller.click('#retry-handoff')
    result = seller.locator('#handoff-result')
    expect(result).to_contain_text('Transfer verified', timeout=45000)
    expect(result).to_contain_text(transfer)
    assert retry.value.post_data_json == first.value.post_data_json
    assert int(nonce(seller), 16) == before+1
    records = []
    assert unlock(buyer, 2, records) == recovery.MESSAGES
    assert [item['archive'] for item in records] == [item['archive'] for item in original]
    assert int(nonce(buyer), 16) == 0
    code, upload = recovery.create_backup(buyer, relay)
    assert code != old_code and upload['box'] != old_upload['box']
    close_device(buyer)
    print('PASS same encrypted handoff after reload, no new transaction, both original packets delivered', width)

    # Lose the signed read while recovering on a device without the original key.
    # No partial plaintext or usable envelopes may remain after that failed read.
    attempt = recovery.device(fixture, owner, relay, width)
    recovery.inbox(attempt, 'pending-recovery')
    interrupted = interrupt(attempt, 'history', fixture, portal, [post, transfer])
    recovery.restore(attempt, code, reject=True)
    assert interrupted == ['history']
    assert unlock(attempt, 0) == []
    assert int(nonce(attempt), 16) == 0
    close_device(attempt)
    print('PASS crash during signed restore displayed no messages, profile still locked, no transaction', width)

    seller.goto('about:blank')
    app.reconnect(seller, fixture, sender, post, authorities)
    assert int(nonce(seller), 16) == before+1
    response = seller.request.post(fixture.url + '/direct/backup', data=old_upload,
                                   headers={'Origin': fixture.url})
    assert response.status in (400, 403) and response.json() == {}
    response.dispose()
    assert_denied(seller, seller.evaluate(_PENDING, NAME))
    close_device(seller)
    outsider = fixture.participant(client, None, width)
    app.check_timeline(outsider, post, authorities)
    outsider.evaluate(recovery.succession.CHECK_RECEIPT, proof)
    assert_denied(outsider, outsider.evaluate(_PENDING, NAME))
    recovery.relay_storage(outsider, relay, upload, old_upload)
    close_device(outsider)
    print('PASS names, post and transfer verified, former-owner reads and stale write denied, unrelated wallet denied', width)

    fresh = recovery.device(fixture, owner, relay, width)
    recovery.recover(fresh, recipient, {parcel['invite']['vault']}, old_code, code, upload['box'], original)
    assert not relay.leak and relay.writes == 2
    assert not fixture.errors, fixture.errors
    if os.environ.get('CAW_PORTAL_SHOTS'):
        if fresh.locator('#dm-portable').evaluate('el=>el.open'):
            boards.activate(fresh, fresh.locator('#dm-portable summary'))
        fresh.locator('#dm-entries').evaluate('el=>el.scrollIntoView({block:"center",behavior:"instant"})')
        fresh.screenshot(path=Path(os.environ['CAW_PORTAL_SHOTS']) / f'crash-recovery-{width}.png')
    close_device(fresh)
    print('PASS three unexpected shutdowns, transfer retry and fresh-device recovery', width)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--width', type=int, choices=[390, 1440], required=True)
    parser.add_argument('--separate-relay', action='store_true', required=True)
    args = parser.parse_args()
    if not all(os.environ.get(k) for k in ('CAW_TEST_CRASH', 'CAW_TEST_PORT', 'CAW_DM_HOME')):
        parser.error('Set CAW_TEST_CRASH, CAW_TEST_PORT and CAW_DM_HOME for an isolated fixture')
    if not Path(os.environ['CAW_TEST_CRASH']).is_file() or int(os.environ['CAW_TEST_PORT']) == 34736:
        parser.error('Use an isolated test portal and a crash hook')
    fixture = recovery.succession.load_fixture()
    portal = fixture.url
    assert portal == 'http://127.0.0.1:' + os.environ['CAW_TEST_PORT']
    with fixture.client_origin(), sync_playwright() as pw:
        chromium = pw.chromium.launch()
        try:
            check(chromium, fixture, portal, args.width)
        finally:
            chromium.close()
