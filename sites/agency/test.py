"""Read the disposable Lantern copy with Chromium offline."""
from argparse import ArgumentParser
from hashlib import sha256
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

parser = ArgumentParser()
parser.add_argument("build", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
root = args.build.resolve()
output = args.output.resolve()
output.mkdir(exist_ok=True)
tech = "cawmmunity.tech"
codes = "cawmmunity.codes"


def check_inventory(directory):
    results = {}
    for row in (directory / "SHA256SUMS").read_text().splitlines():
        digest, path = row.split("  ")
        assert path not in results
        assert sha256((directory / path).read_bytes()).hexdigest() == digest, path
        results[path] = digest
    return results


before = check_inventory(root / "lantern/preview")
after = check_inventory(root / "preview")
assert len(before) == 158 and len(after) == 160
assert {p for p in before if before[p] != after[p]} == {f"{s}/index.html" for s in (tech, codes)}
assert after[f"{tech}/questions.html"] == after[f"{codes}/questions.html"]
print("Verified both inventories and all 156 untouched files", flush=True)


def fit(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.locator("article:visible").evaluate("el => el.scrollWidth <= el.clientWidth")


def exercise(browser, site, width):
    page = browser.new_page(offline=True, has_touch=width < 600,
                            viewport={"width": width, "height": 900},
                            reduced_motion="reduce")
    page.set_default_timeout(7000)
    errors, requests = [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto((root / "preview" / site / "index.html").as_uri())
    entry = "05" if site == tech else "01"
    trigger = page.locator(f'a[href="questions.html#q{entry}"]')
    expect(trigger).to_have_count(1)
    page.on("request", lambda request: requests.append(request.url))
    trigger.tap() if width < 600 else trigger.click()
    expect(page.locator("article:visible")).to_have_count(1)
    expect(page.locator("article:visible")).to_have_id("q"+entry)
    assert page.evaluate("document.fonts.check('500 24px Cinzel')")
    page.mouse.move(0,0)
    expect(page.locator("header")).to_be_in_viewport()
    page.screenshot(path=output / f"{site}-{width}.png")
    for i in range(1, 15):
        ident = f"q{i:02}"
        if width <= 820:
            page.locator("#choose select").select_option(ident)
        else:
            page.locator(f'#index a[href="#{ident}"]').click()
        article = page.locator("article:visible")
        expect(article).to_have_id(ident)
        expect(article.locator(".tag")).to_contain_text("Open")
        for detail in article.locator("summary").all():
            detail.click()
        expect(article.locator("blockquote").first).to_be_visible()
        expect(article.locator("details").last).to_contain_text("What the trial proposes")
        assert "undefined" not in article.inner_text()
        if i in [1, 2]:
            article.locator("select").select_option("1,000,000,000,000")
            expect(article.locator("[data-amount]")).to_have_text("1,000,000,000,000")
            expect(article.locator("dd").first).to_have_text("0x"+"0"*40)
            expect(article.locator("dd").last).to_have_text("0xdEAD000000000000000042069420694206942069")
        if i in [5, 6]:
            for n in [1, 5, 10, 100]:
                article.locator("select").select_option(str(n))
                amounts = [int(txt.replace(",", "")) for txt in article.locator("td").all_inner_texts()]
                expected = [2000, 0, 1600, 400] if i == 5 else [4000, 0, 2000, 2000]
                assert amounts == [n * value for value in expected], amounts
        fit(page)
        for detail in article.locator("summary").all():
            detail.click()
    page.locator("article:visible nav a").last.press("Enter")
    expect(page.locator("#q01")).to_be_focused()
    page.go_back()
    expect(page.locator("#q14")).to_be_visible()
    page.locator("footer summary").first.click()
    expect(page.locator("footer")).to_contain_text("R2 text has unverified authorship")
    fit(page)
    assert not errors, errors
    assert len(requests) == 1 and requests[0].split("#")[0].endswith("/questions.html"), requests
    print("PASS", site, width, "all 14 questions, amounts, source excerpts, keyboard, no subrequests", flush=True)
    page.context.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch()
    for site, width in [(tech, 390), (tech, 1440), (codes, 320), (codes, 820), (codes, 390), (codes, 1440)]:
        exercise(browser, site, width)
    page = browser.new_page(offline=True, java_script_enabled=False, viewport={"width": 320, "height": 800})
    page.goto((root / "preview" / tech / "questions.html").as_uri())
    expect(page.locator("article:visible")).to_have_count(14)
    expect(page.locator("#index a")).to_have_count(14)
    expect(page.locator("select:visible")).to_have_count(0)
    expect(page.locator("#q05")).to_contain_text("Example for one like")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    print("PASS 320 without scripting")
    browser.close()
