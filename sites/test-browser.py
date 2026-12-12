"""Offline Playwright smoke checks for each self-contained static root."""
import argparse
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect


PRESETS = ("dream", "xubu", "eileen", "cipher", "gilgamesh", "enkidu", "shiba")


def press(control, width):
    if width < 600:
        control.tap(timeout=6000)
    else:
        control.click(timeout=6000)


def capture(page, folder, label):
    if folder:
        page.screenshot(path=folder / (label + ".png"))


def verify_page(page, name):
    page.wait_for_load_state("load")
    page.evaluate("Promise.all([...document.images].map(img => img.decode()))")
    assert " ".join(page.locator("h1:visible").inner_text().split()) == {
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
        expect(page.locator("#caw-intro")).to_be_hidden()
        assert page.evaluate("""document.querySelector('#title span').getBoundingClientRect().right
            <= document.querySelector('#title').getBoundingClientRect().right + 1""")
        page.locator('a.primary[href="#explore"]').click()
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
                            has_touch=width < 600, is_mobile=width < 600, offline=True,
                            reduced_motion="reduce")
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


def local_domains(browser, width=1440, height=900, *, motion=False):
    """Serve the two named origins from local files without contacting either host."""
    dist = Path(__file__).resolve().parent / "dist"
    page = browser.new_page(viewport={"width": width, "height": height}, offline=True,
                            reduced_motion="no-preference" if motion else "reduce",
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
    page.wait_for_url("https://cawmmunity." + other + "/", timeout=6000)
    if other == "tech":
        page.locator('a[href="https://cawmmunity.codes/#evidence"]').click()
        page.wait_for_url("https://cawmmunity.codes/#evidence", timeout=6000)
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


def themes(browser, home, width, height, screenshots):
    page, errors = local_domains(browser, width, height)
    other = "codes" if home == "tech" else "tech"
    start, target = [f"https://cawmmunity.{site}/" for site in (home, other)]
    toggle = page.locator("#theme-toggle")
    dialog = page.get_by_role("dialog")

    def choose(preset):
        press(toggle, width)
        expect(dialog).to_be_visible()
        expect(dialog.locator("button[data-preset]")).to_have_count(len(PRESETS))
        assert dialog.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
        press(dialog.locator(f'button[data-preset="{preset}"]'), width)
        expect(dialog).to_be_hidden()
        return scene(page, preset)

    page.goto(start + "?theme=unknown")
    default = scene(page, "dream")
    assert default == start + f"{home}-dream.webp"
    if home == "tech":
        page.locator('input[name="follow"]').check()
        expect(page.locator("#total")).to_have_text("37,000")
    press(toggle, width)
    expect(dialog.locator('button[data-preset="eileen"]')).to_have_text("teh crow")
    expect(dialog.locator("button[data-preset] img")).to_have_count(len(PRESETS))
    dialog.evaluate("el => Promise.all([...el.querySelectorAll('img')].map(img => img.decode()))")
    capture(page, screenshots, f"{home}-{width}-themes")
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
    press(page.locator(f'a.passage[href="{destination}"]'), width)
    page.wait_for_url(destination, timeout=6000)
    assert scene(page, "xubu") == target + f"{other}-xubu.webp"
    choose("enkidu")
    press(page.locator(f'header nav a[href="{start}?theme=enkidu"]'), width)
    page.wait_for_url(start + "?theme=enkidu", timeout=6000)
    scene(page, "enkidu")
    if home == "tech":
        press(page.locator(f'a[href="{target}?theme=enkidu#evidence"]'), width)
        page.wait_for_url(target + "?theme=enkidu#evidence", timeout=6000)
        scene(page, "enkidu")
    page.goto(target)
    scene(page, "enkidu")
    assert not errors, errors
    page.close()
    print("PASS", home, width, "seven scenes, persistence and cross-site presets")


def hunter(browser, home, width, height, screenshots):
    page, errors = local_domains(browser, width, height)
    other = "codes" if home == "tech" else "tech"
    start, target = [f"https://cawmmunity.{site}/" for site in (home, other)]
    toggle = page.locator("#theme-toggle")
    dialog = page.get_by_role("dialog")
    unlock = dialog.locator('button[data-unlock="hunter"]')
    earned = dialog.locator('button[data-preset="hunter"]')

    def color():
        return page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--neon').trim()")

    page.goto(start + "?theme=hunter")
    scene(page, "dream")  # The name on its own cannot skip the five presses.
    original = color()
    press(toggle, width)
    expect(unlock).to_be_visible()
    expect(unlock).to_contain_text("Press 5 times to unlock")
    if width >= 600:
        page.keyboard.press("5")
        expect(unlock).to_contain_text("4 more to unlock")
        page.keyboard.press("Escape")
        press(toggle, width)
        expect(unlock).to_contain_text("Press 5 times to unlock")
    for remaining in (4, 3, 2, 1):
        press(unlock, width)
        expect(unlock).to_contain_text(f"{remaining} more to unlock")
        expect(dialog).to_be_visible()
        expect(earned).to_have_count(0)
        expect(page.locator("html")).to_have_attribute("data-theme", "dream")
    press(unlock, width)
    expect(dialog).to_be_hidden()
    assert scene(page, "hunter") == start + f"{home}-hunter.webp"
    expect(page.locator(".scene figcaption")).to_have_text("Male Alt")
    assert color() and color() != original
    capture(page, screenshots, f"{home}-{width}-hunter")

    page.goto(start)
    scene(page, "hunter")
    press(toggle, width)
    expect(unlock).to_have_count(0)
    expect(dialog.locator("button[data-preset]")).to_have_count(len(PRESETS) + 1)
    press(dialog.locator('button[data-preset="dream"]'), width)
    scene(page, "dream")
    assert "sigil" not in page.url
    press(toggle, width)
    press(earned, width)
    scene(page, "hunter")
    destination = target + "?theme=hunter&sigil=5"
    press(page.locator(f'header nav a[href="{destination}"]'), width)
    page.wait_for_url(destination, timeout=6000)
    assert scene(page, "hunter") == target + f"{other}-hunter.webp"
    page.goto(target)
    scene(page, "hunter")
    assert not errors, errors
    page.close()
    print("PASS", home, width, "five presses, saved unlock and companion artwork")


def opening(browser, width, height, screenshots):
    page, errors = local_domains(browser, width, height, motion=True)
    intro, canvas = page.locator("#caw-intro"), page.locator("#caw-intro canvas")
    # Freeze the browser clock before load so even a slow renderer samples
    # the same moments of the real requestAnimationFrame sequence.
    epoch = datetime(2026, 1, 1, tzinfo=timezone.utc)
    page.clock.install(time=epoch)
    page.clock.pause_at(epoch + timedelta(seconds=30))
    page.goto("https://cawmmunity.tech/?theme=enkidu", wait_until="domcontentloaded")
    expect(page.locator("html")).to_have_attribute("data-theme", "enkidu")
    expect(intro).to_be_visible()
    expect(canvas).to_be_visible()
    expect(page.locator("#skip-intro")).to_be_visible()
    assert intro.evaluate("""el => {
      const rect = el.getBoundingClientRect();
      return getComputedStyle(el).position === 'fixed' && rect.left <= 0 && rect.top <= 0 &&
             rect.right >= innerWidth - 1 && rect.bottom >= innerHeight - 1;
    }""")
    frames = set()
    prior = 0
    for phase, ms in (("digital", 900), ("stone", 2500), ("smoke", 3580)):
        page.clock.fast_forward(ms - prior)
        prior = ms
        expect(intro).to_have_attribute("data-phase", phase, timeout=7000)
        if phase == "digital":
            # Check the rendered color, allowing for gradients and antialiasing.
            assert canvas.evaluate("""c => {
              const ink = getComputedStyle(document.documentElement).getPropertyValue('--neon').trim();
              const [r, g, b] = ink.slice(1).match(/../g).map(x => parseInt(x, 16));
              const pixels = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
              let count = 0;
              for (let i = 0; i < pixels.length; i += 4) {
                if (Math.abs(pixels[i] - r) < 24 && Math.abs(pixels[i+1] - g) < 24 &&
                    Math.abs(pixels[i+2] - b) < 24) count++;
              }
              return count > 100;
            }""")
        frame = page.screenshot()
        frames.add(sha256(frame).hexdigest())
        if screenshots:
            (screenshots / f"tech-{width}-{phase}.png").write_bytes(frame)
    assert len(frames) == 3
    page.clock.resume()
    expect(intro).to_be_hidden(timeout=7000)
    scene(page, "enkidu")
    press(page.locator("#replay-intro"), width)
    expect(intro).to_be_visible()
    press(page.locator("#skip-intro"), width)
    expect(intro).to_be_hidden()
    scene(page, "enkidu")
    page.emulate_media(reduced_motion="reduce")
    page.reload()
    expect(intro).to_be_hidden()
    scene(page, "enkidu")
    assert not errors, errors
    page.close()
    print("PASS", "tech", width, "full-screen phases, automatic reveal, replay, skip and reduced motion")


def destinations(browser, width, height, screenshots):
    page, errors = local_domains(browser, width, height, motion=True)
    start = "https://cawmmunity.tech/?theme=xubu"
    journal, boards = page.locator("#journal"), page.locator("#boards")

    def route(control, path):
        press(control, width)
        page.wait_for_url(start + "#" + path, timeout=6000)
        expect(page.locator("h1:visible")).to_have_count(1)
        expect(page.locator("#caw-intro")).to_be_hidden()
        expect(page.locator("html")).to_have_attribute("data-theme", "xubu")
        if path != "top":
            panel = journal if path.startswith("journal") else boards
            banner = panel.locator(".reader-banner img")
            expect(banner).to_be_visible()
            art = "tech" if path.startswith("journal") else "codes"
            assert banner.evaluate("async img => { await img.decode(); return img.currentSrc; }").endswith(
                f"/{art}-xubu.webp")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    page.goto(start + "#explore")
    route(page.locator('header a[href="#journal"]'), "journal")
    expect(journal.locator("h1")).to_have_text("Hunter’s Journal")
    expect(journal).to_contain_text("Read-only")
    expect(journal.locator("[data-entry]")).to_have_count(4)
    capture(page, screenshots, f"tech-{width}-journal")
    route(journal.locator('a[href="#journal/seed-post"]').first, "journal/seed-post")
    expect(journal.locator("h1")).to_have_text("Post by @pioneer")
    route(journal.locator('a[href="#journal/author/pioneer"]').first, "journal/author/pioneer")
    expect(journal.locator("h1")).to_have_text("@pioneer")
    route(journal.locator('a[href="#journal/thread"]'), "journal/thread")
    expect(journal.locator("[data-entry]")).to_have_count(3)
    expect(journal).to_contain_text("Who else is testing the feed today?")
    route(journal.locator('a[href="#journal/receiver"]'), "journal/receiver")
    expect(journal.locator("[data-entry]")).to_have_count(2)
    route(journal.locator('a[href="#journal/receiver-post"]').first, "journal/receiver-post")
    expect(journal).to_contain_text("2,000")
    expect(journal).to_contain_text("3,000")
    route(journal.locator('a[href="#journal/receiver"]'), "journal/receiver")
    route(journal.locator('a[href="#journal/receiver-limit"]'), "journal/receiver-limit")
    expect(journal.locator('[data-body="receiver-limit"]')).to_have_text("A" * 420)
    route(journal.locator(".reader-home"), "top")
    scene(page, "xubu")

    route(page.locator('header a[href="#boards"]'), "boards")
    expect(boards.locator("h1")).to_have_text("Hunter’s Boards")
    topics = boards.locator("a[data-topic]:visible")
    expect(topics).to_have_count(29)
    assert len(set(topics.evaluate_all("links => links.map(a => a.dataset.topic)"))) == 29
    capture(page, screenshots, f"tech-{width}-boards")
    boards.locator("#board-search").fill("Archives")
    expect(topics).to_have_count(1)
    route(boards.locator('a[data-topic="archive"]'), "boards/archive")
    expect(boards.locator("h1")).to_have_text("The Archives")
    page.reload()
    expect(page.locator("#caw-intro")).to_be_hidden()
    expect(boards.locator("h1")).to_have_text("The Archives")
    route(boards.locator('a[href="#boards"]'), "boards")
    route(boards.locator('a[data-topic="feed"]'), "journal")
    expect(journal.locator("h1")).to_have_text("Hunter’s Journal")
    assert not errors, errors
    page.close()
    print("PASS", "tech", width, "Journal, profile, thread, sample receipts, board filtering and deep links")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--screenshots", type=Path, help="existing folder outside the site roots")
    args = parser.parse_args()
    with sync_playwright() as pw:
        chromium = pw.chromium.launch()
        for site in ("tech", "codes"):
            canonical(chromium, site)
            for dimensions in [(1440, 900), (390, 844)]:
                themes(chromium, site, *dimensions, args.screenshots)
                hunter(chromium, site, *dimensions, args.screenshots)
        for dimensions in [(1440, 900), (390, 844)]:
            opening(chromium, *dimensions, args.screenshots)
            destinations(chromium, *dimensions, args.screenshots)
        for dimensions in [(1440, 900), (390, 844), (320, 640), (820, 1000)]:
            for site in ("tech", "codes"):
                run(chromium, site, *dimensions, args.screenshots)
        chromium.close()
