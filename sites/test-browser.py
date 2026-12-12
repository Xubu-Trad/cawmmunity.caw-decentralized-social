"""Offline Playwright smoke checks for each self-contained static root."""
import argparse
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect


def verify_page(page, name):
    assert " ".join(page.locator("h1").inner_text().split()) == {
        "tech": "CAW A Hunter’s Dream", "codes": "Developer guide"
    }[name]
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.evaluate("[...document.images].every(img => img.complete && img.naturalWidth)")
    assert page.evaluate("getComputedStyle(document.documentElement).colorScheme === 'dark'")
    assert page.locator("form, iframe").count() == 0
    assert page.locator('script[src="tools.js"]').count() == 1
    assert page.evaluate("""[...document.links].every(a =>
      a.origin === 'https://github.com' || (a.protocol === 'file:' &&
      (a.pathname !== location.pathname || document.getElementById(a.hash.slice(1)))))""")
    if name == "tech":
        assert page.evaluate("""document.querySelector('#title span').getBoundingClientRect().right
            <= document.querySelector('#title').getBoundingClientRect().right + 1""")
        page.locator(".primary").click()
        assert page.url.endswith("#explore")
        assert page.locator("#total").inner_text() == "7,000"
        for action in ["recaw", "follow"]:
            page.locator(f'input[name="{action}"]').check()
        assert page.locator("#direct").inner_text() == "27,600"
        assert page.locator("#pool").inner_text() == "13,400"
        assert page.locator("#total").inner_text() == "41,000"
        for box in page.locator('.choices input').all():
            box.uncheck()
        assert page.locator("#total").inner_text() == "0"
        page.locator("label[for=replay]").click()
        assert page.locator(".replay").is_visible()
        assert not page.locator(".original").is_visible()
        page.keyboard.press("ArrowLeft")
        assert page.locator(".original").is_visible()
        assert not page.locator(".replay").is_visible()
    else:
        page.locator('.manual a[href="#evidence"]').click()
        assert page.url.endswith("#evidence")
        sample = Path(__file__).resolve().parent.parent / "integration/local-console/registration/samples/peer-check/located.json"
        page.locator("#packet").set_input_files(sample)
        page.locator('#verify output', has_text='Match.').wait_for(timeout=3000)
        for data, message in [(b'{}', 'Different file'), (b' ' * 1048577, 'File too large')]:
            page.locator("#packet").set_input_files({"name": "sample.json", "mimeType": "application/json", "buffer": data})
            page.locator('#verify output', has_text=message).wait_for(timeout=3000)
        page.locator("pre button").first.click()
        expect(page.locator("pre button").first).not_to_have_text("Copy", timeout=2000)
    for details in page.locator("details").all():
        summary = details.locator("summary")
        if details.get_attribute("open") is not None:
            summary.click()
        summary.click()
        assert all(p.is_visible() for p in details.locator("p").all())
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def run(browser, home, width, height, screenshots):
    root = Path(__file__).resolve().parent / "dist" / ("cawmmunity." + home)
    page = browser.new_page(viewport={"width": width, "height": height},
                            has_touch=width < 600, is_mobile=width < 600, offline=True)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("request", lambda r: errors.append(r.url) if not r.url.startswith("file:") else None)
    page.goto((root / "index.html").as_uri())
    if screenshots and width in (390, 1440):
        page.screenshot(path=screenshots / f"cawmmunity-{home}-{width}.png", full_page=True)
    verify_page(page, home)
    other = "codes" if home == "tech" else "tech"
    page.locator(f'header nav a[href="{other}.html"]').click()
    verify_page(page, other)
    page.locator('header nav a[href="index.html"]').click()
    assert page.url == (root / "index.html").as_uri()
    assert not errors, errors
    page.close()
    print("PASS", home, width)


def canonical(browser, home):
    """Use local files for all requests. No DNS or real host is involved."""
    dist = Path(__file__).resolve().parent / "dist"
    other = "codes" if home == "tech" else "tech"
    page = browser.new_page()
    errors = []

    def serve(route):
        request = urlsplit(route.request.url)
        if request.hostname not in ("cawmmunity.tech", "cawmmunity.codes"):
            errors.append(route.request.url)
            return route.abort()
        path = dist / request.hostname / (request.path.strip("/") or "index.html")
        route.fulfill(path=path)

    page.route("**/*", serve)
    page.goto("https://cawmmunity." + home + "/")
    page.locator(f'header nav a[href="https://cawmmunity.{other}/"]').click(timeout=3000)
    assert page.url == "https://cawmmunity." + other + "/"
    if other == "tech":
        page.locator('a[href="https://cawmmunity.codes/#evidence"]').click()
        assert page.url == "https://cawmmunity.codes/#evidence"
    assert not errors, errors
    page.close()
    print("PASS", home, "simulated canonical URLs")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--screenshots", type=Path, help="existing folder outside the site roots")
    args = parser.parse_args()
    with sync_playwright() as pw:
        chromium = pw.chromium.launch()
        for site in ("tech", "codes"):
            canonical(chromium, site)
        for dimensions in [(1440, 900), (390, 844), (320, 640), (820, 1000)]:
            for site in ("tech", "codes"):
                run(chromium, site, *dimensions, args.screenshots)
        chromium.close()
