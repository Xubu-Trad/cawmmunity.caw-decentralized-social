"""Paid-action review on real portal modules with invented read-only responses.

Use a disposable Playwright profile. The fixture refuses every write, signature
and unrecognized request. No signing extension, Anvil, or remote service.
"""
from pathlib import Path
import json
import os
import re
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parent
URL = "http://127.0.0.1:13370"
OWNER, OTHER, REGISTRY, LEDGER, TOKEN, SINK = ("0x" + str(i) * 40 for i in range(1, 7))
GENESIS = "0x" + "7" * 64
CONFIG = dict(genesis=GENESIS, registry=REGISTRY, token=TOKEN, sink=SINK,
              endpoint=URL, chainId=1337, actions={"funded": LEDGER}, readOnly=True)


def profile(name, owner):
    return dict(name=name, owner=owner, following=[], credit="42000", stake="11",
                directEarned="0", stakingEarned="0", epoch=1, tokenId="1")


SOCIAL = dict(profiles=[profile("first", OWNER), profile("second", OTHER)], likes=[],
              items=[dict(height=8, index=0, post=dict(name="second", author=OTHER, body="A public post",
                         timestamp=1234, hash="0x"+"a"*64, blockHash="0x"+"b"*64,
                         kind="post", credits=[]))], head="0x8", height=8, signed=False,
              funded={"address": LEDGER})

PROVIDER = """
window.unexpected=[];
window.transferred=false;window.blockPool=false;window.nextEpoch=9n;
window.ethereum={request:async({method,params=[]})=>{
  const fail=()=>{unexpected.push(method);throw Error('Outside read fixture: '+method)};
  if(method==='eth_chainId')return '0x539';
  if(method==='eth_getBlockByNumber')return {number:'0x8',hash:'0x'+'7'.repeat(64)};
  if(method==='eth_accounts'||method==='eth_requestAccounts')return ['0x'+'1'.repeat(40)];
  if(method==='eth_getBalance')return '0x100';
  const {Interface,id,parseEther,ZeroAddress}=await import(location.origin+'/ethers.mjs');
  const query=new Interface([
    'function authors(bytes32) view returns(uint256,address,uint256)',
    'function usernameOf(uint256) view returns(string)',
    'event Publish(bytes32 indexed post,uint256 indexed account,address indexed writer,uint256 epoch,string body)',
    'function authority(uint256) view returns(address,uint256)',
    'function lookup(string) view returns(uint256,address)',
    'function balanceOf(address) view returns(uint256)',
    'function allowance(address,address) view returns(uint256)',
    ...['credit','stake','directEarned','stakingEarned'].map(k=>'function '+k+'(uint256) view returns(uint256)')
  ]);
  const writer='0x'+(window.transferred?'8':'2').repeat(40);
  if(method==='eth_getTransactionReceipt'){
    if(params[0]!=='0x'+'a'.repeat(64))return null;
    const log=query.encodeEventLog('Publish',[id('post'),BigInt(id('second')),writer,1n,'A public post']);
    const locationFields={transactionHash:params[0],blockHash:'0x'+'b'.repeat(64),blockNumber:'0x4',transactionIndex:'0x0'};
    const ledger='0x'+'4'.repeat(40);
    return {...locationFields,status:'0x1',to:ledger,from:writer,contractAddress:null,
      gasUsed:'0x1000',cumulativeGasUsed:'0x1000',effectiveGasPrice:'0x1',type:'0x2',logsBloom:'0x'+'0'.repeat(512),
      logs:[{...locationFields,...log,address:ledger,logIndex:'0x0',removed:false}]};
  }
  if(method!=='eth_call')return fail();
  const {to,data,from}=params[0];
  const req=query.parseTransaction({data});
  if(!req){
    if(window.blockPool && data.startsWith(id('execute((uint8,uint256,uint256,uint256,bytes32,uint256,string))').slice(0,10)))
      throw {code:3,data:query.encodeErrorResult('Error',['NO_ELIGIBLE_STAKE']),message:'execution reverted'};
    if(from==='0x'+'1'.repeat(40)&&[id('execute((uint8,uint256,uint256,uint256,bytes32,uint256,string))'),
        id('approve(address,uint256)')].some(x=>data.startsWith(x.slice(0,10))))return '0x';
    return fail();
  }
  const name=req.args[0],first='0x'+'1'.repeat(40),second='0x'+'2'.repeat(40);
  const result={
    authors:[BigInt(id('second')),writer,1n],usernameOf:['second'],
    authority:name===BigInt(id('first'))?[first,1n]:[second,window.nextEpoch],
    lookup:[parseEther('1000'),name==='second'?second:ZeroAddress],
    balanceOf:[to==='0x'+'3'.repeat(40)?1n:parseEther('90000')],allowance:[0n],
    credit:[parseEther('42000')],stake:[parseEther('11')],directEarned:[0n],stakingEarned:[0n]
  }[req.name];
  return query.encodeFunctionResult(req.name,result);
}};
"""


def check(browser, locale, width, capture=None):
    ja = locale.startswith("ja")
    context = browser.new_context(locale=locale, viewport={"width":width,"height":860},
                                  reduced_motion="reduce", has_touch=width<1000, service_workers="block")
    # Software-rendered Linux WebKit can take longer to settle on a
    # resized panel. Keep Playwright's visibility and stability checks.
    context.set_default_timeout(30000 if browser.browser_type.name=="webkit" else 12000)
    errors = []

    def serve(route):
        req = route.request
        path = urlsplit(req.url).path
        files = {
            "/": ROOT / "wallet.html",
            "/ethers.mjs": ROOT.parent / "node_modules/ethers/dist/ethers.js",
            "/website.css": ROOT.parents[2] / "public/website.css",
            "/styles.css": ROOT.parents[2] / "public/styles.css",
        }
        responses = {"/config":CONFIG,"/social":SOCIAL,"/checkpoint/head":dict(head="0x8",signed=False),
                     "/name-quote/newhunter":dict(name="newhunter",blockNumber=8,owner="0x"+"0"*40,
                                                  price=str(1000*10**18))}
        if req.method == "GET" and req.url.startswith(URL+"/"):
            if path in responses:
                return route.fulfill(body=json.dumps(responses[path]),content_type="application/json")
            if path in files or re.fullmatch(r"/[a-z0-9.-]+\.(?:mjs|css)",path):
                file=files.get(path,ROOT/path[1:])
                if file.is_file():
                    kind = {".css":"text/css",".html":"text/html"}.get(file.suffix,"text/javascript")
                    return route.fulfill(body=file.read_bytes(),content_type=kind+"; charset=utf-8")
            if req.resource_type in ("image","media","font") or path == "/favicon.ico":
                return route.fulfill(status=204)
        errors.append((req.method,req.url[:130]))
        route.abort()

    context.route("**/*",serve)
    context.add_init_script(PROVIDER)
    page=context.new_page()
    page.on("pageerror",lambda err: errors.append(str(err)))
    by=page.locator
    def picture(label,selector):
        if capture:
            name=f"{browser.browser_type.name}-{locale}-{width}-{label}.png"
            by(selector).screenshot(path=Path(capture)/name, animations="disabled")
    def fit():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    try:
        page.goto(URL+"/#wallet")
        expect(by("#terms-language")).to_have_value("ja" if ja else "en")
        expect(by("#registration-warning")).to_contain_text("出金" if ja else "withdraw")
        by("#name").fill(" @NewHunter ")
        by("#check-name").click()
        expect(by("#name")).to_have_value("newhunter")
        expect(by("#offer")).to_contain_text("@newhunter")
        by("#connect").click()
        expect(by("#account")).to_have_text(OWNER)
        by("#review").click()
        expect(by("#quote")).to_contain_text("1,000")
        expect(by("#quote")).to_contain_text(SINK)
        by("#name").fill("first")
        # The balance row and ownership controls arrive asynchronously. Wait for
        # this name before clicking a target displaced by the new row.
        expect(by("#funded-controls")).to_be_visible()
        expect(by("#funded-credit")).to_have_text("42,000")
        by("#operation").select_option("deposit")
        by("#argument").fill("0.000000000000000001")
        by("#inspect-action").click()
        expect(by("#terms")).to_contain_text("0.000000000000000001")
        expect(by("#terms")).to_contain_text("入金されません" if ja else "does not deposit")
        expect(by("#terms")).to_contain_text(TOKEN)
        expect(by("#credit-note")).to_be_visible()
        expect(by("#sign-action")).to_be_enabled()
        fit()
        by("#operation").select_option("withdraw")
        by("#argument").fill("42000.000000000000000001")
        by("#inspect-action").click()
        expect(by("#action-status")).to_contain_text("42,000.000000000000000001")
        expect(by("#sign-action")).to_be_disabled()
        by("#operation").select_option("follow")
        by("#argument").fill("unknown")
        by("#inspect-action").click()
        expect(by("#action-status")).to_contain_text("未登録" if ja else "not registered")
        expect(by("#sign-action")).to_be_disabled()
        by("#argument").fill(" @SECOND ")
        by("#inspect-action").click()
        expect(by("#sign-action")).to_be_enabled()
        for word in ["@second","24,000","6,000",OTHER,"ガス代" if ja else "gas"]:
            expect(by("#terms")).to_contain_text(word)
        for word in (["受取先（ユーザー名の残高） @second","初代は1） 1 ·","初代は1） 9 ·","署名できます"]
                     if ja else ["Recipient (username credit) @second","starts at 1) 1 ·","starts at 1) 9 ·"]):
            expect(by("#terms")).to_contain_text(word)
        picture("follow","#runtime .card:first-child")
        by("#terms-language").select_option("en" if ja else "ja")
        expect(by("#sign-action")).to_be_disabled()
        expect(by("#argument")).to_have_value("second")
        expect(by("#terms")).to_be_empty()
        by("#terms-language").select_option("ja" if ja else "en")
        expect(by(".activity h2")).to_have_text("アクティビティ" if ja else "Activity")
        pending="取引ハッシュだけでは" if ja else "hash alone does not prove delivery"
        expect(by(".activity")).to_contain_text(pending)
        changed="現在の所有者のウォレットは異なります" if ja else "different wallet"
        writer="0x"+"8"*40
        post="0x"+"a"*64
        label="投稿元: @second" if ja else "Original post by @second"
        blocked="直接の支払いを含め" if ja else "including any direct share"
        # Before opening the record, the reader can already tell who can
        # withdraw, how much leaves their name and where each part goes.
        cases=[("kept",1),("moved",2),("back",3)]
        def ownership(state,epoch):
            page.evaluate("([m,n])=>{window.transferred=m;window.nextEpoch=BigInt(n)}",
                          [state=="moved",epoch])
        def verify(op,state,epoch,wallet):
            summary=by("#terms" if wallet else "#review-data .appreciation")
            details=by("#payment-record" if wallet else "#review-data details")
            visible=by("#terms" if wallet else "#review-data").inner_text()
            expect(summary).to_have_attribute("data-holder",state)
            assert "0x" not in visible and pending in visible
            for text in ["@first","@second","42,000","ガス代" if ja else "gas","出金" if ja else "withdraw",
                         "1,600" if op=="like" else "2,000","400 CAW" if op=="like" else "4,000"]:
                assert text in visible, (op,state,text,visible)
            phrase={"kept":("変わっていません","stayed"),"back":("戻っています","returned"),
                    "moved":("所有者が変わりました","changed hands")}[state]
            assert phrase[0 if ja else 1] in visible
            period_change = "所有者の代数は変わっています" if ja else "later ownership period"
            assert (period_change in visible) == (state == "back")
            assert details.get_attribute("open") is None
            fit()
            if not wallet and op=="like":
                picture(state,"#confirm")
            details.locator("summary").click()
            record=details.inner_text()
            assert OTHER in record and (writer in record)==(state=="moved")
            assert (changed in record)==(state=="moved")
            for n in (1,epoch):
                assert ("初代は1） " if ja else "starts at 1) ")+str(n) in record
            fit()
            details.locator("summary").click()
        for op in ("like","recaw"):
            by("#operation").select_option(op)
            by("#argument").fill(post)
            for state,epoch in cases:
                ownership(state,epoch)
                by("#inspect-action").click()
                expect(by("#sign-action")).to_be_enabled()
                expect(by("#original-author")).to_have_text(label)
                verify(op,state,epoch,True)
        # Another transfer between review and the final read. The fixture
        # rejects every send, so an attempted wallet call fails this test.
        page.evaluate("window.nextEpoch=5n;true")
        by("#sign-action").click()
        expect(by("#action-status")).to_contain_text("変わりました" if ja else "changed")
        expect(by("#sign-action")).to_be_disabled()
        page.evaluate("window.blockPool=true")
        by("#inspect-action").click()
        expect(by("#action-status")).to_contain_text(blocked)
        expect(by("#sign-action")).to_be_disabled()
        page.evaluate("window.blockPool=false;window.nextEpoch=9n;true")
        page.evaluate("location.hash='profile/SECOND'")
        # A fresh profile read can outlast the default 5 s on headless WebKit.
        # Wait for the actual identity, never an arbitrary sleep or a stale card.
        expect(by(".bio .person")).to_contain_text("@second",timeout=20000)
        expect(by("button[data-op=follow]")).to_contain_text("フォロー" if ja else "Follow")
        by("button[data-op=follow]").click()
        expect(by("#confirm-send")).to_be_enabled()
        for text in ["@second",OTHER,"30,000","24,000","6,000","ガス代" if ja else "gas"]:
            expect(by("#review-data")).to_contain_text(text)
        picture("confirm","#confirm")
        fit()
        page.keyboard.press("Escape")
        expect(by("#confirm")).to_be_hidden()
        page.evaluate("location.hash='feed'")
        expect(by("#fees")).to_contain_text("いいね" if ja else "Like")
        expect(by(".rates")).to_have_attribute("translate","no")
        expect(by(".post [data-op=like]")).to_contain_text("いいね" if ja else "Like")
        for op in ("like","recaw"):
            for state,epoch in cases:
                ownership(state,epoch)
                by(".post [data-op="+op+"]").click()
                expect(by("#confirm-send")).to_be_enabled()
                verify(op,state,epoch,False)
                if state=="back":
                    # Same wallet, new period after opening. Stop before the
                    # refusal boundary and discard the stale consent.
                    ownership("back",5)
                    by("#confirm-send").click()
                    expect(by("#review-error")).to_contain_text("変わりました" if ja else "changed")
                    expect(by("#confirm-send")).to_be_hidden()
                    assert page.evaluate("unexpected")==[]
                by("#dismiss").click()
                expect(by("#confirm")).to_be_hidden()

        # Positive control: a stable review reaches the fixture's refusal.
        # It cannot sign, submit, save a hash or reach an external provider.
        ownership("kept",1)
        by(".post [data-op=like]").click()
        expect(by("#confirm-send")).to_be_enabled()
        by("#confirm-send").click()
        expect(by("#confirm-send")).to_be_hidden()
        assert page.evaluate("unexpected.splice(0)")==["eth_sendTransaction"]
        assert page.evaluate("Object.keys(localStorage).filter(k=>k.includes('0x'+'a'.repeat(64)))")==[]
        by("#dismiss").click()
        expect(by("#confirm")).to_be_hidden()
        page.evaluate("window.blockPool=true")
        by(".post [data-op=like]").click()
        expect(by("#review-error")).to_contain_text(blocked)
        expect(by("#confirm-send")).to_be_hidden()
        by("#dismiss").click()
        page.evaluate("window.blockPool=false")
        by("#body").fill("public <em>review</em>")
        by("#publish").click()
        expect(by("#confirm-send")).to_be_enabled()
        expect(by("#review-data")).to_contain_text("5,000")
        expect(by("#review-data blockquote")).to_have_text("public <em>review</em>")
        expect(by("#review-data blockquote em")).to_have_count(0)
        by("#dismiss").click()
        expect(by("#body")).to_have_value("public <em>review</em>")
        fit()
        assert page.evaluate("unexpected")==[]
        assert not errors, errors
        print("PASS",browser.browser_type.name,browser.version,locale,width,flush=True)
    except Exception:
        print("Diagnostics",errors,page.evaluate("unexpected"),
              by("#status").text_content(),by("#sync-state").all_text_contents(),
              by("#review-error").all_text_contents(),flush=True)
        raise
    finally:
        context.close()


if __name__=="__main__":
    with sync_playwright() as p:
        for engine in os.environ.get("CAW_UI_ENGINES","chromium").split(","):
            assert engine in ("chromium","webkit","firefox")
            for width in [390,820,1440]:
                for locale in ["en-US","ja-JP"]:
                    with getattr(p,engine).launch() as browser:
                        check(browser,locale,width,os.environ.get("CAW_CAPTURE"))
