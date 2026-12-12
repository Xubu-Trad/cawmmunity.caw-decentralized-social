"""Offline Playwright smoke checks for each self-contained static root."""
import argparse
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect


PRESETS = ("dream", "xubu", "eileen", "cipher", "gilgamesh", "enkidu", "shiba")


def verify_page(page, name):
    page.wait_for_load_state("load")
    page.evaluate("Promise.all([...document.images].map(img => img.decode()))")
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
    page.wait_for_url((root / (other + ".html")).as_uri())
    verify_page(page, other)
    page.locator('header nav a[href="index.html"]').click()
    page.wait_for_url((root / "index.html").as_uri())
    assert page.url == (root / "index.html").as_uri()
    assert not errors, errors
    page.close()
    print("PASS", home, width)


def local_domains(browser, width=1440, height=900):
    """Serve the two named origins from local files without contacting either host."""
    dist = Path(__file__).resolve().parent / "dist"
    page = browser.new_page(viewport={"width": width, "height": height}, offline=True,
                            service_workers="block", has_touch=width < 600, is_mobile=width < 600)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)

    def serve(route):
        request = urlsplit(route.request.url)
        if request.scheme != "https" or request.netloc not in ("cawmmunity.tech", "cawmmunity.codes"):
            errors.append(route.request.url)
            return route.abort()
        root = dist / request.hostname
        path = (root / (request.path.strip("/") or "index.html")).resolve()
        if not path.is_relative_to(root) or not path.is_file():
            errors.append(route.request.url)
            return route.abort()
        route.fulfill(path=path)

    page.route("**/*", serve)
    return page, errors


def canonical(browser, home):
    other = "codes" if home == "tech" else "tech"
    page, errors = local_domains(browser)
    page.goto("https://cawmmunity." + home + "/")
    scene(page, "dream")
    page.locator(f'header nav a[href="https://cawmmunity.{other}/"]').click(timeout=3000)
    assert page.url == "https://cawmmunity." + other + "/"
    if other == "tech":
        page.locator('a[href="https://cawmmunity.codes/#evidence"]').click()
        assert page.url == "https://cawmmunity.codes/#evidence"
    assert not errors, errors
    page.close()
    print("PASS", home, "simulated canonical URLs")


def scene(page, preset):
    expect(page.locator("html")).to_have_attribute("data-theme", preset)
    selected = page.locator('button[data-preset][aria-pressed="true"]')
    expect(selected).to_have_attribute("data-preset", preset)
    expect(page.locator(".scene figcaption")).to_have_text(selected.text_content())
    img = page.locator("img[data-scene-art]")
    expect(img).to_be_visible()
    src = img.evaluate("""async img => {
      await img.decode();
      const r = img.getBoundingClientRect();
      if (!img.naturalWidth || !img.naturalHeight || r.right <= 0 || r.left >= innerWidth)
        throw Error("Missing or off-screen scene");
      return img.currentSrc;
    }""")
    companion = page.locator(".passage img")
    expect(companion).to_be_visible()
    other = "codes" if urlsplit(src).hostname == "cawmmunity.tech" else "tech"
    companion_src = companion.evaluate("async img => { await img.decode(); return img.currentSrc; }")
    assert companion_src == src.rsplit("/", 1)[0] + f"/{other}-{preset}.webp"
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    return src


def themes(browser, home, width, height):
    page, errors = local_domains(browser, width, height)
    other = "codes" if home == "tech" else "tech"
    start, target = [f"https://cawmmunity.{site}/" for site in (home, other)]
    toggle = page.locator("#theme-toggle")
    dialog = page.get_by_role("dialog")

    def activate(button):
        if width < 600:
            button.tap(timeout=4000)
        else:
            button.click(timeout=4000)

    def choose(preset):
        activate(toggle)
        expect(dialog).to_be_visible()
        expect(dialog.locator("button[data-preset]")).to_have_count(len(PRESETS))
        assert dialog.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
        activate(dialog.locator(f'button[data-preset="{preset}"]'))
        expect(dialog).to_be_hidden()
        return scene(page, preset)

    page.goto(start + "?theme=unknown")
    default = scene(page, "dream")
    assert default == start + f"{home}-dream.webp"
    if home == "tech":
        page.locator('input[name="follow"]').check()
        expect(page.locator("#total")).to_have_text("37,000")
    activate(toggle)
    expect(dialog.locator("button[data-preset] img")).to_have_count(len(PRESETS))
    dialog.evaluate("el => Promise.all([...el.querySelectorAll('img')].map(img => img.decode()))")
    page.keyboard.press("Escape")
    expect(dialog).to_be_hidden()
    assert scene(page, "dream") == default

    artwork = {}
    for preset in (*PRESETS[1:], "dream"):
        src = choose(preset)
        filename = f"{home}-{preset}.webp"
        assert src == start + filename
        image = Path(__file__).resolve().parent / "dist" / urlsplit(start).hostname / filename
        artwork[preset] = sha256(image.read_bytes()).hexdigest()
        expect(page.locator(f'header nav a[href="{target}?theme={preset}"]')).to_have_count(1)
    assert len(set(artwork.values())) == len(PRESETS), artwork
    if home == "tech":
        expect(page.locator("#total")).to_have_text("37,000")

    chosen = choose("xubu")
    page.reload()
    assert scene(page, "xubu") == chosen
    page.goto(start)  # No query parameter should be needed for a returning visitor.
    assert scene(page, "xubu") == chosen
    fragment = "#rehearsal" if home == "tech" else "#explore"
    destination = target + "?theme=xubu" + fragment
    activate(page.locator(f'a.passage[href="{destination}"]'))
    page.wait_for_url(destination, timeout=6000)
    assert scene(page, "xubu") == target + f"{other}-xubu.webp"
    choose("enkidu")
    activate(page.locator(f'header nav a[href="{start}?theme=enkidu"]'))
    page.wait_for_url(start + "?theme=enkidu", timeout=6000)
    scene(page, "enkidu")
    if home == "tech":
        activate(page.locator(f'a[href="{target}?theme=enkidu#evidence"]'))
        page.wait_for_url(target + "?theme=enkidu#evidence", timeout=6000)
        scene(page, "enkidu")
    page.goto(target)
    scene(page, "enkidu")
    assert not errors, errors
    page.close()
    print("PASS", home, width, "seven scenes, persistence and cross-site presets")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--screenshots", type=Path, help="existing folder outside the site roots")
    args = parser.parse_args()
    with sync_playwright() as pw:
        chromium = pw.chromium.launch()
        for site in ("tech", "codes"):
            canonical(chromium, site)
            for dimensions in [(1440, 900), (390, 844)]:
                themes(chromium, site, *dimensions)
        for dimensions in [(1440, 900), (390, 844), (320, 640), (820, 1000)]:
            for site in ("tech", "codes"):
                run(chromium, site, *dimensions, args.screenshots)
        chromium.close()
