"""Run python3 test-funded-browser.py --separate-relay on Linux with Anvil on PATH.

Each width gets a fresh disposable chain and three isolated Chromium profiles.
Only the UI initiates transactions. The separate RPC assertions below are reads.
"""
import argparse
from contextlib import contextmanager
import importlib.util
import os
from pathlib import Path
import re
import subprocess
import tempfile
import time

from playwright.sync_api import expect, sync_playwright
from test_dm_history import nonce
from test_dm_transfer import username_authority

HERE = Path(__file__).resolve().parent
HASH = re.compile(r'0x[0-9a-fA-F]{64}')
AUTHOR, PEER = 'evergreen', 'nightowl'


@contextmanager
def fresh_chain():
    """The existing social fixture reads its relay port at import time."""
    with tempfile.TemporaryDirectory() as home, tempfile.TemporaryFile() as log:
        env = {k: v for k, v in os.environ.items() if not k.startswith('CAW_')}
        env['CAW_DM_HOME'] = home
        child = subprocess.Popen(
            ['node', 'test-caw-runtime.mjs', '--portal', '--funded', '--ephemeral-port'],
            cwd=HERE, stdout=log, stderr=subprocess.STDOUT, env=env)
        old = os.environ.get('CAW_TEST_PORT')
        try:
            deadline = time.monotonic() + 180
            while time.monotonic() < deadline:
                output = os.pread(log.fileno(), 256 * 1024, 0).decode(errors='replace')
                match = re.search(r'^Registration portal: http://127\.0\.0\.1:(\d+)\s*$', output, re.M)
                if child.poll() is not None:
                    raise RuntimeError('Portal failed: ' + output[-1600:])
                if match:
                    break
                time.sleep(.2)
            else:
                raise TimeoutError('Portal startup exceeded 180 seconds')
            os.environ['CAW_TEST_PORT'] = match[1]
            spec = importlib.util.spec_from_file_location('social_fixture', HERE / 'test-social-browser.py')
            fixture = importlib.util.module_from_spec(spec)
            spec.loader.exec_module(fixture)
            assert fixture.config['actions']['funded'] and not fixture.config['readOnly']
            assert fixture.rpc({'method': 'eth_chainId', 'params': []}) == '0x539'
            assert fixture.rpc({'method': 'eth_getBlockByNumber', 'params': ['0x0', False]})['hash'] == fixture.config['genesis']
            with fixture.client_origin():
                yield fixture
            assert not fixture.errors, fixture.errors
        finally:
            if old is not None:
                os.environ['CAW_TEST_PORT'] = old
            else:
                os.environ.pop('CAW_TEST_PORT', None)
            child.terminate()
            child.wait(timeout=15)


class Profiles:
    def __init__(self, browser, width):
        self.browser = browser
        self.width = width

    def new_page(self, *, viewport):
        touch = self.width == 390
        return self.browser.new_page(viewport={**viewport, 'height': 844 if touch else 900},
                                     reduced_motion='reduce', is_mobile=touch, has_touch=touch)


def activate(page, target):
    if isinstance(target, str):
        target = page.locator(target)
    if page.viewport_size['width'] == 390:
        target.tap()
    else:
        target.click()


def fits(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), page.url
    if page.viewport_size['width'] == 390:
        assert page.evaluate('navigator.maxTouchPoints > 0')


def capture(page, label, selector):
    if target := os.environ.get('CAW_PORTAL_SHOTS'):
        page.locator(selector).evaluate("node => node.scrollIntoView({block:'center'})")
        page.screenshot(path=Path(target) / f"funded-{label}-{page.viewport_size['width']}.png",
                        mask=[page.locator('#invite-code, #handoff-code')], mask_color='#08180f')


def wallet(page, name):
    if page.locator('#wallet-page').is_hidden():
        activate(page, '.wallet-jump')
    expect(page.locator('#wallet-page')).to_be_visible()
    page.fill('#name', name)


def proof(page, op):
    panel = page.locator('#account-change')
    expect(panel).to_have_attribute('data-state', re.compile('verified|failed'), timeout=50000)
    assert panel.get_attribute('data-state') == 'verified', panel.text_content()
    assert 'Verified local change · ' + op + ' ·' in panel.text_content(), panel.text_content()
    assert 'No Sepolia finality' in panel.text_content()
    assert panel.locator('tr[data-field]').count() >= 4
    if op in ('follow', 'like', 'reCAW'):
        author = panel.locator('[data-name="evergreen"]')
        assert author.locator('[data-field=direct] td').last.text_content() == {
            'follow': '+24000', 'like': '+1600', 'reCAW': '+2000'}[op]
        assert author.locator('[data-field=rewards] td').last.text_content().startswith('+')
    print('PASS browser account proofs', op, flush=True)
    return panel


def wallet_action(page, op, amount):
    page.select_option('#operation', op)
    page.fill('#argument', str(amount))
    stages = [('Sign action', 'Action mined.')]
    if op == 'deposit':
        stages.insert(0, ('Approve exact amount', 'Approval mined.'))
    for label, evidence in stages:
        prior = int(nonce(page), 16)
        activate(page, '#inspect-action')
        expect(page.locator('#sign-action')).to_have_text(label)
        expect(page.locator('#sign-action')).to_be_enabled()
        fits(page)
        activate(page, '#sign-action')
        expect(page.locator('#action-receipt')).to_contain_text(evidence, timeout=65000)
        expect(page.locator('#inspect-action')).to_be_enabled()
        assert int(nonce(page), 16) == prior + 1
        assert HASH.search(page.locator('#action-receipt').inner_text())
    proof(page, op)


def amount_pattern(amount):
    return re.compile(r'(?<![0-9,])(?:' + str(amount) + '|' + f'{amount:,}' + r')(?:\.0+)?(?![0-9,.])')


def account(page, credit, stake, direct, rewards, personal):
    activate(page, '#funded-refresh')
    for field, value in [('credit', credit), ('stake', stake), ('direct', direct), ('rewards', rewards)]:
        expect(page.locator('#funded-' + field)).to_contain_text(amount_pattern(value))
    expect(page.locator('#balance')).to_have_text(f'{personal:,}')
    fits(page)


def pay(page, fee):
    prior = int(nonce(page), 16)
    expect(page.locator('#confirm-send')).to_contain_text('Sign &')
    expect(page.locator('#review-data')).to_contain_text('NFT credit')
    expect(page.locator('#review-data')).to_contain_text(f'{fee:,} test CAW')
    fits(page)
    activate(page, '#confirm-send')
    expect(page.locator('#confirm')).to_be_hidden(timeout=65000)
    expect(page.locator('#feedback')).to_contain_text(f'{fee:,} CAW paid')
    proof(page, {5000:'publish', 30000:'follow', 2000:'like', 4000:'reCAW'}[fee])
    assert int(nonce(page), 16) == prior + 1, 'Paid social actions must use NFT credit without another approval'


def post(page, body):
    page.fill('#body', body)
    activate(page, '#publish')
    pay(page, 5000)
    item = page.locator('#timeline article').filter(has_text=body).first
    expect(item).to_be_visible(timeout=45000)
    tx = item.get_attribute('data-hash')
    assert HASH.fullmatch(tx)
    return tx


# Query the contracts directly, independently of the feed reader and the UI.
# Compare both sides of the handoff at the canonical parent/receipt block hashes.
READ = r"""async ({accounts, hash, original}) => {
    const cfg=await (await fetch('/config')).json();
    const rpc=(method,params)=>window.fixtureRpc({method,params});
    const {Interface,id,formatEther,getAddress}=await import('/ethers.mjs');
    const ledger=cfg.actions.funded;
    const abi=new Interface([
      'function credit(uint256) view returns(uint256)',
      'function stake(uint256) view returns(uint256)',
      'function directEarned(uint256) view returns(uint256)',
      'function stakingEarned(uint256) view returns(uint256)',
      'function totalCredit() view returns(uint256)',
      'function totalStake() view returns(uint256)',
      'function balanceOf(address) view returns(uint256)',
      'function allowance(address,address) view returns(uint256)',
      'function authority(uint256) view returns(address,uint256)',
      'function authors(bytes32) view returns(uint256,address,uint256)',
      'event Publish(bytes32 indexed post,uint256 indexed account,address indexed writer,uint256 epoch,string body)'
    ]);
    const head=await rpc('eth_getBlockByNumber',['latest',false]);
    const anchor={blockHash:hash || head.hash,requireCanonical:true};
    const call=async (to,method,...args)=>{
      const data=abi.encodeFunctionData(method,args);
      const raw=await rpc('eth_call',[{to,data},anchor]);
      return abi.decodeFunctionResult(method,raw);
    };
    const qty=async (...args)=>formatEther((await call(...args))[0]);
    const wallets=await Promise.all(accounts.map(a=>qty(cfg.token,'balanceOf',a)));
    const allowances=await Promise.all(accounts.map(a=>qty(cfg.token,'allowance',a,ledger)));
    const names={};
    for(const name of ['evergreen','nightowl','reader01','hunter01']){
      names[name]=await Promise.all(['credit','stake'].map(method=>qty(ledger,method,id(name))));
    }
    const authority=await call(cfg.registry,'authority',id('evergreen'));
    const vault=await qty(cfg.token,'balanceOf',ledger);
    const credit=await qty(ledger,'totalCredit'), stake=await qty(ledger,'totalStake');
    const rc=await rpc('eth_getTransactionReceipt',[original]);
    const pubs=rc.logs.filter(l=>getAddress(l.address)===getAddress(ledger) && l.topics[0]===abi.getEvent('Publish').topicHash);
    if (rc.status!=='0x1' || pubs.length!==1) throw Error('Missing publication receipt');
    const [name,writer,epoch]=await call(ledger,'authors',abi.parseLog(pubs[0]).args.post);
    if(name!==BigInt(id('evergreen')) || writer!==accounts[0] || epoch!==1n) throw Error('Original author changed');
    const earnings=await Promise.all(['directEarned','stakingEarned'].map(method=>qty(ledger,method,id('evergreen'))));
    return {earnings,wallets,allowances,names,credit,stake,vault,owner:authority[0],epoch:Number(authority[1])};
}"""


def check_balances(page, accounts, original, *, epoch, author, stake, peer, seed, buyer=1100000, block=None):
    result = page.evaluate(READ, {'accounts': accounts, 'hash': block, 'original': original})
    def units(n):
        return str(n) + '.0'
    credit = author + peer + seed
    expected = {
        'earnings': list(map(units, [24000, 5500] if peer == 25000 else [27600, 6700])),
        'wallets': list(map(units, [20000, 40000, buyer])),
        'allowances': ['0.0'] * 3,
        'names': {AUTHOR: [units(author), units(stake)], PEER: [units(peer), '0.0'],
                  'reader01': [units(seed), '100.0'], 'hunter01': ['0.0', '0.0']},
        'credit': units(credit), 'stake': units(stake + 100), 'vault': units(credit + stake + 100),
        'owner': accounts[0 if epoch == 1 else 2], 'epoch': epoch
    }
    assert result == expected, (result, expected)
    print('PASS reconciled', result['vault'], 'CAW against four names. @evergreen epoch', epoch,
          'credit', author, 'stake', stake, flush=True)


def handoff(seller, buyer, recipient):
    prior = int(nonce(seller), 16)
    buyer.fill('#receive-name', AUTHOR)
    activate(buyer, '#make-invite')
    expect(buyer.locator('#invite-code')).to_have_value(HASH)
    seller.fill('#handoff-code', buyer.input_value('#invite-code'))
    activate(seller, '#review-handoff')
    review = seller.locator('#handoff-review')
    for detail in [recipient, '1 → 2', amount_pattern(104400), amount_pattern(100)]:
        expect(review).to_contain_text(detail, timeout=45000)
    expect(seller.locator('#send-name')).to_be_disabled()
    fits(seller)
    capture(seller, 'handoff', '#handoff-review')
    activate(seller, '#handoff-consent')
    with seller.expect_request('**/direct/deliver', timeout=65000) as sent:
        activate(seller, '#send-name')
    expect(seller.locator('#handoff-result')).to_contain_text('Transfer verified', timeout=45000)
    panel = proof(seller, 'transfer')
    activate(seller, panel.locator('summary'))
    expect(panel).to_contain_text(recipient)
    for key, value in [('credit','104400'),('stake','100'),('direct','24000'),('rewards','5500')]:
        assert panel.locator('[data-field='+key+'] td').all_text_contents() == [value, value, '0']
    fits(seller)
    capture(seller, 'account-proof', '#account-change')
    tx = sent.value.post_data_json['parcel']['hash']
    assert HASH.fullmatch(tx)
    assert int(nonce(seller), 16) == prior + 1
    assert username_authority(buyer, AUTHOR) == {'owner': recipient, 'epoch': 2}
    print('PASS application transfer', tx, flush=True)
    return tx


def old_owner_denied(page):
    prior = nonce(page)
    wallet(page, AUTHOR)
    activate(page, '#funded-refresh')
    expect(page.locator('#funded-owner')).to_contain_text('Owned by another wallet')
    expect(page.locator('#funded-controls')).to_be_hidden()
    expect(page.locator('#balance')).to_have_text('20,000')
    page.select_option('#operation', 'withdraw')
    page.fill('#argument', '1')
    activate(page, '#inspect-action')
    expect(page.locator('#action-status')).to_contain_text(re.compile('not own|only the current owner', re.I))
    expect(page.locator('#sign-action')).to_be_disabled()
    # Check the contract's rejection for the former owner at both epochs.
    assert page.evaluate(r"""async name=>{
      const {Interface,id,ZeroHash,parseEther}=await import('/ethers.mjs');
      const {actions}=await (await fetch('/config')).json();
      const from=window.testSigner.address;
      const abi=new Interface(['function execute((uint8,uint256,uint256,uint256,bytes32,uint256,string))']);
      for(const epoch of [1,2]){
        const data=abi.encodeFunctionData('execute',[[1,id(name),epoch,parseEther('1'),ZeroHash,0,'']]);
        try{
          await window.fixtureRpc({method:'eth_call',params:[{from,to:actions.funded,data},'latest']});
          throw Error('Former owner withdrawal unexpectedly authorized');
        }catch(error){ if(!String(error).includes('OWNER_EPOCH')) throw error; }
      }
      return true;
    }""", AUTHOR)
    assert nonce(page) == prior
    print('PASS former owner denied in wallet and by contract at both epochs', flush=True)


def flow(browser, fixture, width):
    profiles = Profiles(browser, width)
    seller = fixture.participant(profiles, AUTHOR, width)
    proof(seller, 'register')
    wallet(seller, AUTHOR)
    wallet_action(seller, 'deposit', 80000)
    wallet_action(seller, 'stake', 100)
    account(seller, 79900, 100, 0, 0, 20000)
    activate(seller, '#enter-feed')
    original = post(seller, 'A crow left a feather at the workshop.')
    wallet(seller, AUTHOR)
    account(seller, 74900, 100, 0, 0, 20000)

    peer = fixture.participant(profiles, PEER, width)
    proof(peer, 'register')
    wallet(peer, PEER)
    wallet_action(peer, 'deposit', 60000)
    account(peer, 60000, 0, 0, 0, 40000)
    activate(peer, '#enter-feed')
    entry = peer.locator('article[data-hash="' + original + '"]')
    activate(peer, entry.locator('.person'))
    expect(peer.locator('.bio')).to_contain_text('@' + AUTHOR)
    activate(peer, '[data-op=follow]')
    pay(peer, 30000)
    expect(peer.locator('.bio')).to_contain_text('Following', timeout=45000)
    fixture.visit(peer, 'following')
    activate(peer, entry.locator('[data-op=reply]'))
    expect(peer.locator('#reply-to')).to_contain_text(AUTHOR)
    post(peer, 'I saw two more across the bridge.')
    wallet(peer, PEER)
    account(peer, 25000, 0, 0, 0, 40000)
    account(seller, 104400, 100, 24000, 5500, 20000)

    buyer = fixture.participant(profiles, None, width)
    wallet(buyer, AUTHOR)
    activate(buyer, '#connect')
    expect(buyer.locator('#balance')).to_have_text('0')
    activate(buyer, '#fund')
    expect(buyer.locator('#balance')).to_have_text('1,100,000')
    accounts = [p.evaluate('window.testSigner.address') for p in [seller, peer, buyer]]
    assert len(set(accounts)) == 3
    before = {'author':104400, 'peer':25000, 'stake':100, 'seed':15500}
    tx = handoff(seller, buyer, accounts[2])
    rc = fixture.rpc({'method':'eth_getTransactionReceipt','params':[tx]})
    block = fixture.rpc({'method':'eth_getBlockByNumber','params':[rc['blockNumber'],False]})
    assert rc['status'] == '0x1' and block['hash'] == rc['blockHash']
    assert block['transactions'] == [tx] and rc['to'].lower() == fixture.config['registry'].lower()
    check_balances(buyer, accounts, original, epoch=1, block=block['parentHash'], **before)
    check_balances(buyer, accounts, original, epoch=2, block=block['hash'], **before)
    old_owner_denied(seller)
    account(buyer, 104400, 100, 24000, 5500, 1100000)

    activate(peer, '#enter-feed')
    fixture.visit(peer, 'following')
    expect(peer.locator('#sync-state')).to_contain_text('block ' + str(int(rc['blockNumber'],16)), timeout=45000)
    activate(peer, entry.locator('[data-op=like]'))
    pay(peer, 2000)
    expect(entry).to_contain_text('Liked', timeout=45000)
    activate(peer, entry.locator('[data-op=recaw]'))
    pay(peer, 4000)
    expect(entry).to_contain_text('reCAW 1', timeout=45000)
    wallet(peer, PEER)
    account(peer, 19000, 0, 0, 0, 40000)
    account(buyer, 109200, 100, 27600, 6700, 1100000)
    capture(buyer, 'wallet', '#funded')
    check_balances(buyer, accounts, original, epoch=2, author=109200, stake=100, peer=19000, seed=16700)
    print('PASS like and reCAW on pre-transfer publication paid inherited account', flush=True)

    activate(buyer, '#enter-feed')
    expect(buyer.locator('#active-user')).to_contain_text('@' + AUTHOR, timeout=45000)
    post(buyer, 'The new keeper can publish from the same name.')
    fixture.visit(buyer, 'profile/' + AUTHOR)
    expect(buyer.locator('.bio .name-funds')).to_contain_text(amount_pattern(104200), timeout=45000)
    expect(buyer.locator('#sync-state')).to_contain_text('verified entries', timeout=45000)
    fits(buyer)
    capture(buyer, 'profile', '.bio')
    wallet(buyer, AUTHOR)
    account(buyer, 104200, 100, 27600, 6700, 1100000)
    wallet_action(buyer, 'unstake', 100)
    account(buyer, 104300, 0, 27600, 6700, 1100000)
    wallet_action(buyer, 'withdraw', 104300)
    account(buyer, 0, 0, 27600, 6700, 1204300)
    check_balances(buyer, accounts, original, epoch=2, author=0, stake=0, peer=19000, seed=21700, buyer=1204300)
    print('PASS', width, 'buyer posted, unstaked and withdrew inherited earnings and principal', flush=True)
    saved = buyer.input_value('#change-hash')
    prior = nonce(buyer)
    buyer.reload()
    expect(buyer.locator('#wallet-page')).to_be_visible()
    expect(buyer.locator('#account-change')).to_have_count(0)
    wallet(buyer, AUTHOR)
    activate(buyer, '#connect')
    expect(buyer.locator('#account')).to_contain_text(accounts[2])
    activate(buyer, '#funded details > summary')
    expect(buyer.locator('#change-hash')).to_have_value(saved)
    activate(buyer, '#check-change')
    proof(buyer, 'withdraw')
    buyer.fill('#change-name', PEER)
    expect(buyer.locator('#account-change')).to_have_count(0)
    activate(buyer, '#check-change')
    expect(buyer.locator('#account-change')).to_have_attribute('data-state', 'failed', timeout=45000)
    expect(buyer.locator('#account-change table')).to_have_count(0)
    buyer.fill('#change-name', AUTHOR)
    buyer.fill('#change-hash', tx)
    activate(buyer, '#check-change')
    proof(buyer, 'transfer')
    assert nonce(buyer) == prior
    fits(buyer)
    print('PASS reload, rejected unrelated name and rechecked historical transfer without signing', flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--separate-relay', action='store_true', required=True)
    parser.add_argument('--width', type=int, choices=(390,1440), help='Only exercise one viewport')
    args = parser.parse_args()
    for viewport in ([args.width] if args.width else [1440,390]):
        print('Starting fresh funded chain for width', viewport, flush=True)
        with fresh_chain() as fixture, sync_playwright() as pw:
            browser = pw.chromium.launch()
            try:
                flow(browser, fixture, viewport)
                subprocess.run(['node', 'lifecycle/test-reader.mjs', fixture.url], cwd=HERE, check=True, timeout=120)
            except Exception:
                for ctx in browser.contexts:
                    for page in ctx.pages:
                        print('STATE', page.url, page.locator(
                            '#feedback, #sync-state, #review-error, #status, #action-status, #terms, '
                            '#action-receipt, #handoff-result, #invite-result').all_text_contents())
                raise
            finally:
                browser.close()
