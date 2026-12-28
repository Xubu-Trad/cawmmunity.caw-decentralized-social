"""Offline checks for the local Journal, name balances and legacy receipt view.

Run after installing the locked local-console dependencies and Playwright.
All browser traffic is intercepted. The provider is a read fixture and has no
signer. Divergent and incomplete input below exercises presentation, without
claiming that the real verifier accepts any such history.
"""
import json
import os
import re
import runpy
from copy import deepcopy
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parent
fixture = runpy.run_path(str(ROOT / "test-payment-terms.py"))
URL = fixture["URL"]
ORIGINAL = "0x" + "a" * 64
WRITER = "0x" + "8" * 40
HOLDER = fixture["OTHER"]
MISSING = "0x" + "9" * 64
IMAGE = "f" * 64
BODY = "原文 · Like <em>100 CAW</em> ↔ متنی"
AMOUNT = "0.000000000000000001"
DRAFT = "テスト <em> $& @first"
PATHS = {
    "/": "wallet.html", "/ethers.mjs": "../node_modules/ethers/dist/ethers.js",
    "/website.css": "../../../public/website.css", "/styles.css": "../../../public/styles.css",
    "/checkpoint/following": "following-watch.html", "/checkpoint/following.mjs": "following-watch.mjs",
    "/checkpoint/community.css": "portal.css", "/checkpoint/feed.css": "following-watch.css",
    "/checkpoint/style.css": "../../../public/styles.css", "/checkpoint/portal.css": "../../../public/website.css",
}


def history():
    data = deepcopy(fixture["SOCIAL"])
    first = data["items"][0]["post"]
    first.update(author=WRITER, body=BODY+"\n[image:sha256:"+IMAGE+"]")
    data["profiles"][1].update(epoch=9, credit="42.000000000000000001")
    data["profiles"].append(fixture["profile"]("third","0x"+"7"*40))
    shared = dict(first, kind="recaw", hash="0x"+"c"*64, name="third", originalName="second",
                  originalHash=ORIGINAL, recipientName="second", authorCredit="2000",
                  credits=[dict(staker="@first", amount="2000")])
    orphan = dict(first, hash="0x"+"d"*64, body="↳ "+MISSING+"\nlost parent")
    absent = dict(shared, hash="0x"+"e"*64, originalHash=MISSING, body="lost original")
    del absent["recipientName"]
    same = dict(first, hash="0x"+"1"*64, author=HOLDER.lower(), body="same wallet")
    unknown = dict(first, hash="0x"+"2"*64, name="unavailable", body="missing profile")
    data["items"] += [dict(height=8, index=i, post=x) for i,x in enumerate((shared, orphan, absent, same, unknown),1)]
    return data


def check(browser, width, height, capture=None, denied=False):
    browser_name = browser.browser_type.name
    context = browser.new_context(locale="ja-JP",viewport={"width":width,"height":height},
                                  reduced_motion="reduce",has_touch=width<1000,service_workers="block")
    context.set_default_timeout(30000)
    data, errors, images, feeds = history(), [], [], []
    name_result = dict(name="newhunter", blockNumber=8, owner="0x"+"0"*40, price=str(1000*10**18+1))
    watch = deepcopy(data["items"][0])
    watch["post"].update(body=BODY,credits=[dict(staker=WRITER,amount=AMOUNT)])
    config = dict(fixture["CONFIG"],persistent=True)
    head = dict(head="0x"+"3"*64,height=8,signed=False)
    data.update(head)
    report = dict(head, targets=["second"], items=[watch])
    controls = {"/config":config, "/name-quote/newhunter":name_result,
                "/social":data, "/checkpoint/head":head}

    def serve(route):
        request = route.request
        path = urlsplit(request.url).path
        if request.method=="GET" and request.url.startswith(URL+"/"):
            if path in controls:
                return route.fulfill(json=controls[path])
            if path=="/checkpoint/following/first":
                feeds.append(request.url)
                return route.fulfill(json=report)
            if path=="/post-media/"+IMAGE:
                images.append(path)
                if len(images)==1:
                    return route.fulfill(status=404)
                return route.fulfill(body=b"wrong photo",content_type="image/jpeg",headers={"Content-Length":"11"})
            if path in PATHS or re.fullmatch(r"/(?:checkpoint/)?[a-z0-9.-]+\.(?:mjs|css)",path):
                file=ROOT/PATHS.get(path,path.split("/")[-1])
                if file.is_file():
                    kind={".css":"text/css",".html":"text/html"}.get(file.suffix,"text/javascript")
                    return route.fulfill(body=file.read_bytes(),content_type=kind+"; charset=utf-8")
            if request.resource_type in ("media","font","image") or path=="/favicon.ico":
                return route.fulfill(status=204)
        errors.append((request.method,path))
        return route.abort()

    context.route("**/*",serve)
    context.add_init_script(fixture["PROVIDER"])
    if denied:
        context.add_init_script("Object.defineProperty(window, 'localStorage',{get(){throw new Error('no storage')}})")
    page=context.new_page()
    page.on("pageerror", lambda err:errors.append(str(err)))
    by=page.locator
    def fit(label):
        size=page.evaluate("({doc:document.documentElement.scrollWidth,viewport:innerWidth})")
        assert size["doc"]<=size["viewport"]+1, (label,width,size)
    def picture(label, selector):
        if capture and not denied:
            by(selector).screenshot(path=Path(capture)/f"{browser_name}-{width}-{label}.png",animations="disabled")
    def protected(selector):
        targets=by(selector)
        assert targets.count()
        assert targets.evaluate_all("els=>els.every(el=>el.closest('[translate]')?.getAttribute('translate')==='no')"),selector
    try:
        page.goto(URL+"/#wallet")
        expect(by("#terms-language")).to_have_value("ja")
        expect(by("#terms-scope")).to_contain_text("翻訳案")
        expect(by("#balance-title")).to_have_text("ウォレット残高")
        expect(by("#funded")).to_contain_text("ステーキング")
        expect(by("#local-retention")).to_contain_text("再起動")
        expect(by("#wallet-page .nav")).to_contain_text("ジャーナル")
        by("#name").fill(" @NewHunter ")
        by("#check-name").click()
        expect(by("#offer")).to_contain_text("1,000.000000000000000001 CAW")
        by("#connect").click()
        expect(by("#account")).to_have_text(fixture["OWNER"])
        expect(by("#gas")).to_contain_text("0.000000000000000256")
        expect(by("#gas")).to_contain_text("ガス代")
        for target in [".amount-line","#offer","#account","#gas","#fee","#funded-amounts","#operation"]:
            protected(target)
        if denied:
            expect(by("#empty-history")).to_contain_text("読み込めません")
            by("#terms-language").select_option("en")
            expect(by("#empty-history")).to_contain_text("unavailable")
            assert not errors and page.evaluate("unexpected")==[],errors
            print("PASS storage unavailable", browser_name, width,flush=True)
            return
        by("#review").click()
        expect(by("#quote")).to_contain_text("@newhunter")
        expect(by("#approve")).to_be_enabled()
        by("#terms-language").select_option("en")
        expect(by("#quote")).to_be_empty()
        expect(by("#approve")).to_be_disabled()
        expect(by("#register")).to_be_disabled()
        expect(by("#status")).to_contain_text("Review the action again")
        expect(by("#gas")).to_contain_text("0.000000000000000256")
        by("#name").fill("first")
        expect(by("#funded-owner")).to_contain_text("Your account")
        by("#operation").select_option("deposit")
        by("#argument").fill(AMOUNT)
        by("#inspect-action").click()
        expect(by("#sign-action")).to_be_enabled()
        by("#terms-language").select_option("ja")
        expect(by("#terms")).to_be_empty()
        expect(by("#sign-action")).to_be_disabled()
        expect(by("#argument")).to_have_value(AMOUNT)
        expect(by("#funded-owner")).to_contain_text("このウォレットが所有")
        expect(by("#funded-credit")).to_have_text("42,000")
        expect(by("#balance")).to_have_text("90,000")
        fit("wallet")
        picture("wallet",".account-grid")
        page.evaluate("location.hash='feed'")
        post=by("article[data-hash='"+ORIGINAL+"']")
        expect(post.locator(".post-text")).to_have_text(BODY)
        expect(post.locator(".post-text em")).to_have_count(0)
        expect(by("#feed-language")).to_have_value("ja")
        expect(by("#page-title")).to_have_text("狩人の日誌")
        expect(by("#wallet-caption")).to_contain_text("90,000 CAW")
        expect(by("#topic")).to_contain_text("42,000 CAW")
        for target in ["#wallet-caption",".rates","#topic","#timeline .tools","#cost",".post-text"]:
            protected(target)
        expect(post.locator("[data-op=like]")).to_contain_text("いいね")
        expect(post.locator("[data-op=like] .exact-cost")).to_have_text("2,000 CAW")
        expect(post.locator("[data-op=recaw] .exact-cost")).to_have_text("4,000 CAW")
        post.scroll_into_view_if_needed()
        expect(post.locator(".post-art")).to_contain_text("署名された参照情報")
        expect(post.locator("img")).to_have_count(0)
        expect(by("article[data-hash='0x"+"d"*64+"'] [data-unlinked]")).to_contain_text("結び付けられません")
        expect(by("article[data-hash='0x"+"d"*64+"'] .post-text")).to_contain_text(MISSING)
        absent=by("article[data-hash='0x"+"e"*64+"']")
        expect(absent.locator("[data-unlinked]")).to_be_visible()
        expect(absent.locator("[data-op]")).to_have_count(0)
        same=by("article[data-hash='0x"+"1"*64+"']")
        unknown=by("article[data-hash='0x"+"2"*64+"']")
        expect(same.locator("[data-owner]")).to_contain_text(HOLDER)
        expect(same.locator("[data-owner-changed]")).to_have_count(0)
        expect(unknown.locator("[data-owner]")).to_have_text("現在の所有者を取得できません")
        expect(unknown.locator("[data-owner-changed]")).to_have_count(0)
        absent.locator("summary").click()
        expect(absent.locator("[data-recipient]")).to_have_text(
            "報酬を受け取ったユーザー名 · 受け取ったユーザー名はこの記録にありません（今の所有者とは限りません） · 2000 CAW")
        fit("missing payee")
        absent.locator("summary").click()
        shared=by("article[data-hash='0x"+"c"*64+"']")
        shared.locator("summary").click()
        expect(shared.locator("[data-writer]")).to_have_text("元の投稿者（投稿時のウォレット） · "+WRITER)
        expect(shared.locator("[data-owner]")).to_have_text("@second の今の所有者（ウォレット） · "+HOLDER)
        expect(shared.locator("[data-owner-changed]")).to_have_text("投稿時と今で @second の所有者のウォレットが異なります。")
        expect(shared.locator("[data-recipient]")).to_have_text("報酬を受け取ったユーザー名 · @second · 2000 CAW")
        protected("[data-recipient]")
        expect(shared.locator("[data-recipient]")).not_to_contain_text(WRITER)
        fit("roles")
        picture("roles","article[data-hash='0x"+"c"*64+"']")
        by("#body").fill(DRAFT)
        by("#feed-language").select_option("en")
        expect(by("#page-title")).to_have_text("Hunter’s Journal")
        expect(shared.locator("[data-writer]")).to_have_text("Original writer (wallet at publication) · "+WRITER)
        expect(shared.locator("[data-owner]")).to_have_text("Current owner of @second (wallet) · "+HOLDER)
        expect(shared.locator("[data-owner-changed]")).to_contain_text("@second has a different owner wallet now")
        expect(shared.locator("[data-recipient]")).to_have_text("Username that received the reward · @second · 2000 CAW")
        expect(absent.locator("[data-recipient]")).to_have_text(
            "Username that received the reward · This record omits the username. Don’t assume the current owner received the reward. · 2000 CAW")
        expect(same.locator("[data-owner-changed]")).to_have_count(0)
        expect(unknown.locator("[data-owner]")).to_have_text("Current owner unavailable")
        expect(unknown.locator("[data-owner-changed]")).to_have_count(0)
        expect(by("#body")).to_have_value(DRAFT)
        expect(by("#terms-language")).to_have_value("en")
        expect(post.locator(".post-text")).to_have_text(BODY)
        post.scroll_into_view_if_needed()
        expect(post.locator(".post-art")).to_contain_text("unavailable or different")
        expect(post.locator("img")).to_have_count(0)
        assert len(images)>=2
        post.locator("[data-op=reply]").click()
        expect(by("#reply-to")).to_contain_text("69 characters")
        by("#body").fill("first reply")
        by("#feed-language").select_option("ja")
        expect(by("#reply-to")).to_contain_text("69 文字")
        expect(by("#body")).to_have_value("first reply")
        expect(by("#count")).to_contain_text("351")
        by("#cancel-reply").click()
        expect(by("#body")).to_have_value(DRAFT)
        fit("reply")
        page.evaluate("location.hash='profile/second'")
        expect(by(".bio")).to_contain_text("42.000000000000000001")
        expect(by(".bio")).to_contain_text("ステーキング")
        expect(by(".bio [data-op=follow]")).to_contain_text("30,000 CAW")
        wide=by(".bio .name-funds .precise dd")
        expect(wide).to_have_count(1)
        assert wide.evaluate("el=>el.offsetHeight<parseFloat(getComputedStyle(el).fontSize)*2")
        cards=by(".bio .name-funds > div")
        # The two short earnings sit side by side even when the balance needs its own row.
        assert cards.evaluate_all("""els => {
          const [a,b,c,d] = els.map(e=>e.getBoundingClientRect());
          // Firefox can return 525 and 524.9999847412109 for one grid edge.
          const aligned = (x,y) => Math.abs(x-y)<0.05;
          return aligned(a.width,b.width) && aligned(a.left,b.left) &&
                 b.top>=a.bottom && c.top>=b.bottom && aligned(c.top,d.top) &&
                 aligned(c.left,a.left) && aligned(d.right,a.right) &&
                 c.right<d.left && aligned(c.width,d.width);
        }""")
        fit("profile")
        picture("profile",".bio")
        assert page.evaluate("unexpected")==[]
        page.goto(URL+"/checkpoint/following?from=wallet#name=first")
        expect(by("#watch-language")).to_have_value("ja")
        expect(by("#name")).to_have_value("first")
        by("form button[type=submit]").click()
        expect(by(".payout strong")).to_have_text(AMOUNT+" CAW")
        expect(by("#items blockquote")).to_have_text(BODY)
        expect(by("#items .actions a").first).to_have_text("いいね")
        expect(by("#status")).to_contain_text("ローカルの最新ブロック")
        by("#items summary").click()
        expect(by("#items details")).to_contain_text(WRITER)
        protected("#items details")
        fit("receipt")
        picture("following","#items")
        by("#watch-language").select_option("en")
        expect(by("#status")).to_contain_text("1 verified")
        expect(by("#items details")).to_have_attribute("open","")
        expect(by(".payout strong")).to_have_text(AMOUNT+" CAW")
        expect(by("#items .actions a").first).to_have_text("Like")
        assert len(feeds)==1
        # A subsequent response has lost the post. The old payout must disappear.
        head.update(head="0x"+"5"*64,height=9)
        report.update(head,items=[])
        expect(by(".unresolved")).to_contain_text("No current payout verified",timeout=20000)
        expect(by(".payout")).to_have_count(0)
        by("#watch-language").select_option("ja")
        expect(by(".unresolved")).to_contain_text("確認できていません")
        expect(by(".unresolved code")).to_have_text(ORIGINAL)
        assert len(feeds)==2
        by("#stop").click()
        expect(by("#items")).to_be_empty()
        expect(by("#state")).to_have_text("準備完了")
        assert not errors and page.evaluate("unexpected")==[],errors
        print("PASS",browser_name,browser.version,width,height,"wallet feed replies roles media watch",flush=True)
    except Exception:
        print("Diagnostics",errors,by("#status").all_text_contents(),by("#sync-state").all_text_contents(),
              page.evaluate("unexpected"),flush=True)
        raise
    finally:
        context.close()


if __name__=="__main__":
    with sync_playwright() as p:
        for engine in os.environ.get("CAW_UI_ENGINES","chromium").split(","):
            assert engine in ("chromium","firefox","webkit")
            with getattr(p,engine).launch() as browser:
                for width,height in [(390,844),(820,1180),(1440,900)]:
                    check(browser,width,height,os.environ.get("CAW_CAPTURE"))
                check(browser,390,844,denied=True)
