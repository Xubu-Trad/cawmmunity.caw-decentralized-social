"""Run python3 test-post-media.py --separate-relay with the funded portal prerequisites."""
import hashlib
import importlib.util
import os
from pathlib import Path
import re
import sys

from playwright.sync_api import expect, sync_playwright

HERE = Path(__file__).resolve().parent
spec = importlib.util.spec_from_file_location("funded", HERE / "test-funded-browser.py")
ui = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ui)


def attach(page, name):
    with page.expect_file_chooser() as picker:
        ui.activate(page, "#choose-photo")
    picker.value.set_files(HERE / "web-art" / name)
    expect(page.locator("#draft-photo")).to_be_visible(timeout=15000)
    expect(page.locator("#photo-status")).to_contain_text("80 characters")
    ui.fits(page)


def check_picture(page, message):
    card = page.locator("article.post").filter(has_text=message).first
    picture = card.locator(".post-art img")
    card.scroll_into_view_if_needed(timeout=45000)
    expect(picture).to_be_visible(timeout=25000)
    assert picture.evaluate("img=>img.naturalWidth>0 && img.naturalWidth<=1800")
    digest = card.locator(".post-art").get_attribute("data-media")
    assert re.fullmatch("[0-9a-f]{64}",digest)
    assert digest in card.locator("details").text_content()
    assert digest not in card.locator(".post-text").text_content()
    ui.fits(page)
    return card, digest


def exercise(browser, deployment):
    writer = deployment.participant(ui.Profiles(browser,1440), "evergreen", 1440)
    phone = deployment.participant(ui.Profiles(browser,390), "nightowl", 390)
    for page, name in [(writer,"evergreen"), (phone,"nightowl")]:
        ui.wallet(page,name)
        ui.wallet_action(page,"deposit",20000)
        ui.activate(page,"#enter-feed")
        expect(page.locator("#active-user")).to_contain_text(name)
    uploads=[]
    writer.on("request",lambda r: uploads.append(r.url) if r.method=="PUT" else None)
    attach(writer,"scene-compose.webp")
    ui.activate(writer, "#remove-photo")
    expect(writer.locator("#publish")).to_be_disabled()
    attach(writer,"dream.webp")
    writer.fill("#body","🌙"*341)
    expect(writer.locator("#publish")).to_be_disabled()
    writer.fill("#body","🌙"*340)
    expect(writer.locator("#publish")).to_be_enabled()
    caption="The workshop at night"
    writer.fill("#body",caption)
    ui.activate(writer,"#publish")
    expect(writer.locator(".photo-check")).to_be_visible()
    ui.activate(writer,"#dismiss")
    assert not uploads
    expect(writer.locator("#draft-photo")).to_be_visible()
    original=ui.post(writer,caption)
    _, digest=check_picture(writer,caption)
    assert uploads==[deployment.url+"/post-media/"+digest]
    expect(writer.locator("#draft-photo")).to_be_hidden()
    phone.reload()
    card, remote=check_picture(phone,caption)
    assert digest==remote
    response=phone.request.get(uploads[0])
    assert response.ok and response.headers["content-type"]=="image/jpeg"
    assert hashlib.sha256(response.body()).hexdigest()==digest
    assert len(response.body())<=400*1024
    rejected=phone.request.put(uploads[0],data=b"invalid",headers={
        "Origin":deployment.url,"Content-Type":"image/jpeg"})
    assert rejected.status==400
    # A reload loses the selected wallet. Reconnect the existing registered name.
    ui.wallet(phone,"nightowl")
    ui.activate(phone,"#connect")
    expect(phone.locator("#balance")).to_have_text("80,000")
    ui.activate(phone,"#enter-feed")
    expect(phone.locator("#active-user")).to_contain_text("nightowl")
    ui.activate(phone,card.locator("[data-op=reply]"))
    expect(phone.locator("#reply-to")).to_contain_text("evergreen")
    attach(phone,"scene-compose.webp")
    phone.fill("#body","x"*272)
    expect(phone.locator("#publish")).to_be_disabled()
    phone.fill("#body","x"*271)
    expect(phone.locator("#publish")).to_be_enabled()
    reply="The view from the writing desk"
    response=ui.post(phone, reply)
    _, digest2=check_picture(phone,reply)
    assert digest!=digest2
    writer.reload()
    check_picture(writer,reply)
    entries=writer.request.get(deployment.url+"/social").json()["items"]
    bodies={entry["post"]["hash"]:entry["post"]["body"] for entry in entries}
    assert bodies[original]==caption+"\n[image:sha256:"+digest+"]"
    assert bodies[response]=="↳ "+original+"\n"+reply+"\n[image:sha256:"+digest2+"]"
    # Present different valid image bytes at the original URL. The browser
    # must keep the signed post visible but decline to show those bytes.
    replacement=writer.request.get(deployment.url+"/post-media/"+digest2).body()
    writer.route(uploads[0],lambda route:route.fulfill(status=200,body=replacement,content_type="image/jpeg"))
    writer.reload()
    changed=writer.locator("article.post").filter(has_text=caption).first
    changed.scroll_into_view_if_needed(timeout=45000)
    expect(changed.locator(".post-art")).to_contain_text("different from the signed reference")
    expect(changed.locator(".post-art img")).to_have_count(0)
    writer.unroute(uploads[0])
    writer.reload()
    check_picture(writer,caption)
    for page,text in [(writer,caption),(phone,reply)]:
        card,_=check_picture(page,text)
        if output:=os.environ.get("CAW_MEDIA_SHOTS"):
            card.evaluate("node=>node.scrollIntoView({block:'center'})")
            page.screenshot(path=Path(output)/f"local-photo-{page.viewport_size['width']}.png")
    print("PASS desktop post and touch reply, digest verification, separate client, reload, mismatched content withheld")


if __name__=="__main__":
    assert "--separate-relay" in sys.argv
    with ui.fresh_chain() as fixture, sync_playwright() as pw:
        browser=pw.chromium.launch()
        try:
            exercise(browser,fixture)
        finally:
            browser.close()
