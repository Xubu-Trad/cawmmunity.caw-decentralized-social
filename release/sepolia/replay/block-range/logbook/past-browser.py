"""Only synthetic data generated during this run. No personal archive path accepted."""
from pathlib import Path
import os
import re
import subprocess
import tempfile
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent


def check(width, browser, files, engine):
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

    for name in ("mist", "fern"):
        for past in (True, False):
            folder, leaf = ("-prior", "past-only.html") if past else ("-full", "private.html")
            page.goto((files / (name + folder) / leaf).as_uri())
            page.locator("#posts").wait_for()
            assert page.locator("#gap").is_visible() == past
            assert page.locator("#record .balances").count() == int(not past)
            assert not page.locator("form,a[href],iframe,audio,video").count()
            for ja in (False, True):
                if ja:
                    page.locator("#locale").focus()
                    page.keyboard.press("Enter")
                page.locator("#posts").click()
                assert page.locator("html").get_attribute("lang") == ("ja" if ja else "en")
                if past:
                    warning = page.locator("#gap").inner_text()
                    assert "11" in warning and "12" in warning
                    assert ("保有者と残高は不明" if ja else "Holder and balance unknown") in page.locator("#record").inner_text()
                    assert "CAW" not in page.locator("#record").inner_text()
                    holder = "ブロック11時点の保有者" if ja else "Holder at block 11"
                else:
                    holder = "復元時の保有者" if ja else "Holder at recovery"
                page.locator("#coverage summary").click()
                saved = page.locator("#saved-links")
                exact = page.locator("#list .info .mono").nth(1).text_content()
                assert exact.startswith("caw1/")
                saved.fill(exact + "\n" + exact[:-2] + ("01" if exact[-2:] == "00" else "00"))
                page.locator("#compare-links").click()
                state = page.locator("#checked-links").inner_text()
                assert ("一致した参照 1 / 2" if ja else "1 of 2 unique references matched") in state
                assert (("過去の履歴のみ" if ja else "earlier history only") in state) == past
                assert saved.input_value() == ""
                fits()
                page.locator("#coverage summary").click()
                assert holder in page.locator("#list").inner_text()
                assert ("投稿時の執筆者" if ja else "Original writer") in page.locator("#list").inner_text()
                fits()
                page.locator("#find").fill("caw1/not-this-publication")
                assert not page.locator("#list article").count()
                assert ("この履歴には参照先" if ja else "No other post") in page.locator("#list").inner_text()
                page.locator("#find").fill("")
                page.locator("#actions").click()
                assert ("実行時の受取人" if ja else "Recipient at action") in page.locator("#list").inner_text()
                assert holder in page.locator("#list").inner_text()
                fits()
                page.locator("#changes").click()
                assert page.locator("#list article").count() == int(name == "mist" and not past)
                fits()
    ctx.close()
    print("Invented earlier and complete history", engine, browser.version, width, flush=True)


if __name__ == "__main__":
    if not __debug__:
        raise SystemExit("Enable assertions")
    with tempfile.TemporaryDirectory(prefix="past-page-") as root:
        example = Path(root).resolve()
        subprocess.run(["node", "past-drill.mjs", str(example)], cwd=HERE, check=True, timeout=900)
        with sync_playwright() as pl:
            for engine in os.getenv("ENGINES", "chromium webkit").split():
                with getattr(pl, engine).launch() as browser:
                    for width in (390, 820, 1440):
                        check(width, browser, example, engine)
