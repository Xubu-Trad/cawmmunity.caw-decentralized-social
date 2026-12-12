"""Fresh --portal runtime. Run with --separate-relay and optionally --archive for A → B → C."""
import importlib.util
import json
import os
from pathlib import Path
import re
import sys

from playwright.sync_api import expect, sync_playwright

from test_dm_history import _PENDING, assert_denied, connect, nonce, send, start, unlock
from test_dm_transfer import username_authority


def load_fixture():
    path = Path(__file__).with_name('test-social-browser.py')
    spec = importlib.util.spec_from_file_location('social_fixture', path)
    fixture = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(fixture)
    return fixture


def deposit(page):
    page.click('.wallet-jump')
    expect(page.locator('#name')).to_have_value('evergreen')
    page.select_option('#operation', 'deposit')
    page.fill('#argument', '10')
    for button, receipt in [('Approve exact amount', 'Approval mined.'), ('Sign action', 'Action mined.')]:
        page.click('#inspect-action')
        expect(page.locator('#terms')).to_contain_text('deposit as @evergreen · 10.0 CAW')
        expect(page.locator('#sign-action')).to_have_text(button)
        page.click('#sign-action')
        expect(page.locator('#action-receipt')).to_contain_text(receipt, timeout=65000)
    expect(page.locator('#balance')).to_have_text('99,990')
    page.click('#enter-feed')


def review_withdrawal(page):
    page.fill('#name', 'evergreen')
    page.select_option('#operation', 'withdraw')
    page.fill('#argument', '10')
    page.click('#inspect-action')


def withdraw_inherited_credit(buyer, recipient):
    # The buyer needed no funding for the inbox. Fund only now, then measure
    # the withdrawal separately from the test faucet at both canonical blocks.
    buyer.click('.wallet-jump')
    buyer.click('#fund')
    expect(buyer.locator('#balance')).to_have_text('1,100,000')
    assert int(nonce(buyer), 16) == 0
    review_withdrawal(buyer)
    expect(buyer.locator('#terms')).to_contain_text('withdraw as @evergreen · 10.0 CAW')
    expect(buyer.locator('#terms')).to_contain_text('recipient ' + recipient)
    expect(buyer.locator('#sign-action')).to_have_text('Sign action')
    buyer.click('#sign-action')
    receipt = buyer.locator('#action-receipt')
    expect(receipt).to_contain_text('Action mined.', timeout=65000)
    expect(buyer.locator('#balance')).to_have_text('1,100,010')
    assert int(nonce(buyer), 16) == 1
    tx = re.search(r'0x[0-9a-fA-F]{64}', receipt.inner_text())
    assert tx
    assert buyer.evaluate("""async ({hash,recipient})=>{
      const {Interface,id,getAddress,parseEther}=await import('/ethers.mjs');
      const {token,actions}=await (await fetch('/config')).json();
      const rpc=(method,params)=>window.fixtureRpc({method,params});
      const rc=await rpc('eth_getTransactionReceipt',[hash]);
      const block=await rpc('eth_getBlockByNumber',[rc.blockNumber,false]);
      const abi=new Interface(['function balanceOf(address) view returns(uint256)',
                               'function credits(uint256) view returns(uint256)']);
      async function amount(anchor,to,method,arg){
        const data=abi.encodeFunctionData(method,[arg]);
        const raw=await rpc('eth_call',[{to,data},{blockHash:anchor,requireCanonical:true}]);
        return abi.decodeFunctionResult(method,raw)[0];
      }
      const balance=anchor=>amount(anchor,token,'balanceOf',recipient);
      const credit=anchor=>amount(anchor,actions.vault,'credits',id('evergreen'));
      return rc.status==='0x1' && rc.blockHash===block.hash && rc.transactionHash===hash &&
        getAddress(rc.from)===recipient && getAddress(rc.to)===getAddress(actions.vault) &&
        (await balance(block.hash))-(await balance(block.parentHash))===parseEther('10') &&
        (await credit(block.parentHash))===parseEther('10') && (await credit(block.hash))===0n;
    }""", {'hash': tx.group(), 'recipient': recipient})
    print('PASS buyer withdrew inherited 10 CAW in one transaction, wallet gained exactly 10 CAW and NFT credit is zero')


def wallet_shot(page, stage, focus):
    # Hide the invitation code on all review artifacts, even on the disposable chain.
    original = page.viewport_size
    for width in (320, 390, 768, 1024, 1440):
        page.set_viewport_size({'width': width, 'height': 844 if width < 400 else 900})
        page.locator(focus).evaluate("node => node.scrollIntoView({block:'center'})")
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), (stage, width)
        if width in (390, 1440) and os.environ.get('CAW_PORTAL_SHOTS'):
            page.screenshot(path=Path(os.environ['CAW_PORTAL_SHOTS']) / f'{stage}-{width}.png',
                            mask=[page.locator('#invite-code, #handoff-code')], mask_color='#08180f')
    page.set_viewport_size(original)


def confirm_delivery(buyer, seller, fixture, code, parcel, seller_nonce):
    expect(buyer.locator('#confirm-history')).to_be_visible()
    with buyer.expect_request('**/direct/confirm', timeout=45000) as request:
        buyer.click('#confirm-history')
    expect(buyer.locator('#confirmation-status')).to_contain_text('Confirmed 2 messages', timeout=45000)
    confirmation = request.value.post_data_json
    assert set(confirmation) == {'code', 'signature'} and confirmation['code'] == code
    assert re.fullmatch(r'0x[0-9a-fA-F]{130}', confirmation['signature'])
    assert int(nonce(buyer), 16) == 0
    buyer.locator('#confirmation-status').evaluate("node => node.scrollIntoView({block:'center'})")
    fixture.layout(buyer, 'confirmed')

    # The sender verifies the confirmation after reload, with no active chat
    # and no new request to the former inbox.
    sender_reads = []
    def watch(request):
        if request.url.endswith('/direct/history'):
            sender_reads.append(request.method)
    seller.on('request', watch)
    try:
        seller.reload()
        seller.click('#connect')
        expect(seller.locator('#account')).to_contain_text(parcel['invite']['before']['owner'])
        seller.click('#check-confirmation')
        expect(seller.locator('#confirmation-result')).to_contain_text('Recipient confirmed 2 messages', timeout=45000)
        assert seller.evaluate("""async ({parcel,signature})=>{
          const {verifyConfirmation}=await import('/succession-confirm.mjs');
          const cfg=await (await fetch('/config')).json();
          if(await verifyConfirmation(cfg,parcel,signature)===false)return false;
          try{
            return (await verifyConfirmation(cfg,{...parcel,hash:'0x'+'f'.repeat(64)},signature))===false;
          }catch{return true;}
        }""", {'parcel': parcel, 'signature': confirmation['signature']})
        wallet_shot(seller, 'attested', '#confirmation-result')
        assert int(nonce(seller), 16) == seller_nonce
        assert not sender_reads
    finally:
        seller.remove_listener('request', watch)
    assert_denied(seller, seller.evaluate(_PENDING, 'evergreen'))
    print('PASS recipient signed for two messages, sender verified after reload, other transaction rejected, no mailbox access or new transaction')


# Independent read-only checks against the mined transaction and both sides of
# its block. The transfer itself must come from the application's wallet flow.
CHECK_RECEIPT = """async ({hash,from,to,credit='10',balance='99990'})=>{
  const {Interface,id,getAddress,parseEther}=await import('/ethers.mjs');
  const {registry,actions,token}=await (await fetch('/config')).json();
  const rpc=(method,params)=>window.fixtureRpc({method,params});
  const rc=await rpc('eth_getTransactionReceipt',[hash]);
  const tx=await rpc('eth_getTransactionByHash',[hash]);
  const block=await rpc('eth_getBlockByNumber',[rc.blockNumber,false]);
  const tid=id('evergreen');
  const abi=new Interface([
    'function transferFrom(address,address,uint256)',
    'event Transfer(address indexed from,address indexed to,uint256 indexed tokenId)',
    'function balanceOf(address) view returns(uint256)',
    'function credits(uint256) view returns(uint256)'
  ]);
  const logs=rc.logs.filter(log=>getAddress(log.address)===registry &&
    log.topics[0]===abi.getEvent('Transfer').topicHash);
  const args=logs.length===1 && abi.parseLog(logs[0]).args;
  if(rc.status!=='0x1' || rc.transactionHash!==hash || rc.blockHash!==block.hash ||
     tx.hash!==hash || tx.blockHash!==block.hash || block.transactions[Number(tx.transactionIndex)]!==hash ||
     getAddress(tx.from)!==from || getAddress(tx.to)!==registry || tx.value!=='0x0' ||
     tx.input!==abi.encodeFunctionData('transferFrom',[from,to,tid]) ||
     !args || args.from!==from || args.to!==to || args.tokenId!==BigInt(tid))
    throw Error('Transfer, receipt and NFT event must agree');
  for(const [anchor,expected] of [[block.parentHash,0n],[block.hash,1n]]){
    async function amount(target,method,arg){
      const data=abi.encodeFunctionData(method,[arg]);
      const raw=await rpc('eth_call',[{to:target,data},{blockHash:anchor,requireCanonical:true}]);
      return abi.decodeFunctionResult(method,raw)[0];
    }
    if(await amount(registry,'balanceOf',to)!==expected ||
       await amount(registry,'balanceOf',from)!==1n-expected ||
       await amount(actions.vault,'credits',tid)!==parseEther(credit) ||
       await amount(token,'balanceOf',to)!==0n ||
       await amount(token,'balanceOf',from)!==parseEther(balance))
      throw Error('Wrong NFT ownership, vault credit or wallet balances');
  }
  return {hash,block:Number(block.number),anchor:block.hash,registry,tid,from,to};
}"""


def next_owner(browser, fixture, buyer, first_parcel, messages, original, data):
    from test_dm_archive import check_next_file, check_revoked, _reject_file, _without_relay
    last = fixture.participant(browser, None, 390)
    last.click('.wallet-jump')
    last.click('#connect')
    expect(last.locator('#account')).to_contain_text('0x')
    recipient = last.evaluate('window.testSigner.address')
    last.fill('#receive-name', 'evergreen')
    last.click('#make-invite')
    expect(last.locator('#invite-code')).to_have_value(re.compile('^0x[0-9a-fA-F]{64}$'))
    held = buyer.evaluate(_PENDING, 'evergreen')
    prior = int(nonce(buyer), 16)
    buyer.fill('#handoff-code', last.input_value('#invite-code'))
    buyer.click('#review-handoff')
    for term in [recipient, '2 messages', '2 → 3']:
        expect(buyer.locator('#handoff-review')).to_contain_text(term, timeout=45000)
    buyer.check('#handoff-consent')
    with buyer.expect_request('**/direct/deliver', timeout=65000) as sent:
        buyer.click('#send-name')
    expect(buyer.locator('#handoff-result')).to_contain_text('Transfer verified', timeout=45000)
    parcel = sent.value.post_data_json['parcel']
    assert parcel['hash'] != first_parcel['hash']
    assert parcel['invite']['before']['owner'] == first_parcel['invite']['to']
    assert parcel['invite']['vault'] != first_parcel['invite']['vault']
    assert [i['id'] for i in parcel['entries']] == [i['id'] for i in first_parcel['entries']]
    assert all(a['wrapped'] != b['wrapped'] for a,b in zip(parcel['entries'],first_parcel['entries']))
    assert username_authority(last,'evergreen') == {'owner': recipient, 'epoch': 3}
    assert int(nonce(buyer),16) == prior+1
    assert_denied(buyer, held)
    assert_denied(buyer, buyer.evaluate(_PENDING, 'evergreen'))
    receipt = last.evaluate(CHECK_RECEIPT, {
        'hash': parcel['hash'], 'from': first_parcel['invite']['to'], 'to': recipient,
        'credit': '0', 'balance': '1100010',
    })
    print('SECOND ' + json.dumps(receipt, separators=(',', ':')))
    buyer.click('#enter-feed')
    buyer.click('[data-tab="messages"]')
    if buyer.locator('#dm-saved').is_visible():
        buyer.click('#dm-saved')
    check_revoked(buyer, data)
    buyer.context.close()
    last.reload()
    expect(last.locator('#wallet-page')).to_be_visible()
    last.click('#connect')
    expect(last.locator('#account')).to_contain_text(recipient)
    last.click('#enter-feed')
    expect(last.locator('#active-user')).to_contain_text('@evergreen', timeout=30000)
    last.click('[data-tab="messages"]')
    last.click('#dm-saved')
    with _without_relay(last):
        _reject_file(last, data)
    recovered = []
    assert unlock(last, 2, recovered) == messages
    assert [item['archive'] for item in recovered] == [item['archive'] for item in original]
    expect(last.locator('#dm-status')).to_contain_text('NFT epoch 3')
    assert int(nonce(last),16) == 0
    last.locator('#dm-status').evaluate("node => node.scrollIntoView({block:'center'})")
    fixture.layout(last,'third-owner')
    check_next_file(last, messages, data)
    print('PASS third owner recovered both original ciphertexts with fresh envelopes after reload, both earlier owners and peer offline. Prior file refused.')


def check_flow(browser, fixture):
    seller = fixture.participant(browser, 'evergreen', 1440)
    peer = fixture.participant(browser, 'nightowl', 390)
    deposit(seller)
    for page in (seller, peer):
        page.click('[data-tab="messages"]')
    start(seller, peer)
    messages = ['Yes. The crows are flying over the rooftops.', 'Did the moon come up?']
    send(seller, peer, messages[1])
    send(peer, seller, messages[0])
    seller.click('#direct-end')
    expect(peer.locator('#direct-status')).to_contain_text('Chat ended')
    peer.context.close()
    original = []
    assert unlock(seller, 2, original) == messages
    seller.click('.wallet-jump')
    expect(seller.locator('#wallet-page')).to_be_visible()
    seller.evaluate('window.scrollTo(0,0)')
    fixture.layout(seller, 'workshop')
    before = username_authority(seller, 'evergreen')
    assert before == {'owner': seller.evaluate('window.testSigner.address'), 'epoch': 1}
    previous = int(nonce(seller), 16)
    print('PASS seller deposited 10 test CAW, both users sent DMs and the peer closed its browser')

    buyer = fixture.participant(browser, None, 390)
    buyer.click('.wallet-jump')
    buyer.click('#connect')
    expect(buyer.locator('#balance')).to_have_text('0')
    recipient = buyer.evaluate('window.testSigner.address')
    assert int(nonce(buyer), 16) == 0
    assert_denied(buyer, buyer.evaluate(_PENDING, 'evergreen'))
    buyer.fill('#receive-name', 'evergreen')
    buyer.click('#make-invite')
    expect(buyer.locator('#invite-code')).to_have_value(re.compile('^0x[0-9a-fA-F]{64}$'))
    code = buyer.input_value('#invite-code')
    seller.fill('#handoff-code', code)
    seller.click('#review-handoff')
    review = seller.locator('#handoff-review')
    for term in [recipient, '2 messages', '10 CAW']:
        expect(review).to_contain_text(term, timeout=35000)
    expect(seller.locator('#send-name')).to_be_disabled()
    wallet_shot(seller, 'handoff-review', '#handoff-review')
    assert int(nonce(seller), 16) == previous
    print('PASS unfunded buyer invited, seller reviewed recipient, nonzero NFT credit and both messages before consent')

    # Disconnect only the first encrypted delivery. The receipt must remain
    # recoverable after reload, with no second transfer or additional gas.
    held = seller.evaluate(_PENDING, 'evergreen')
    seller.route('**/direct/deliver', lambda route: route.abort(), times=1)
    seller.check('#handoff-consent')
    with seller.expect_request('**/direct/deliver', timeout=65000) as first:
        seller.click('#send-name')
    expect(seller.locator('#retry-handoff')).to_be_visible(timeout=65000)
    assert username_authority(buyer, 'evergreen') == {'owner':recipient, 'epoch':2}
    assert int(nonce(seller), 16) == previous + 1
    assert_denied(seller, held)
    assert_denied(seller, seller.evaluate(_PENDING, 'evergreen'))
    buyer.click('#enter-feed')
    expect(buyer.locator('#active-user')).to_contain_text('@evergreen', timeout=40000)
    buyer.click('[data-tab="messages"]')
    assert unlock(buyer, 0) == []
    print('PASS delivery interrupted after mining, old and fresh seller reads denied, buyer still locked')

    seller.reload()
    seller.click('#connect')
    expect(seller.locator('#account')).to_contain_text(before['owner'])
    with seller.expect_request('**/direct/deliver', timeout=45000) as retry:
        seller.click('#retry-handoff')
    result = seller.locator('#handoff-result')
    expect(result).to_contain_text('Transfer verified', timeout=45000)
    assert retry.value.post_data_json == first.value.post_data_json
    assert set(retry.value.post_data_json) == {'parcel'}
    parcel = retry.value.post_data_json['parcel']
    expect(result).to_contain_text(parcel['hash'])
    assert parcel['invite']['to'] == recipient and parcel['invite']['before']['owner'] == before['owner']
    assert len(parcel['entries']) == 2
    assert buyer.evaluate("""async ({parcel,code})=>{
      const {verifyParcel}=await import('/succession-protocol.mjs');
      const cfg=await (await fetch('/config')).json();
      return verifyParcel(cfg,parcel)===code;
    }""", {'parcel': parcel, 'code': code})
    receipt = buyer.evaluate(CHECK_RECEIPT, {'hash': parcel['hash'], 'from': before['owner'], 'to': recipient})
    print('TRANSFER ' + json.dumps(receipt, separators=(',', ':')))
    assert int(nonce(seller), 16) == previous + 1
    wallet_shot(seller, 'handoff-receipt', '#handoff-result')
    assert_denied(seller, seller.evaluate(_PENDING, 'evergreen'))
    seller.click('#check-confirmation')
    expect(seller.locator('#confirmation-result')).to_contain_text('Awaiting recipient')
    review_withdrawal(seller)
    expect(seller.locator('#action-status')).to_contain_text('Selected account does not own this username.')
    expect(seller.locator('#sign-action')).to_be_disabled()
    assert int(nonce(seller), 16) == previous + 1
    print('PASS former owner could not authorize withdrawal and submitted no withdrawal transaction')
    print('PASS retry after reload, one registry transfer, 10 CAW stayed with the NFT, wallet balances unchanged')

    recovered = []
    assert unlock(buyer, 2, recovered) == messages
    assert [item['archive'] for item in recovered] == [item['archive'] for item in original]
    expect(buyer.locator('#dm-status')).to_contain_text('NFT epoch 2')
    confirm_delivery(buyer, seller, fixture, code, parcel, previous + 1)
    if '--archive' in sys.argv:
        from test_dm_archive import check_archive
        data = check_archive(buyer, seller, messages, fixture)
    seller.context.close()
    buyer.reload()
    expect(buyer.locator('#dm-entries')).to_be_empty()
    connect(buyer, 'evergreen')
    assert unlock(buyer, 2) == messages
    assert int(nonce(buyer), 16) == 0
    buyer.evaluate('window.scrollTo(0,0)')
    fixture.layout(buyer, 'handoff-history')
    assert not fixture.errors, fixture.errors
    print('PASS buyer read unchanged history and recovered it again after reload with both other browsers offline')
    withdraw_inherited_credit(buyer, recipient)
    if '--archive' in sys.argv:
        next_owner(browser, fixture, buyer, parcel, messages, original, data)
    assert not fixture.errors, fixture.errors


if __name__ == '__main__':
    if '--separate-relay' not in sys.argv:
        raise SystemExit('Run on a fresh disposable --portal with --separate-relay')
    fixture = load_fixture()
    with fixture.client_origin(), sync_playwright() as pw:
        browser = pw.chromium.launch()
        try:
            check_flow(browser, fixture)
        finally:
            browser.close()
