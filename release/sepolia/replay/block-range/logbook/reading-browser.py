"""Open the public invented offline reading, never a personal recovery file."""
import base64
import hashlib
import json
import os
from pathlib import Path
import re
import sys

from playwright.sync_api import sync_playwright

SAMPLE = base64.b64decode("/9j/2wBDAAMCAgMCAgMDAwMEAwMEBQgFBQQEBQoHBwYIDAoMDAsKCwsNDhIQDQ4RDgsLEBYQERMUFRUVDA8XGBYUGBIUFRT/2wBDAQMEBAUEBQkFBQkUDQsNFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBQUFBT/wAARCAABAAIDASIAAhEBAxEB/8QAFQABAQAAAAAAAAAAAAAAAAAAAAn/xAAUEAEAAAAAAAAAAAAAAAAAAAAA/8QAFAEBAAAAAAAAAAAAAAAAAAAAAP/EABQRAQAAAAAAAAAAAAAAAAAAAAD/2gAMAwEAAhEDEQA/AJVAA//Z")
HASH = hashlib.sha256(SAMPLE).hexdigest()
MARK = "0xc25b1184fc3b83bc16430c881af8daf036bdd6d96840af4ad6323c27ccfc4829"


def check(width, browser, files, engine, output):
    intervals = os.getenv("CHECK_HELD_INTERVALS") == "1"
    ctx = browser.new_context(viewport={"width": width, "height": 870 if width < 600 else 950},
                              reduced_motion="reduce", offline=engine != "webkit", service_workers="block")
    # WebKit's simulated offline mode also blocks file: navigation.
    # Launch inside an isolated namespace and block HTTP independently.
    ctx.route(re.compile(r"^https?://", re.IGNORECASE), lambda route: route.abort())
    page = ctx.new_page()
    blocked, errors = [], []
    page.set_default_timeout(15000)
    page.on("pageerror", lambda _: errors.append("script"))
    page.on("console", lambda m: errors.append("console") if m.type == "error" else None)
    page.on("request", lambda r: blocked.append("outbound")
            if not r.url.startswith(("blob:", "file:")) else None)

    def fits():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        assert not errors and not blocked, (errors, blocked)

    def shoot(tag):
        # Playwright's WebKit screenshot synchronizer injects a style node,
        # even with the caret left alone. Never relax CSP or ignore errors.
        if output and engine != "webkit":
            # Playwright's default caret hiding can insert an inline stylesheet.
            # Keep the page policy intact and capture it exactly as the reader sees it.
            page.screenshot(path=output / f"{engine}-{width}-{tag}.png", caret="initial")
            fits()

    def open_page(name):
        p = files / (name + ".html")
        # A test operator must supply only the freshly produced invented controls.
        src = p.read_text("utf-8")
        token = re.search(r'<template id="view">([A-Za-z0-9+/=]+)</template>', src)[1]
        view = json.loads(base64.b64decode(token, validate=True))
        expected = (17, 24) if intervals else (14, 21)
        assert (view["blocks"], view["receipts"]) == expected and not view["linked"]
        if intervals:
            assert [o["height"] for o in view["checkpoints"]] == [11, 12, 15, 16, 17]
        else:
            assert "checkpoints" not in view
        assert all(p["body"].startswith(("The light above", "↳ 0x", "The lantern has"))
                   for p in view["posts"])
        page.goto(p.resolve().as_uri())
        page.locator("#posts").wait_for()
        assert page.locator("#list article").count() == len(view["posts"])
        assert "Network payer unknown" in page.locator("#record").inner_text()
        fits()
        return view

    view = open_page("mist")
    assert view["blockTimes"][-1][0] == view["blocks"]
    stamp = page.locator("time.stamp").first
    assert stamp.get_attribute("datetime").endswith("Z")
    original_clock = stamp.get_attribute("datetime")
    page.locator("#zone").click()
    assert "UTC" in page.locator("#zone").inner_text()
    assert stamp.get_attribute("datetime") == original_clock
    page.locator("#zone").click()
    assert page.locator("#local-spelling").get_attribute("autocomplete") == "off"
    page.locator("#local-spelling").fill("fern")
    page.locator("#check-name").click()
    assert "No match" in page.locator("#local-result").inner_text()
    assert page.locator("#local-spelling").input_value() == ""
    page.locator("#local-spelling").fill("mist")
    page.locator("#local-spelling").press("Enter")
    assert "@mist" in page.locator("#local-result").inner_text()
    fits()
    page.locator("#locale").click()
    assert "このIDと一致" in page.locator("#local-result").inner_text()
    fits()
    page.locator("#forget-name").click()
    assert "@mist" not in page.locator("body").inner_text()
    page.locator("#local-spelling").fill("mist")
    page.locator("#check-name").click()
    page.evaluate("window.dispatchEvent(new Event('pagehide'))")
    assert "@mist" not in page.locator("body").inner_text()
    assert page.locator("#local-spelling").input_value() == ""
    page.locator("#locale").click()
    fits()
    assert page.locator("#list input[type=file]").count() == 2
    assert page.locator("#list img").count() == 0
    assert page.get_by_text("Image absent.", exact=False).count() == 2
    assert view["posts"][-1]["originalWriter"] != view["owner"]
    assert page.locator("#card-1").get_by_text("Period 1").count() == 1
    assert page.locator("#card-1").get_by_text("Period 3" if intervals else "Period 2").count() == 1
    if intervals:
        page.locator(".held-points summary").click()
        assert page.locator(".history-point").count() == 5
        for i, amount in enumerate(["51,900", "51,900", "45,900", "45,900", "75,900"]):
            row = page.locator(".history-point").nth(i)
            assert amount in row.inner_text()
            assert view["checkpoints"][i]["owner"] in row.inner_text()
        fits()
        shoot("points")
        page.locator(".held-points summary").click()
    shoot("posts")
    page.locator("#find").fill("灯")
    assert page.locator("#list article").count() == 2
    ref = view["posts"][-1]["bookmark"]
    page.locator("#coverage summary").click()
    saved = page.locator("#saved-links")
    assert "Unmatched pictures in local copies 2 / 2" in page.locator("#loss-count").inner_text()
    wrong = ref.replace(ref.split("/")[2], MARK)
    saved.fill(ref + "\n" + wrong + "\n" + ref)
    page.locator("#compare-links").focus()
    page.keyboard.press("Enter")
    assert saved.input_value() == ""
    assert "1 of 2 unique references matched · no match on lines 2" in page.locator("#checked-links").inner_text()
    assert page.locator("#coverage").get_by_text("Line 1 · post 1", exact=True).count() == 1
    assert wrong not in page.locator("#coverage").inner_text()
    fits()
    shoot("references")
    saved.fill("https://example.invalid/" + ref)
    assert not page.locator("#checked-links").inner_text()
    page.locator("#compare-links").click()
    assert "No lines checked" in page.locator("#checked-links").inner_text()
    saved.fill(ref)
    page.locator("#compare-links").click()
    page.locator("#coverage").get_by_text("Line 1 · post 1", exact=True).click()
    assert page.locator("#card-1:focus").count() == 1 and page.locator("#list article").count() == 1
    page.locator("#posts").click()
    page.locator("#find").fill(ref)
    assert page.locator("#list article").count() == 1 and page.locator("#card-1").is_visible()
    page.locator("#find").fill(ref.replace(ref.split("/")[2], MARK))
    assert page.locator("#list article").count() == 0
    assert "Reference unavailable" in page.locator("#list").inner_text()
    page.locator("#find").fill("")
    file = page.locator("#jpeg-1")

    def load(raw, kind, success):
        file.set_input_files({"name": "untrusted.jpg", "mimeType": kind, "buffer": raw})
        text = "Image matches" if success else "Image refused"
        page.locator("#card-1 .media [role=status]", has_text=text).wait_for()
        assert page.locator("#card-1 img").count() == int(success)
        assert "The light above" in page.locator("#card-1").inner_text()

    load(SAMPLE, "image/jpeg", True)
    assert view["posts"][-1]["photo"] == HASH
    page.locator("#card-1 .media button").click()
    assert not page.locator("#card-1 img").count()
    load(SAMPLE+b"\x00", "image/jpeg", False)
    load(b"<svg onload='throw 1'></svg>", "image/svg+xml", False)
    load(bytes(409601), "image/jpeg", False)
    # The second copy is local only. Neither the file name nor a remote
    # location can be used as an image. Decode only after another click.
    packet = {"name": "untrusted.jpg", "mimeType": "image/jpeg", "buffer": SAMPLE}
    invalid = {**packet, "buffer": b"<svg/>"}
    page.locator("#pictures summary").click()
    page.locator("#photo-first").set_input_files([invalid])
    page.locator("#picture-result", has_text="1 skipped").wait_for()
    page.locator("#photo-reserve").set_input_files([packet, packet, invalid])
    page.locator("#picture-result", has_text="1 on reserve only").wait_for()
    assert "Unmatched pictures in local copies 1 / 2" in page.locator("#loss-count").text_content()
    assert "2 skipped" in page.locator("#picture-result").inner_text()
    assert not page.locator("#list img").count()
    assert "untrusted.jpg" not in page.locator("body").inner_text()
    page.locator("#open-local-1").click()
    page.locator("#card-1 img").wait_for()
    fits()
    shoot("reserve")
    page.locator("#photo-first").set_input_files([packet])
    page.locator("#open-reserve-1").wait_for()
    assert not page.locator("#list img").count()
    page.locator("#open-reserve-1").click()
    page.locator("#card-1 img").wait_for()
    page.locator("#photo-first").set_input_files([packet] * 17)
    page.locator("#picture-result", has_text="at most 16").wait_for()
    assert not page.locator("#open-reserve-1").count()
    page.locator("#clear-photos").click()
    assert not page.locator("#open-local-1, #list img").count()
    page.locator("#actions").click()
    assert page.locator("#list article").count() == len(view["actions"])
    assert page.get_by_text("Recipient at action").count() == (3 if intervals else 1)
    if intervals:
        echo = page.locator("#list .action").filter(has=page.get_by_text("reCAW", exact=True))
        assert echo.count() == 1
        addresses = [view["checkpoints"][i]["owner"] for i in (0, 1, 3)]
        assert len(set(addresses)) == 3 and all(addr in echo.inner_text() for addr in addresses)
        assert "2,000 / 2,000 CAW" in echo.inner_text()
    assert "1,600 / 400 CAW" in page.locator("#list").inner_text()
    assert page.get_by_text("Network cost", exact=True).count() == 0
    assert page.evaluate("!document.querySelector('audio,video,iframe,form,a[href]')")
    fits()
    shoot("activity")
    page.locator("#list .action .link").first.click()
    assert page.locator("#card-3:focus,#card-1:focus").count() == 1
    page.locator("#changes").click()
    assert page.locator("#list article").count() == (2 if intervals else 1)
    page.locator("#locale").focus()
    page.keyboard.press("Enter")
    assert page.locator("html").get_attribute("lang") == "ja"
    assert "譲渡先" in page.locator("#list").inner_text()
    if intervals:
        page.locator(".held-points summary").click()
        assert "5 時点" in page.locator(".held-points summary").inner_text()
        assert "未確定分" in page.locator(".held-points").inner_text()
        fits()
        page.locator(".held-points summary").click()
    fits()
    page.locator("#posts").click()
    assert "本文は復元済み" in page.locator("#list").inner_text()
    fits()
    shoot("japanese")
    page.locator("#pictures summary").click()
    page.locator("#photo-reserve").set_input_files([packet])
    page.locator("#picture-result", has_text="予備のみ 1").wait_for()
    page.locator("#open-local-1").focus()
    page.keyboard.press("Enter")
    page.locator("#card-1 img").wait_for()
    fits()
    page.locator("#clear-photos").click()
    other = open_page("fern")
    assert page.locator(".warn").count() == 1
    assert "↳ 0x" in page.locator("#list").inner_text()
    assert other["posts"][0]["reference"] == "unchecked"
    page.locator("#coverage summary").click()
    assert "missing parents 0 · unchecked replies 1" in page.locator("#loss-count").inner_text()
    page.locator("#saved-links").fill(other["posts"][0]["bookmark"])
    page.locator("#locale").click()
    assert page.locator("#saved-links").input_value() == ""
    assert "返信先未照合 1" in page.locator("#loss-count").text_content()
    page.locator("#locale").click()
    assert page.locator(".body[dir=auto]").count() == 2
    page.set_viewport_size({"width": 844 if width == 390 else 390, "height": 560})
    fits()
    assert page.evaluate("!window.name")
    ctx.close()
    print("PASS", engine, browser.version, width, flush=True)


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Enable assertions")
    folder = Path(sys.argv[1])
    output = Path(sys.argv[2]) if len(sys.argv) == 3 else None
    if output:
        output.mkdir(mode=0o700, exist_ok=True)
        if "webkit" in os.getenv("ENGINES", "chromium webkit").split():
            print("WebKit interactions only. Use Chromium for captures under the strict policy.", flush=True)
    with sync_playwright() as pl:
        for engine in os.getenv("ENGINES", "chromium webkit").split():
            for width in (390, 820, 1440):
                with getattr(pl, engine).launch() as browser:
                    check(width, browser, folder, engine, output)
