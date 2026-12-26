import argparse,json,time,urllib.request,os
from pathlib import Path
parser=argparse.ArgumentParser()
parser.add_argument("--runtime-post",help="post hash from the disposable runtime launcher")
args=parser.parse_args()
from playwright.sync_api import sync_playwright,expect
url='http://127.0.0.1:34736'
config=json.load(urllib.request.urlopen(url+"/config"))
endpoint=config["endpoint"]
from urllib.parse import urlsplit
assert urlsplit(endpoint).hostname=="127.0.0.1"
def rpc(q):
 assert q['method'] in ['eth_chainId','eth_getBlockByNumber','eth_call','eth_getBalance','eth_getTransactionCount','eth_estimateGas','eth_gasPrice','eth_sendRawTransaction','eth_getTransactionByHash','eth_getTransactionReceipt','eth_blockNumber','eth_getStorageAt']
 data=json.dumps(dict(q,id=1,jsonrpc='2.0')).encode()
 j=json.load(urllib.request.urlopen(urllib.request.Request(endpoint,data,{'Content-Type':'application/json'})))
 if 'error' in j:raise RuntimeError(j['error'])
 return j['result']
with sync_playwright() as pw:
 browser=pw.chromium.launch();page=browser.new_page();page.expose_function('fixtureRpc',rpc)
 page.add_init_script("""window.walletEvents={};window.ethereum={on(event,cb){window.walletEvents[event]=cb},async request(q){
 if(q.method==='eth_getTransactionReceipt' && window.hideReceipt)return null;
 if(q.method==='eth_getTransactionReceipt' && window.delayReceipt){
   window.delayReceipt=false; await new Promise(resolve=>window.releaseReceipt=resolve);
 }

 const {Wallet}=await import('/ethers.mjs');const w=window.testSigner ||= (sessionStorage.tkey?new Wallet(sessionStorage.tkey):Wallet.createRandom());sessionStorage.tkey=w.privateKey;
 if(['eth_accounts','eth_requestAccounts'].includes(q.method))return [w.address];
 if(q.method==='eth_sendTransaction'){const tx=q.params[0],rpc=(method,params)=>window.fixtureRpc({method,params});
 const raw=await w.signTransaction({type:0,chainId:1337,nonce:Number(await rpc('eth_getTransactionCount',[w.address,'pending'])),gasLimit:BigInt(await rpc('eth_estimateGas',[tx]))+50000n,gasPrice:BigInt(await rpc('eth_gasPrice',[])),to:tx.to,data:tx.data});
 return rpc('eth_sendRawTransaction',[raw]);}return window.fixtureRpc(q);}}""")
 if args.runtime_post:
  page.add_init_script("""addEventListener('eip6963:requestProvider',()=>{
    const signer=window.ethereum;
    window.ethereum={request(){throw Error('Unselected provider used')}};
    for(const [name,provider] of [['Decoy',window.ethereum],['Test signer',signer]]){
      dispatchEvent(new CustomEvent('eip6963:announceProvider',{detail:{info:{name},provider}}));
    }
  });""")
 errors=[]
 page.on('pageerror',lambda exc:errors.append(str(exc)))
 def layout(stage):
  for width in (320,360,1280):
   page.set_viewport_size(dict(width=width,height=850))
   assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (stage,width)
   if width!=320 and os.environ.get("CAW_PORTAL_SHOTS"):
    page.screenshot(path=Path(os.environ["CAW_PORTAL_SHOTS"])/f"{stage}-{width}.png",full_page=True)
 page.goto(url+'#wallet')
 name='evergreen' if os.environ.get("CAW_PORTAL_SHOTS") else 'portal'+str(int(time.time()))
 if args.runtime_post:page.locator('#wallet-choice').select_option(label='Test signer')
 page.fill('#name','Invalid name');page.click('#check-name')
 expect(page.locator('#offer')).to_contain_text('lowercase')
 page.fill('#name',name);page.click('#check-name')
 expect(page.locator('#offer')).to_contain_text('available for 1,000,000 CAW')
 expect(page.locator('#account')).to_be_empty()
 expect(page.locator('#approve')).to_be_disabled()
 layout('wallet')
 page.fill('#name','')
 expect(page.locator('#offer')).to_be_empty()
 if args.runtime_post:page.locator('#wallet-choice').select_option(label='Test signer')
 page.locator('#connect').click();expect(page.locator('#account')).to_contain_text('0x');account=page.locator('#account').inner_text()
 page.locator('#fund').click();expect(page.locator('#status')).to_contain_text('Test funds ready',timeout=60000)
 if args.runtime_post:expect(page.locator('#balance')).to_have_text('1,100,000')
 page.locator('#name').fill(name);page.locator('#review').click();expect(page.locator('#quote')).to_contain_text(name)
 page.locator('#approve').click();expect(page.locator('#register')).to_be_enabled(timeout=90000);page.locator('#register').click()
 try:expect(page.locator('#status')).to_contain_text('NFT ownership verified',timeout=70000)
 except:print(page.locator('#status').inner_text());raise
 print(page.locator('#receipt').inner_text());expect(page.locator('#receipt')).to_contain_text(account)
 if args.runtime_post:
  expect(page.locator('#receipt')).to_contain_text('1000000 CAW paid')
  expect(page.locator('#balance')).to_have_text('100,000')
 page.click('#check-name');expect(page.locator('#offer')).to_contain_text('registered to '+account)
 layout('registered')
 page.reload()
 if args.runtime_post:page.locator('#wallet-choice').select_option(label='Test signer')
 page.locator('#recheck').click();expect(page.locator('#status')).to_contain_text('NFT ownership verified',timeout=60000)
 page.locator('#connect').click();page.locator('#name').fill(name);page.locator('#review').click();expect(page.locator('#status')).to_contain_text('Already registered')
 print('PASS browser: fresh locally signing wallet, fixture funds, exact approval, registration, receipt ownership, reload, duplicate name')
 if args.runtime_post:
  page.fill('#argument','🌿'*421)
  expect(page.locator('#counter')).to_have_text('421 / 420')
  page.click('#inspect-action');expect(page.locator('#action-status')).to_contain_text('1–420')
  page.fill('#argument','First draft');page.click('#inspect-action')
  expect(page.locator('#sign-action')).to_be_enabled()
  page.fill('#argument','Revised draft');expect(page.locator('#sign-action')).to_be_disabled()
  expect(page.locator('#terms')).to_be_empty()
  for kind,value in [('post','First post from my new username.'),('like',args.runtime_post),('recaw',args.runtime_post),('follow','hunter01'),('deposit','10'),('withdraw','10')]:
   page.select_option('#operation',kind);page.fill('#argument',value)
   for approval in ([True,False] if kind!='withdraw' else [False]):
    page.click('#inspect-action')
    expect(page.locator('#terms')).to_contain_text(account,timeout=30000)
    expect(page.locator('#sign-action')).to_have_text('Approve exact amount' if approval else 'Sign action')
    role={'post':'posts','like':'likes','recaw':'recaw','follow':'follow','deposit':'vault','withdraw':'vault'}[kind]
    if kind in ('like','recaw'):
     expect(page.locator('#original-author')).to_contain_text('@hunter01')
     assert len(page.locator('#original-body').text_content())==420
    else:expect(page.locator('#original')).to_be_hidden()
    terms=page.locator('#terms').inner_text().lower()
    if approval:
     assert 'approval transaction to token '+config['token'].lower() in terms
     assert 'spender '+config['actions'][role].lower() in terms
    else:
     assert 'action transaction to '+config['actions'][role].lower() in terms
    if kind=='post' and not approval:layout('compose')
    previous=page.locator('#action-receipt').inner_text()
    timeout_case=kind=='deposit' and not approval
    late_case=kind=='withdraw'
    if timeout_case:page.evaluate('window.hideReceipt=true')
    if late_case:page.evaluate('window.delayReceipt=true')
    page.click('#sign-action')
    if timeout_case or late_case:
     expect(page.locator('#action-receipt')).to_contain_text('Submitted')
     saved_hash=page.locator('#action-history').input_value()
     nonce=rpc({'method':'eth_getTransactionCount','params':[account,'latest']})
     if timeout_case:
      # The deposit already has a hash. Missing receipts are not proof of failure.
      expect(page.locator('#status')).to_have_text(
       'Receipt unavailable. Delivery is unconfirmed. Recheck the saved hash before retrying.',timeout=85000)
      expect(page.locator('#action-history')).to_have_value(saved_hash)
      assert rpc({'method':'eth_getTransactionCount','params':[account,'latest']})==nonce
      page.reload()
     else:
      page.wait_for_function('typeof window.releaseReceipt==="function"')
      page.evaluate("window.walletEvents.accountsChanged([]);window.releaseReceipt()")
      expect(page.locator('#action-receipt')).to_be_empty()
      expect(page.locator('#connect')).to_be_enabled(timeout=30000)
      expect(page.locator('#action-receipt')).to_be_empty()
     page.select_option('#wallet-choice',label='Test signer')
     page.click('#connect')
     page.select_option('#action-history',saved_hash)
     page.click('#recover-action')
     expect(page.locator('#action-receipt')).to_contain_text('Action mined. '+saved_hash)
     assert rpc({'method':'eth_getTransactionCount','params':[account,'latest']})==nonce
     page.fill('#name',name)

    page.wait_for_function("([old,prefix])=>{const t=document.querySelector('#action-receipt').textContent;return t!==old && t.startsWith(prefix)}",arg=[previous,'Approval mined.' if approval else 'Action mined.'],timeout=90000)
    expect(page.locator('#action-receipt')).to_contain_text('approval verified' if approval else ('received' if kind=='withdraw' else 'paid'))
    if kind=='post' and approval:
     page.select_option('#wallet-choice',label='Decoy')
     expect(page.locator('#action-receipt')).to_be_empty()
     expect(page.locator('#action-history option')).to_have_count(0)
     page.select_option('#wallet-choice',label='Test signer');page.click('#connect')
   print(kind,page.locator('#action-receipt').inner_text(),flush=True)
   if kind=='follow':
    browse=browser.new_page()
    browse.on('pageerror',lambda exc:errors.append(str(exc)))
    feed_url=page.get_by_role('navigation').get_by_role('link',name='Following').evaluate("a=>a.href")
    assert feed_url==url+'/checkpoint/following?from=wallet#name='+name,feed_url
    browse.goto(feed_url)
    expect(browse.locator("#name")).to_have_value(name)
    browse.get_by_role("button",name="Watch feed").click()
    card=browse.locator("article").filter(has_text=args.runtime_post)
    try:expect(card).to_have_count(1,timeout=40000)
    except:print(browse.locator('#status').inner_text());raise
    for width in (360,1280):
     browse.set_viewport_size(dict(width=width,height=850))
     assert browse.evaluate("document.documentElement.scrollWidth <= innerWidth")
     if os.environ.get("CAW_PORTAL_SHOTS"):
      browse.screenshot(path=Path(os.environ["CAW_PORTAL_SHOTS"])/f"following-{width}.png",full_page=True)
    for operation,label in (('like','Like'),('recaw','reCAW')):
     link=card.get_by_role('link',name=label,exact=True)
     draft=browser.new_page()
     draft.goto(url+link.get_attribute("href"))
     expect(draft.locator('#operation')).to_have_value(operation)
     expect(draft.locator('#argument')).to_have_value(args.runtime_post)
     expect(draft.locator('#name')).to_have_value(name)
     expect(draft.locator('#account')).to_be_empty()
     expect(draft.locator('#sign-action')).to_be_disabled()
     draft.close()
    browse.close()
    print('PASS: followed post to unsigned like and reCAW drafts',flush=True)
  expect(page.locator('#balance')).to_have_text('59,000')
  layout('activity')
 assert not errors,errors
 browser.close()
