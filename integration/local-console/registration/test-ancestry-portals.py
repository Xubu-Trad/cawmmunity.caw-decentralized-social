import json
import sys
import urllib.request
from playwright.sync_api import expect, sync_playwright

cfg = json.loads(input())
src, selected = cfg['first'], cfg['selected']

def rpc(node, method, params):
    body = json.dumps(dict(jsonrpc='2.0', id=1, method=method, params=params)).encode()
    request = urllib.request.Request(node['endpoint'], body, {'Content-Type': 'application/json'})
    result = json.load(urllib.request.urlopen(request, timeout=10))
    assert 'error' not in result, result
    return result['result']

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    def watch(url):
        page = browser.new_page()
        page.goto(url)
        page.get_by_label('Your registered username').fill('reader01')
        page.get_by_role('button', name='Watch feed').click()
        return page

    def paid(page, node):
        card = page.locator('article').filter(has_text=node['hash'])
        expect(card.locator('blockquote')).to_have_text('original survives the reCAW rollback', timeout=60000)
        expect(card).to_contain_text('Original author · 2000.0 CAW · ' + node['author'])
        expect(card).to_contain_text('500.0 CAW ·')
        expect(card).to_contain_text('1500.0 CAW ·')

    paid(watch(src['url']), src)
    page = watch(cfg['url'])
    paid(page, selected)
    # Re-submit the actual call after the first action consumed its allowance.
    tx = rpc(selected, 'eth_getTransactionByHash', [selected['hash']])
    failed_hash = rpc(selected, 'eth_sendTransaction', [{
        'from': tx['from'], 'to': tx['to'], 'data': tx['input'], 'gas': tx['gas']
    }])
    failed = rpc(selected, 'eth_getTransactionReceipt', [failed_hash])
    assert failed['status'] == '0x0' and failed['logs'] == [], failed
    head = failed['blockHash']
    expect(page.locator('#status')).to_contain_text(head, timeout=60000)
    expect(page.locator('#items article').filter(has_text=failed_hash)).to_have_count(0)
    paid(page, selected)
    print('PASS mined failed reCAW has zero logs and no card at ' + failed_hash, flush=True)

    # Negative control: a node retains the successful event data but reports failure.
    print('FAILED_RECEIPT', flush=True)
    assert input() == 'ready'
    for view in (page, watch(cfg['url'])):
        expect(view.locator('#status')).to_contain_text('Failed transaction receipt cannot contain payout or activity logs.', timeout=60000)
        expect(view.locator('#items article')).to_have_count(0)
        expect(view.locator('#items')).not_to_contain_text('CAW ·')
    print('RESTORE', flush=True)
    assert input() == 'ready'
    paid(page, selected)
    print('PASS failed receipt with retained logs clears the open feed and the fresh feed; valid payouts recover', flush=True)
    print('MIX', flush=True)
    assert input() == 'ready'
    for view in (page, watch(cfg['url'])):
        expect(view.locator('#status')).to_contain_text('Original publication belongs to a different branch.', timeout=60000)
        expect(view.locator('#items article')).to_have_count(0)
        expect(view.locator('#items')).not_to_contain_text('CAW ·')
    print('RESTORE', flush=True)
    assert input() == 'ready'
    paid(page, selected)
    assert rpc(selected,'evm_revert',[selected['beforeOriginal']])
    for _ in range(selected['height'] - selected['originalHeight'] + 1):
        rpc(selected,'evm_mine',[])
    for tx in (selected['original'], selected['hash']):
        assert rpc(selected,'eth_getTransactionReceipt',[tx]) is None
    card = page.locator('article').filter(has_text=selected['hash'])
    expect(card).to_contain_text('No current payout verified.', timeout=60000)
    expect(card.locator('blockquote')).to_have_count(0)
    expect(card).not_to_contain_text('CAW ·')
    fresh = watch(cfg['url'])
    expect(fresh.locator('#status')).to_contain_text('verified · 0 unresolved', timeout=60000)
    expect(fresh.locator('article').filter(has_text=selected['hash'])).to_have_count(0)
    assert rpc(src,'eth_getTransactionReceipt',[src['original']])['blockHash'] == src['originalBlock']
    print('PASS two portals, foreign original rejected in warm and fresh browsers, recovery and replacement verified', flush=True)
    print(json.dumps({'original': selected['original'], 'height': selected['originalHeight'],
                      'sourceBlock': src['originalBlock'], 'selectedBlock': selected['originalBlock'],
                      'selectedRecaw': selected['hash']}), flush=True)
    browser.close()
