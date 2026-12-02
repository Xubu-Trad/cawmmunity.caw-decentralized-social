"""Compare rendered reCAW payouts with token balance changes on each branch."""
import json
import sys
import urllib.request
from playwright.sync_api import expect, sync_playwright

cfg = json.load(sys.stdin)


def rpc(method, params):
    body = json.dumps(dict(jsonrpc='2.0', id=1, method=method, params=params)).encode()
    req = urllib.request.Request(cfg['endpoint'], body, {'Content-Type': 'application/json'})
    reply = json.load(urllib.request.urlopen(req, timeout=10))
    assert 'error' not in reply, reply
    return reply['result']


def receipt(tx):
    r = rpc('eth_getTransactionReceipt', [tx])
    assert r and r['status'] == '0x1', r
    return r


def balances(height):
    def balance(address):
        data = '0x70a08231' + address[2:].lower().zfill(64)
        return int(rpc('eth_call', [dict(to=cfg['token'], data=data), hex(height)]), 16)
    return [balance(cfg[k]) for k in ('payer', 'author', 'first', 'second')]


def check_delta(height, expected):
    block = rpc('eth_getBlockByNumber', [hex(height), False])
    assert block['transactions'] == [cfg['hash']], block
    delta = [a-b for a, b in zip(balances(height), balances(height-1))]
    assert delta == [x * 10**18 for x in expected], delta


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page()
    page.goto(cfg['url'])
    page.get_by_label('Your registered username').fill('reader01')
    page.get_by_role('button', name='Watch feed').click()
    card = page.locator('article').filter(has_text=cfg['hash'])

    def paid(first, second):
        expect(card.locator('h2')).to_have_text('hunter01 reCAWed reader01', timeout=30000)
        expect(card.locator('blockquote')).to_have_text('original survives the reCAW rollback')
        expect(card).to_contain_text('Original author · 2000.0 CAW · '+cfg['author'])
        expect(card).to_contain_text(f'{first}.0 CAW · '+cfg['first'])
        expect(card).to_contain_text(f'{second}.0 CAW · '+cfg['second'])

    def watch(context, username):
        view = context.new_page()
        view.goto(cfg['url'])
        view.get_by_label('Your registered username').fill(username)
        view.get_by_role('button', name='Watch feed').click()
        return view

    original_view = watch(browser, 'hunter01')
    original_card = original_view.locator('article').filter(has_text=cfg['original'])
    expect(original_card.locator('blockquote')).to_have_text('original survives the reCAW rollback', timeout=30000)
    original_height = int(receipt(cfg['original'])['blockNumber'], 16)
    baseline = balances(original_height - 1)
    original = receipt(cfg['hash'])
    height = int(original['blockNumber'], 16)
    paid(500, 1500)
    check_delta(height, [-4000, 2000, 500, 1500])
    before_action = balances(height-1)
    assert rpc('evm_revert', [cfg['parent']])
    empty_parent = rpc('evm_snapshot', [])
    for _ in range(3):
        rpc('evm_mine', [])
    absent_block = rpc('eth_getBlockByNumber', [hex(height), False])
    assert absent_block['transactions'] == [] and absent_block['hash'] != original['blockHash']
    assert balances(height) == before_action
    assert rpc('eth_getTransactionReceipt', [cfg['hash']]) is None
    assert receipt(cfg['original'])['blockHash'] == cfg['originalBlock']
    expect(card).to_contain_text('No current payout verified.', timeout=30000)
    expect(card).not_to_contain_text('CAW ·')
    # Rebuild again at the same height with changed stake before the signed reCAW.
    assert rpc('evm_revert', [empty_parent])
    rpc('evm_setAutomine', [False])
    try:
        non = int(rpc('eth_getTransactionCount', [cfg['first'], 'latest']),16)
        setup = []
        for i,(field,to) in enumerate([('approve','token'),('stake','pool')]):
            setup.append(rpc('eth_sendTransaction', [dict(to=cfg[to], data=cfg[field], gas='0x90000',
                nonce=hex(non+i), **{'from':cfg['first']})]))
            rpc('evm_mine', [])
        for tx in setup:
            receipt(tx)
        assert rpc('eth_sendRawTransaction', [cfg['raw']]) == cfg['hash']
        rpc('evm_mine', [])
    finally:
        rpc('evm_setAutomine', [True])
    replacement = receipt(cfg['hash'])
    assert replacement['blockNumber'] == original['blockNumber']
    assert replacement['blockHash'] != original['blockHash']
    assert receipt(cfg['original'])['blockHash'] == cfg['originalBlock']
    paid(1000, 1000)
    expect(card).to_contain_text('Re-mined in a different block')
    expect(card).not_to_contain_text('1500.0 CAW')
    check_delta(height, [-4000, 2000, 1000, 1000])
    print(f"PASS reCAW {cfg['hash']} at {height}: {original['blockHash']} -> {replacement['blockHash']}; original post {cfg['original']} remained canonical", flush=True)
    # Replace both publication blocks at their original heights with empty blocks.
    assert rpc('evm_revert', [cfg['beforeOriginal']])
    assert int(rpc('eth_blockNumber', []), 16) == original_height - 1
    for _ in range(height - original_height + 1):
        rpc('evm_mine', [])
    for number, prior_hash in [(original_height, cfg['originalBlock']), (height, replacement['blockHash'])]:
        block = rpc('eth_getBlockByNumber', [hex(number), False])
        assert block['hash'] != prior_hash and block['transactions'] == [], block
    for tx in [cfg['original'], cfg['hash']]:
        assert rpc('eth_getTransactionReceipt', [tx]) is None
    assert balances(height) == baseline
    for missing in [original_card, card]:
        expect(missing).to_contain_text('No current payout verified.', timeout=30000)
        expect(missing.locator('blockquote')).to_have_count(0)
        expect(missing).not_to_contain_text('CAW ·')
    # A new browser session has no in-memory history of the removed transactions.
    fresh = browser.new_context()
    for username, tx in [('hunter01', cfg['original']), ('reader01', cfg['hash'])]:
        view = watch(fresh, username)
        expect(view.locator('#status')).to_contain_text('verified · 0 unresolved', timeout=30000)
        expect(view.locator('article').filter(has_text=tx)).to_have_count(0)
        expect(view.locator('article').first).to_be_visible()
    fresh.close()
    print('PASS both receipts absent, balances restored, both remembered cards unresolved, fresh feeds omit both', flush=True)
    browser.close()
