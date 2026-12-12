"""Offline Playwright smoke checks for each self-contained static root."""
import argparse
from pathlib import Path

from playwright.sync_api import sync_playwright


def verify_page(page, name):
    assert page.locator("h1").inner_text() == {
        "tech": "community.CAW", "codes": "Developer guide"
    }[name]
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.evaluate("[...document.images].every(img => img.complete && img.naturalWidth)")
    assert page.evaluate("getComputedStyle(document.documentElement).colorScheme === 'dark'")
    assert page.locator("script, form, iframe").count() == 0
    assert page.evaluate("""[...document.links].every(a =>
      a.origin === 'https://github.com' || (a.protocol === 'file:' &&
      (a.pathname !== location.pathname || document.getElementById(a.hash.slice(1)))))""")
    if name == "tech":
        assert page.evaluate("""document.querySelector('#title span').getBoundingClientRect().right
            <= document.querySelector('#title').getBoundingClientRect().right + 1""")
        page.locator(".primary").click()
        assert page.url.endswith("#explore")
        page.locator("label[for=replay]").click()
        assert page.locator(".replay").is_visible()
        assert not page.locator(".original").is_visible()
        page.keyboard.press("ArrowLeft")
        assert page.locator(".original").is_visible()
        assert not page.locator(".replay").is_visible()
    else:
        page.locator('.manual a[href="#evidence"]').click()
        assert page.url.endswith("#evidence")
    for details in page.locator("details").all():
        summary = details.locator("summary")
        if details.get_attribute("open") is not None:
            summary.click()
        summary.click()
        assert details.locator("p").is_visible()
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


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--screenshots", type=Path, help="existing folder outside the site roots")
    args = parser.parse_args()
    with sync_playwright() as pw:
        chromium = pw.chromium.launch()
        for dimensions in [(1440, 900), (390, 844), (320, 640), (820, 1000)]:
            for site in ("tech", "codes"):
                run(chromium, site, *dimensions, args.screenshots)
        chromium.close()
