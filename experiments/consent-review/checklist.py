"""Usage: python3 checklist.py NEW_FILE.html [new-screenshot-directory]
Read an offline build only. No web server, external request or wallet.
"""
import os
from pathlib import Path
import sys

from playwright.sync_api import sync_playwright


def check(browser, url, engine, width, height, output):
    context = browser.new_context(viewport={"width": width, "height": height}, service_workers="block")
    context.route("**/*", lambda r: r.continue_() if r.request.url == url else r.abort())
    try:
        p = context.new_page()
        failures = []
        p.on("request", lambda r: failures.append("network") if not r.url.startswith("file:") else None)
        p.on("pageerror", lambda e: failures.append(str(e)))
        p.on("console", lambda m: failures.append(m.text) if m.type == "error" else None)
        p.goto(url)
        p.wait_for_selector("#rows button", timeout=25000)
        p.set_default_timeout(25000)
        rows = p.locator("#rows button")
        assert rows.count() == 3
        for source in ("0", "1"):
            p.select_option("#sample", source)
            p.uncheck("#extra")
            assert p.inner_text("#total") == "2 of 3 active"
            assert rows.nth(1).get_attribute("aria-disabled") == "true"
            rows.nth(0).click()
            assert "Neither transfer" in p.inner_text("#summary")
            assert "700 trial" in p.inner_text("#summary")
            p.check("#extra")
            assert p.inner_text("#total") == "3 of 3 active"
            rows.nth(0).focus()
            p.keyboard.press("Enter")
            assert "still has" in p.inner_text("#summary")
            rows.nth(2).click()
            assert p.inner_text("#total") == "1 of 3 active"
            assert "is 0 trial" in p.inner_text("#summary")
            rows.nth(1).click()
            assert p.inner_text("#total") == "0 of 3 active"
            assert "Neither transfer" in p.inner_text("#summary")
            p.click("#reset")
            assert p.inner_text("#total") == "3 of 3 active"
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
        p.uncheck("#extra")
        assert p.inner_text("#total") == "2 of 3 active"
        assert not failures, ("interaction", failures[:2])
        assert p.evaluate("getComputedStyle(document.querySelector('article')).borderTopWidth === '1px'")
        # WebKit's screenshot utility injects its own inline style. Keep
        # the page's strict policy intact and test all interactions there.
        if output and engine == "chromium":
            p.evaluate("scrollTo(0,0)")
            p.screenshot(path=output/f"{engine}-{width}.png",full_page=True,caret='initial')
        assert not failures, failures[:2]
        print(engine, width, "both trials, three individual previews and reset passed")
    finally:
        context.close()


if __name__ == "__main__":
    url = Path(sys.argv[1]).resolve(strict=True).as_uri()
    output = Path(sys.argv[2]) if len(sys.argv)>2 else None
    if output:
        output.mkdir(mode=0o700)
    with sync_playwright() as pw:
        for engine in os.getenv("ENGINES", "chromium webkit").split():
            opts = {}
            if engine == "webkit" and os.getenv("WK_DIR"):
                folder = os.environ["WK_DIR"]
                opts.update(executable_path=folder+"/bin/MiniBrowser",env={
                    **os.environ,"WEBKIT_EXEC_PATH":folder+"/bin",
                    "WEBKIT_INJECTED_BUNDLE_PATH":folder+"/lib",
                    "WEBKIT_INSPECTOR_RESOURCES_PATH":folder+"/share"})
            b = getattr(pw,engine).launch(**opts)
            try:
                for size in [(390,844),(820,1180),(1440,900)]:
                    check(b,url,engine,*size,output)
            finally:
                b.close()
