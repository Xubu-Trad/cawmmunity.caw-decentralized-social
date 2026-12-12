"""Run once per width on a fresh isolated local portal with a persistent relay.

The external restart hook stops and relaunches the local EVM and portal at the
same addresses. Keep only the separate frontend process and test browser alive.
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
    'recovery', Path(__file__).with_name('test-recovery-browser.py'))
recovery = importlib.util.module_from_spec(spec)
spec.loader.exec_module(recovery)
boards = recovery.boards
NAME = recovery.NAME
PEER = 'nightowl'
POST = 'Meet me at the workshop after the next restart.'


def canonical(fixture, txid):
    def rpc(method, *args):
        return fixture.rpc({'method': method, 'params': list(args)})

    receipt = rpc('eth_getTransactionReceipt', txid)
    tx = rpc('eth_getTransactionByHash', txid)
    assert receipt['status'] == '0x1' and tx['hash'] == receipt['transactionHash'] == txid
    block = rpc('eth_getBlockByNumber', receipt['blockNumber'], False)
    assert block['hash'] == receipt['blockHash'] == tx['blockHash']
    assert block['transactions'][int(receipt['transactionIndex'], 16)] == txid
    return (tx['from'], tx['to'], tx['input'], receipt['logs'], block['hash'])


def restart(fixture, portal, pages, txids, phase):
    # No polling during downtime. Reconnect through a freshly loaded UI so that
    # an in-memory timeline, decrypted inbox or account cannot satisfy the checks.
    for page in pages:
        page.goto('about:blank')
    prior = [canonical(fixture, txid) for txid in txids]
    print('Restarting', phase, flush=True)
    subprocess.run(['bash', os.environ['CAW_TEST_RESTART']], check=True, timeout=300)
    with urlopen(portal + '/config', timeout=10) as response:
        assert json.load(response) == fixture.config
    assert [canonical(fixture, txid) for txid in txids] == prior
    print('PASS unchanged deployment, canonical transaction bodies and receipt logs', phase)


def check_timeline(page, post, authorities):
    card = page.locator(f'#timeline article[data-hash="{post}"]')
    expect(card.locator('.post-text')).to_have_text(POST, timeout=40000)
    expect(card.locator('.person')).to_contain_text('@' + PEER)
    for name, expected in authorities.items():
        assert username_authority(page, name) == expected
    boards.check_width(page)


def reconnect(page, fixture, address, post, authorities):
    page.goto(fixture.url)
    check_timeline(page, post, authorities)
    expect(page.locator('#account')).to_be_empty()
    boards.open_board(page, 'workshop')
    page.click('#connect')
    expect(page.locator('#account')).to_contain_text(address)


def check(browser, fixture, portal, width):
    client = boards.TouchBrowser(browser) if width == 390 else browser
    relay = recovery.RelayCheck()
    seller = fixture.participant(client, NAME, width)
    peer = fixture.participant(client, PEER, width)
    if width == 390:
        for page in (seller, peer):
            assert page.evaluate('navigator.maxTouchPoints > 0 && innerWidth === 390')
    sender = seller.evaluate('window.testSigner.address')
    author = peer.evaluate('window.testSigner.address')
    authorities = {NAME: {'owner': sender, 'epoch': 1}, PEER: {'owner': author, 'epoch': 1}}

    boards.open_board(peer, 'compose')
    peer.fill('#body', POST)
    boards.activate(peer, peer.locator('#publish'))
    fixture.pay(peer, '5,000')
    card = peer.locator('#timeline article').filter(has_text=POST)
    expect(card).to_be_visible(timeout=40000)
    post = card.get_attribute('data-hash')
    assert re.fullmatch(r'0x[0-9a-f]{64}', post)
    assert canonical(fixture, post)[0].lower() == author.lower()

    for page in (seller, peer):
        relay.watch(page)
        boards.open_board(page, 'messages')
    start(seller, peer)
    send(seller, peer, recovery.MESSAGES[1])
    send(peer, seller, recovery.MESSAGES[0])
    seller.click('#direct-end')
    expect(peer.locator('#direct-status')).to_contain_text('Chat ended')
    peer.context.close()
    boards.open_board(seller, 'before-transfer')
    original = []
    assert unlock(seller, 2, original) == recovery.MESSAGES
    old_code, old_upload = recovery.create_backup(seller, relay)
    previous_nonce = nonce(seller)

    restart(fixture, portal, [seller], [post], 'before transfer')
    reconnect(seller, fixture, sender, post, authorities)
    recovery.inbox(seller, 'before-transfer')
    records = []
    with seller.expect_response('**/direct/history') as history:
        assert unlock(seller, 2, records) == recovery.MESSAGES
    assert history.value.json()['backup'] == old_upload['box']
    assert [r['archive'] for r in records] == [r['archive'] for r in original]
    assert nonce(seller) == previous_nonce
    print('PASS both usernames, verified post, original encrypted packets and backup after restart', width)

    owner = recovery.DisposableOwner(browser, fixture.url)
    buyer = recovery.device(fixture, owner, relay, width)
    with seller.expect_request('**/direct/deliver', timeout=120000) as delivery:
        recipient, first_reader = recovery.handoff(seller, buyer)
    transfer = delivery.value.post_data_json['parcel']['hash']
    authorities[NAME] = {'owner': recipient, 'epoch': 2}
    receipts = [post, transfer]
    proof = {'hash': transfer, 'from': sender, 'to': recipient, 'credit': '0', 'balance': '100000'}

    restart(fixture, portal, [seller, buyer], receipts, 'after delivery')
    reconnect(buyer, fixture, recipient, post, authorities)
    buyer.evaluate(recovery.succession.CHECK_RECEIPT, proof)
    recovery.inbox(buyer, 'handoff-history')
    with buyer.expect_response('**/direct/history') as result:
        assert unlock(buyer, 2) == recovery.MESSAGES
    assert not result.value.json().get('backup')
    code, upload = recovery.create_backup(buyer, relay)
    assert code != old_code and upload['box'] != old_upload['box']
    buyer.context.close()
    print('PASS transfer receipt, historical ownership, inherited messages and successor backup', width)

    restart(fixture, portal, [], receipts, 'after closing the receiving browser')
    reconnect(seller, fixture, sender, post, authorities)
    response = seller.request.post(fixture.url + '/direct/backup', data=old_upload,
                                   headers={'Origin': fixture.url})
    assert response.status in (400, 403) and response.json() == {}
    response.dispose()
    assert_denied(seller, seller.evaluate(_PENDING, NAME))
    seller.context.close()
    outsider = fixture.participant(client, None, width)
    check_timeline(outsider, post, authorities)
    outsider.evaluate(recovery.succession.CHECK_RECEIPT, proof)
    assert_denied(outsider, outsider.evaluate(_PENDING, NAME))
    recovery.relay_storage(outsider, relay, upload, old_upload)
    outsider.context.close()
    print('PASS former-owner read and stale write denied, unrelated wallet denied', width)

    fresh = recovery.device(fixture, owner, relay, width)
    recovery.recover(fresh, recipient, {first_reader}, old_code, code, upload['box'], original)
    assert not relay.leak and relay.writes == 2
    assert not fixture.errors, fixture.errors
    if os.environ.get('CAW_PORTAL_SHOTS'):
        if fresh.locator('#dm-portable').evaluate('el=>el.open'):
            boards.activate(fresh, fresh.locator('#dm-portable summary'))
        fresh.locator('#dm-entries').evaluate('el=>el.scrollIntoView({block:"center",behavior:"instant"})')
        fresh.screenshot(path=Path(os.environ['CAW_PORTAL_SHOTS']) / f'persistent-recovery-{width}.png')
    fresh.context.close()
    print('PASS three local EVM and relay restarts, NFT transfer and distinct-device recovery', width)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--width', type=int, choices=[390, 1440], required=True)
    parser.add_argument('--separate-relay', action='store_true', required=True)
    args = parser.parse_args()
    if not all(os.environ.get(k) for k in ('CAW_TEST_RESTART', 'CAW_TEST_PORT', 'CAW_DM_HOME')):
        parser.error('Set CAW_TEST_RESTART, CAW_TEST_PORT and CAW_DM_HOME for an isolated fixture')
    if not Path(os.environ['CAW_TEST_RESTART']).is_file():
        parser.error('Missing CAW_TEST_RESTART script')
    fixture = recovery.succession.load_fixture()
    portal = fixture.url
    assert portal == 'http://127.0.0.1:' + os.environ['CAW_TEST_PORT']
    with fixture.client_origin(), sync_playwright() as pw:
        chromium = pw.chromium.launch()
        try:
            check(chromium, fixture, portal, args.width)
        finally:
            chromium.close()
