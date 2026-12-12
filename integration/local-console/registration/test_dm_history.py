"""Disposable chain only. Verify participant-assisted history after an NFT transfer."""
import json
import os
from pathlib import Path
import subprocess
import time
from urllib.parse import urlsplit
from playwright.sync_api import expect
from test_dm_transfer import transfer_username, username_authority

# A real signature made by the old wallet. No read is submitted until after
# the transfer. Do not print the challenge or the signature.
_PENDING = """async name=>{
  const {makeReader}=await import('/dm-crypto.mjs');
  const {unlockText}=await import('/dm-protocol.mjs');
  const {hexlify,toUtf8Bytes}=await import('/ethers.mjs');
  const config=await (await fetch('/config')).json();
  const {key:reader}=await makeReader();
  const r=await fetch('/direct/challenge',{method:'POST',headers:{'Content-Type':'application/json'},
    body:JSON.stringify({name,reader})});
  if(!r.ok)throw Error('Missing challenge.');
  const {challenge,expires,who}=await r.json();
  const [address]=await ethereum.request({method:'eth_accounts'});
  const text=unlockText(config,who,{challenge,expires,reader});
  if(!text.startsWith('community.caw / unlock saved messages v3\\n'))throw Error('Wrong history version.');
  const signature=await ethereum.request({method:'personal_sign',params:[hexlify(toUtf8Bytes(text)),address]});
  return {challenge,signature};
}"""


def assert_denied(page, signed):
    origin = page.evaluate("location.origin")
    response = page.request.post(origin + '/direct/history', data=signed, headers={'Origin':origin})
    assert response.status == 403 and response.json() == {}
    response.dispose()


def nonce(page):
    return page.evaluate("""async ()=>await ethereum.request({
      method:'eth_getTransactionCount',params:[window.testSigner.address,'latest']})""")


def unlock(page, count, records=None):
    page.click('#dm-saved')
    with page.expect_response(lambda r: urlsplit(r.url).path == '/direct/history') as response:
        page.click('#dm-unlock')
    assert response.value.ok
    if records is not None:
        records.extend(response.value.json()['messages'])
    if count == 0:
        # Wait for the wallet and response to finish before checking a negative result.
        expect(page.locator('#dm-status')).to_contain_text('Ask', timeout=25000)
    expect(page.locator('#dm-entries article')).to_have_count(count, timeout=25000)
    return page.locator('#dm-entries article > p').all_text_contents()


def check_epoch_keys(old, fifth, sixth, proof):
    # Controlled synthetic ciphertext only. Even with both post-transfer wraps,
    # the former owner's original browser cannot open the sixth message.
    assert old.evaluate("""async ({before,after,proof})=>{
      const {vaultFor}=await import('/dm-vault.mjs');
      const {readKey}=await import('/dm-crypto.mjs');
      const {authenticate}=await import('/dm-protocol.mjs');
      const cfg=await (await fetch('/config')).json();
      const who={name:proof.name,owner:proof.before.owner,epoch:String(proof.before.epoch)};
      const vault=await vaultFor(cfg,who);
      if(vault.privateKey.extractable || vault.key!==before.other.vault ||
         before.context.peer.owner!==who.owner || after.context.self.owner!==proof.after.owner ||
         after.context.self.epoch!==String(proof.after.epoch) ||
         [after.offer.vault,after.other.vault].includes(vault.key))return false;
      const label=item=>authenticate(item.context,item.offer,item.other,item.seq,item.archive);
      // Positive control with the very same non-extractable key. Prior copies
      // of the original ciphertext cannot be revoked by changing the NFT owner.
      const prior=await readKey(vault.privateKey,await label(before),before.archive.sealed.peerWrapped);
      prior.fill(0);
      const aad=await label(after);
      for(const field of ['wrapped','peerWrapped']){
        try{
          const key=await readKey(vault.privateKey,aad,after.archive.sealed[field]);
          key.fill(0);
          return false;
        }catch(error){if(error.name!=='OperationError')throw error;}
      }
      return true;
    }""", {'before':fifth, 'after':sixth, 'proof':proof})
    print('PASS former device still opens a retained pre-transfer fixture but cannot unwrap either key for message six')


def start(left, right):
    for page, peer in [(left, 'nightowl'), (right, 'evergreen')]:
        page.click('#dm-live')
        page.fill('#direct-peer', peer)
        page.click('#direct-connect')
        expect(page.locator('#direct-status')).to_contain_text(
            'Waiting' if page == left else 'Connected', timeout=20000)
    for page in (left, right):
        expect(page.locator('#direct-status')).to_contain_text('Connected', timeout=25000)


def send(sender, peer, text):
    sender.fill('#direct-text', text)
    sender.click('#direct-send')
    expect(sender.locator('#direct-text')).to_have_value('', timeout=20000)
    expect(peer.locator('#direct-messages p').last).to_have_text(text, timeout=20000)


def connect(page, name=None):
    page.click('.wallet-jump')
    page.click('#connect')
    expect(page.locator('#account')).to_contain_text('0x')
    page.click('#enter-feed')
    if name:
        expect(page.locator('#active-user')).to_contain_text('@'+name, timeout=30000)
    page.click('[data-tab="messages"]')


def check_history(old, peer, fresh_page, config, layout, poll_gap=None):
    original = ['🌿' * 420, 'Nice. Catch you back in the feed.',
                'Yes! I opened the receipt and checked the payout.', 'Did you see my first CAW?']
    assert config['history'] == {'mode':'participants-v3'} and not config['readOnly']
    assert urlsplit(config['endpoint']).hostname == '127.0.0.1'
    previous = nonce(old), nonce(peer)
    assert unlock(old, 4) == original
    old.click('#dm-lock')
    expect(old.locator('#dm-entries')).to_be_empty()
    assert unlock(peer, 4) == original
    print('PASS both participants recovered the four original messages including 420 Unicode characters')
    start(old, peer)
    fifth = 'This is the last message before the username changes hands.'
    send(peer, old, fifth)
    original.insert(0, fifth)
    before = []
    assert unlock(old, 5, before) == original
    assert len(before) == 5 and all(not item.get('grant') for item in before)
    layout(old, 'before-transfer')
    assert (nonce(old), nonce(peer)) == previous

    # No test funds or registration on this third signer. Its only identity
    # will be the NFT received from evergreen's original owner.
    new = fresh_page()
    connect(new)
    recipient = new.evaluate('window.testSigner.address')
    assert int(nonce(new), 16) == 0
    assert_denied(new, new.evaluate(_PENDING, 'evergreen'))
    held = old.evaluate(_PENDING, 'evergreen')
    proof = transfer_username(old, 'evergreen', recipient)
    assert username_authority(new, 'evergreen') == proof['after']
    print('TRANSFER '+json.dumps(proof, separators=(',',':')))
    assert_denied(old, held)
    assert_denied(old, old.evaluate(_PENDING, 'evergreen'))
    expect(old.locator('#dm-entries')).to_be_empty(timeout=16000)
    expect(peer.locator('#direct-status')).to_contain_text('Chat ended', timeout=20000)
    old.click('#reload-social')
    expect(old.locator('#direct')).to_be_hidden(timeout=25000)
    expect(old.locator('#topic')).to_contain_text('History locked')
    layout(old, 'former-owner')
    print('PASS pre-transfer request denied, former owner denied on fresh request, open view cleared and live chat ended')
    new.click('#reload-social')
    expect(new.locator('#active-user')).to_contain_text('@evergreen', timeout=30000)
    locked = []
    assert unlock(new, 0, locked) == []
    assert [item['archive'] for item in locked] == [item['archive'] for item in before]
    assert all(not item.get('grant') for item in locked)
    print('PASS NFT alone returns encrypted history with no recovery grants or readable messages')
    layout(new, 'pending-recovery')
    grants = []
    def capture_grant(request):
        if urlsplit(request.url).path != '/direct/grant':
            return
        payload = request.post_data_json
        assert set(payload) == {'ticket', 'id', 'grant'}
        assert set(payload['grant']) == {'anchor', 'wrapped', 'sig'}
        grants.append(payload['id'])
    peer.on('request', capture_grant)
    try:
        start(new, peer)
        assert not grants
        if poll_gap:
            (poll_gap/'armed').touch(exist_ok=False)
        peer.click('#direct-share')
        expect(peer.locator('#direct-recovery')).to_contain_text('Shared 5', timeout=35000)
        if poll_gap:
            deadline = time.monotonic() + 12
            while not (poll_gap/'resumed').exists() and time.monotonic() < deadline:
                peer.wait_for_timeout(50)
            assert (poll_gap/'resumed').exists(), 'Both interrupted polls must reach the relay again'
            for page in (new, peer):
                expect(page.locator('#direct-status')).to_contain_text('Connected')
            expect(peer.locator('#direct-recovery')).to_contain_text('Shared 5')
            print('PASS both interrupted polls resumed with unchanged cursors and five unique recovery grants')
        assert len(grants) == len(set(grants)) == 5
        display=peer.evaluate('window.testShareText')
        assert 'Recipient @evergreen / '+recipient+' / NFT epoch 2' in display
        assert 'Recipient device 0x' in display
        print('PASS share approval named the recipient wallet, username, ownership epoch and device')
    finally:
        peer.remove_listener('request', capture_grant)
    layout(peer, 'shared-history')
    inherited = []
    assert unlock(new, 5, inherited) == original
    assert [item['archive'] for item in inherited] == [item['archive'] for item in before]
    for item in inherited:
        grant = item['grant']
        assert grant['context']['peer']['owner'] == recipient
        assert grant['context']['peer']['epoch'] == str(proof['after']['epoch'])
        assert grant['context']['self']['name'] == 'nightowl'
        assert len(bytes.fromhex(grant['wrapped'][2:])) == 384
    expect(new.locator('#dm-status')).to_contain_text('NFT epoch 2')
    layout(new, 'inherited')
    print('PASS peer rewrapped five message keys for the new vault, original ciphertext unchanged')
    new.click('#dm-live')
    new.click('#direct-end')
    expect(peer.locator('#direct-status')).to_contain_text('Chat ended', timeout=20000)
    new.reload()
    expect(new.locator('#dm-entries')).to_be_empty()
    connect(new, 'evergreen')
    assert unlock(new, 5) == original
    print('PASS unfunded successor read all five messages after reload without repeating the handoff')
    start(new, peer)
    sixth = 'I received the name. I can read the earlier conversation.'
    send(new, peer, sixth)
    original.insert(0, sixth)
    new.click('#direct-end')
    expect(peer.locator('#direct-status')).to_contain_text('Chat ended', timeout=20000)
    assert unlock(peer, 6) == original
    after = []
    assert unlock(new, 6, after) == original
    assert len(after) == 6 and not after[0].get('grant')
    assert after[0]['offer']['vault'] == inherited[0]['grant']['other']['vault']
    check_epoch_keys(old, before[0], after[0], proof)
    layout(new, 'saved')
    assert_denied(old, old.evaluate(_PENDING, 'evergreen'))
    assert int(nonce(new),16) == 0 and nonce(peer)==previous[1]
    assert int(nonce(old),16)==int(previous[0],16)+1
    print('PASS both current owners read old and new messages, former owner still denied, only the NFT transfer consumed a nonce')
    # Start an independent server using the same private storage and node.
    # The new wallet reconnects from a fresh page with no history in its DOM.
    env = {**os.environ,'CAW_RUNTIME_ACTIONS':json.dumps(config['actions'])}
    cmd = ['node',str(Path(__file__).with_name('wallet-server.mjs')),config['endpoint'],config['registry'],'0']
    server = subprocess.Popen(cmd, env=env, stdout=subprocess.PIPE, text=True)
    try:
        launch = server.stdout.readline().strip()
        assert launch.startswith('Registration portal: http://127.0.0.1:')
        target = launch.split(' ')[-1]
        # The independent process has no shared in-memory state. Use only the
        # public authority and browser-local fixture signer on the original origin.
        new.goto(new.evaluate('location.origin') + '/#feed')
        new.reload()
        expect(new.locator('#timeline article').first).to_be_visible(timeout=30000)
        connect(new, 'evergreen')
        def through_second_process(route):
            req = route.request
            reply = new.request.post(target + urlsplit(req.url).path, data=req.post_data,
                                    headers={'Content-Type':'application/json','Origin':target})
            route.fulfill(response=reply)
            reply.dispose()
        new.route('**/direct/*', through_second_process)
        assert unlock(new, 6) == original
        new.unroute('**/direct/*', through_second_process)
        new.click('#dm-lock')
        expect(new.locator('#dm-entries')).to_be_empty()
    finally:
        server.terminate()
        server.wait(timeout=10)
    print('PASS independent server reopened ciphertext and grants, current owner read six messages in the same browser')
