"""Run on a fresh test-caw-runtime.mjs --portal.

Use --public-entry to test both site links before connecting each test wallet.
Build sites/dist first. This option also works with test-live-boards.py.
"""
from pathlib import Path
from contextlib import contextmanager
import sys, subprocess, tempfile
import os,json,urllib.request
from playwright.sync_api import Browser,sync_playwright,expect
from test_direct_flow import check_direct
from test_dm_history import check_history
relay_port=str(int(os.environ.get('CAW_TEST_PORT','34736')))
assert 1024 <= int(relay_port) <= 65535
url='http://127.0.0.1:'+relay_port
config=json.load(urllib.request.urlopen(url+"/config"))
endpoint=config["endpoint"]
from urllib.parse import urlsplit
assert urlsplit(endpoint).hostname=="127.0.0.1"
def rpc(q):
 assert q['method'] in ['eth_chainId','eth_getBlockByNumber','eth_call','eth_getBalance','eth_getTransactionCount','eth_estimateGas','eth_gasPrice','eth_sendRawTransaction','eth_getTransactionByHash','eth_getTransactionReceipt','eth_blockNumber','eth_getStorageAt','eth_getLogs','eth_getProof','eth_getCode','eth_getBlockByHash','eth_getRawTransactionByHash']
 data=json.dumps(dict(q,id=1,jsonrpc='2.0')).encode()
 j=json.load(urllib.request.urlopen(urllib.request.Request(endpoint,data,{'Content-Type':'application/json'})))
 if 'error' in j:raise RuntimeError(j['error'])
 return j['result']

errors=[]
expect.set_options(timeout=20000)
def layout(page,stage):
 previous=page.viewport_size
 for w in (320,390,768,1024,1440):
  page.set_viewport_size(dict(width=w,height=900 if w>400 else 844))
  assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), (stage,w)
  if stage in ('feed','palette','custom','messages','inherited','pending-recovery','shared-history','saved','former-owner','before-transfer'):page.evaluate('window.scrollTo(0,0)')
  if w in (390,1440) and os.environ.get("CAW_PORTAL_SHOTS"):
   page.screenshot(path=Path(os.environ['CAW_PORTAL_SHOTS'])/f"{stage}-{w}.png",full_page=False)
 page.set_viewport_size(previous)
def participant(browser,name,width):
 public_entry='--public-entry' in sys.argv and name is not None
 touch=public_entry and width<600 and isinstance(browser,Browser)
 page=browser.new_page(viewport={'width':width,'height':844 if touch else 900},
                       **({'is_mobile':True,'has_touch':True} if touch else {}))
 if public_entry:
  from test_social_entry import open_portal
  page=open_portal(page,url,width)
 page.set_default_timeout(22000)
 page.expose_function('fixtureRpc',rpc)
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('console',lambda m:print('browser error',m.text[:220]) if m.type=='error' else None)
 page.add_init_script("""window.walletEvents={};window.ethereum={on(event,cb){window.walletEvents[event]=cb},async request(q){
 if(q.method==='eth_getTransactionReceipt' && window.hideReceipt)return null;
 if(q.method==='eth_getTransactionReceipt' && window.delayReceipt){
   window.delayReceipt=false; await new Promise(resolve=>window.releaseReceipt=resolve);
 }

 const {Wallet,getBytes}=await import('/ethers.mjs');const w=window.testSigner ||= (sessionStorage.tkey?new Wallet(sessionStorage.tkey):Wallet.createRandom());sessionStorage.tkey=w.privateKey;
 if(['eth_accounts','eth_requestAccounts'].includes(q.method))return [w.address];
 if(q.method==='personal_sign'){
   if(q.params[1].toLowerCase()!==w.address.toLowerCase())throw Error('Unexpected signing account');
   const display=new TextDecoder().decode(getBytes(q.params[0]));
   if(display.includes('Share this conversation only'))window.testShareText=display;
   return w.signMessage(getBytes(q.params[0]));
 }
 if(q.method==='eth_sendTransaction'){const tx=q.params[0],rpc=(method,params)=>window.fixtureRpc({method,params});
 const raw=await w.signTransaction({type:0,chainId:1337,nonce:Number(await rpc('eth_getTransactionCount',[w.address,'pending'])),gasLimit:BigInt(await rpc('eth_estimateGas',[tx]))+50000n,gasPrice:BigInt(await rpc('eth_gasPrice',[])),to:tx.to,data:tx.data});
 return rpc('eth_sendRawTransaction',[raw]);}return window.fixtureRpc(q);}}""")

 def check_response(response):
  if response.status>=400:
   path=urlsplit(response.url).path
   detail=response.text()[:160] if path=='/social' else ''
   errors.append(f'{response.status} {path} {detail}')
   print('Request error',errors[-1])
 page.on('response',check_response)
 if public_entry:
  # Install the test signer only on the confirmed local app, never on the website.
  page.reload()
 else:page.goto(url)
 expect(page.locator('#social')).to_be_visible()
 expect(page.locator('#timeline article').first).to_be_visible(timeout=40000)
 expect(page.locator('#account')).to_be_empty()
 if name is None:return page
 page.fill('#body','Draft before connecting')
 page.click('#publish')
 expect(page.locator('#confirm-send')).to_be_hidden()
 page.click('#go-wallet')
 page.click('#connect')
 expect(page.locator('#account')).to_contain_text('0x')
 page.click('#fund')
 expect(page.locator('#balance')).to_have_text('1,100,000')
 page.fill('#name',name)
 page.click('#check-name')
 expect(page.locator('#offer')).to_contain_text('available for 1,000,000')
 page.click('#review')
 page.click('#approve')
 # Wait for the same receipt windows the wallet uses before testing readiness.
 expect(page.locator('#status')).to_contain_text('Approval mined.', timeout=65000)
 page.click('#register')
 expect(page.locator('#status')).to_contain_text('NFT ownership verified', timeout=50000)
 expect(page.locator('#balance')).to_have_text('100,000')
 page.click('#enter-feed')
 expect(page.locator('#active-user')).to_contain_text('@'+name,timeout=40000)
 expect(page.locator('#body')).to_have_value('Draft before connecting')
 page.fill('#body','')
 print('PASS registered',name,page.locator('#account').inner_text())
 return page
def pay(page,fee,stage=None):
 try:
  button=page.locator('#confirm-send')
  expect(button).to_contain_text('Approve '+fee+' CAW')
  expect(page.locator('#review-data')).to_contain_text(fee+' test CAW')
  if stage:layout(page,stage)
  button.click()
  expect(button).to_contain_text('Sign &',timeout=40000)
  expect(page.locator('#review-data')).to_contain_text('Approval verified')
  button.click()
  expect(page.locator('#confirm')).to_be_hidden(timeout=45000)
  expect(page.locator('#feedback')).to_contain_text(fee+' CAW paid')
 except:
  print('Review',page.locator('#confirm').inner_text()[:1000]);raise
def visit(page,path):
 page.evaluate('path=>{location.hash=path}',path)
def check_flow(browser,poll_gap=None):
 a=participant(browser,'evergreen',1440)
 b=participant(browser,'nightowl',390)
 text='Who else is testing the feed today? I just registered this name and sent my first CAW.'
 a.fill('#body','🍃'*421)
 expect(a.locator('#publish')).to_be_disabled()
 a.fill('#body','🍃'*420)
 expect(a.locator('#publish')).to_be_enabled()
 a.fill('#body',text)
 a.click('#publish');pay(a,'5,000','review')
 original=a.locator('#timeline article').filter(has_text=text).first
 expect(original).to_be_visible(timeout=40000)
 original_hash=original.get_attribute('data-hash')
 a.click('#reload-social')
 b.click('#reload-social')
 entry=b.locator('article[data-hash="'+original_hash+'"]')
 expect(entry).to_be_visible(timeout=40000)
 entry.locator('.person').click()
 expect(b.locator('.bio')).to_contain_text('@evergreen')
 b.click('[data-op="follow"]');pay(b,'30,000')
 expect(b.locator('.bio')).to_contain_text('Following',timeout=40000)
 b.locator('.metrics summary').first.click()
 expect(b.locator('.metrics .people')).to_contain_text('@nightowl')
 b.locator('.metrics summary').first.click()
 layout(b,'profile')
 visit(b,'following')
 expect(entry).to_be_visible()
 entry.locator('[data-op="like"]').click()
 expect(b.locator('#review-data')).to_contain_text(text)
 pay(b,'2,000')
 expect(entry).to_contain_text('Liked',timeout=40000)
 entry.locator('[data-op="recaw"]').click()
 pay(b,'4,000')
 expect(entry).to_contain_text('reCAW 1',timeout=40000)
 entry.locator('[data-op="reply"]').click()
 expect(b.locator('#reply-to')).to_contain_text('evergreen')
 b.fill('#body','x'*352);expect(b.locator('#publish')).to_be_disabled()
 b.fill('#body','x'*351);expect(b.locator('#publish')).to_be_enabled()
 response='I am. Your post made it to my phone, and the receipt shows the whole payout.'
 b.fill('#body',response);b.click('#publish')
 expect(b.locator('#review-data')).to_contain_text(original_hash)
 pay(b,'5,000')
 expect(b.locator('#timeline')).to_contain_text(response,timeout=40000)
 expect(b.locator('#balance')).to_have_text('59,000')
 a.click('#reload-social')
 expect(a.locator('#wallet-caption')).to_contain_text('122,600',timeout=40000)
 reply=a.locator('#timeline article').filter(has_text=response).first
 expect(reply).to_be_visible(timeout=40000)
 reply.locator('[data-op="reply"]').click()
 a.fill('#body','Great. I can see your reply and the original post together here.')
 a.click('#publish');pay(a,'5,000')
 expect(a.locator('#timeline article')).to_have_count(3,timeout=40000)
 expect(a.locator('#balance')).to_have_text('117,600')
 visit(a,'threads');expect(a.locator('.preview')).to_contain_text('2 replies')
 a.click('.preview')
 expect(a.locator('#timeline article')).to_have_count(3)
 layout(a,'conversation')
 visit(a,'feed');visit(b,'feed')
 expect(a.locator('#page-title')).to_have_text('Hunter’s Journal')
 expect(a.locator('#sync-state')).to_contain_text('verified entries',timeout=40000)
 a.evaluate('window.scrollTo(0,0)')
 expect(a.locator('.mast .brand')).to_have_accessible_name('CAW A Hunter’s Dream')
 assert a.evaluate("""async ()=>{
  const art=new Image();art.src='/dream.png';await art.decode();
  return art.naturalWidth>=1200 && getComputedStyle(document.querySelector('.brand'),'::before').display==='none'
    && getComputedStyle(document.documentElement).getPropertyValue('--pick').trim()==='#39ff77';
 }""")
 layout(a,'feed')
 a.click('#appearance')
 a.click('[data-tint="#a789ff"]')
 layout(a,'palette')
 a.fill('#tint-code','#FE54B0')
 expect(a.locator('#tint')).to_have_value('#fe54b0')
 a.click('#theme-done')
 layout(a,'custom')
 b.click('#appearance')
 b.locator('#tint').fill('#080214')
 assert b.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--pick').trim()")== '#080214'
 b.click('#reset-color')
 expect(b.locator('#tint')).to_have_value('#39ff77')
 b.keyboard.press('Escape')
 print('PASS artwork, logo removal, palette presets, custom hex and picker, reset and small-screen layout')
 a.click('#appearance')
 a.click('#reset-color')
 a.click('#theme-done')
 print('PASS follow, like, reCAW, post, nested replies, fee splits, balances and responsive screens')
 check_direct(a,b,'evergreen','nightowl',layout)
 expect(a.locator('#feedback')).to_be_empty()
 print('PASS two signed chat invitations, encrypted messages both ways and no wallet nonce changes')
 check_history(a,b,lambda:participant(browser,None,390),config,layout,poll_gap)
 a.click('#appearance')
 a.fill('#tint-code','#FE54B0')
 a.click('#theme-done')
 a.reload()
 expect(a.locator('#tint')).to_have_value('#fe54b0')
 a.click('#appearance')
 a.click('#reset-color')
 a.click('#theme-done')
 print('PASS saved color survives reload, independent browsers retain separate preferences')
 visit(a,'threads')
 expect(a.locator('.preview')).to_contain_text('2 replies',timeout=40000)
 expect(a.locator('#account')).to_be_empty()
 assert not errors,errors
 print('PASS threads recovered after reload without connecting a wallet')
@contextmanager
def client_origin():
 global url
 if '--separate-relay' not in sys.argv:
  if '--interrupt-polls' in sys.argv:
   raise ValueError('--interrupt-polls requires --separate-relay')
  yield
  return
 with tempfile.TemporaryDirectory() as home, tempfile.TemporaryDirectory() as markers:
  env={**os.environ,'CAW_DM_RELAY_PORT':relay_port,'CAW_DM_HOME':home,'CAW_RUNTIME_ACTIONS':json.dumps(config['actions'])}
  if config.get('persistent'):
   env['CAW_PERSISTENT_PORTAL']='1'
  cmd=['node',str(Path(__file__).with_name('wallet-server.mjs')),endpoint,config['registry'],'0']
  gap=None
  if '--interrupt-polls' in sys.argv:
   gap=Path(markers)
   env['CAW_TEST_POLL_GAP']=markers
   cmd[1:1]=['--import',Path(__file__).with_name('test-poll-gap.mjs').resolve().as_uri()]
  client=subprocess.Popen(cmd,env=env,stdout=subprocess.PIPE,text=True)
  try:
   line=client.stdout.readline().strip()
   assert line.startswith('Registration portal: http://127.0.0.1:')
   origin=line.split(' ')[-1]
   assert origin!=url and json.load(urllib.request.urlopen(origin+'/config'))==config
   url=origin
   yield gap
   assert not list(Path(home).iterdir())
   print('PASS separately served client used the ciphertext relay and created no local server archive or recovery key')
  finally:
   client.terminate()
   client.wait(timeout=10)

if __name__=='__main__':
 with client_origin() as gap, sync_playwright() as pw:
  browser=pw.chromium.launch()
  try:check_flow(browser,gap)
  except:
   for ctx in browser.contexts:
    for page in ctx.pages:
     print('STATE',page.url, page.locator('#direct-status, #dm-status, #sync-state, #status, #handoff-result').all_text_contents())
   raise
  finally:browser.close()
