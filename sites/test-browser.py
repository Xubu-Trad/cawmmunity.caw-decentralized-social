"""Offline Playwright smoke checks for each self-contained static root."""
import argparse
from datetime import datetime, timedelta, timezone
from hashlib import sha256
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright, expect


PRESETS = ("vale", "dream", "xubu", "eileen", "punk", "cipher", "gilgamesh", "enkidu", "shiba")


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
      (a.pathname !== location.pathname || ['#journal/samples','#journal/profile','#journal/general'].includes(a.hash) || document.getElementById(a.hash.slice(1)))))""")
    if name == "tech":
        expect(page.locator("#caw-intro")).to_be_hidden()
        assert page.evaluate("""document.querySelector('#title span').getBoundingClientRect().right
            <= document.querySelector('#title').getBoundingClientRect().right + 1""")
        expect(page.locator('.hero a[href="#journal"]')).to_have_accessible_name("Enter the Journal")
        expect(page.locator('.hero a[href="#boards"]')).to_have_accessible_name("Explore the Boards")
        page.locator('header a[href="#explore"]').click()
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
    for details in page.locator("main details").all():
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
        if (request.hostname == "cawmmunity.tech" and request.path == "/api/flock"
                and route.request.method == "GET"):
            # Static navigation gets a public, empty Journal. test-flock-browser.py
            # exercises real Worker reads and writes against temporary SQLite.
            return route.fulfill(json={"signedIn": False, "me": None, "author": None,
                                       "focus": None, "posts": [], "more": False})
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
    scene(page, "vale")
    page.locator(f'header nav a[href="https://cawmmunity.{other}/"]').click(timeout=3000)
    page.wait_for_url("https://cawmmunity." + other + "/", timeout=6000)
    if other == "tech":
        page.locator('a[href="https://cawmmunity.codes/#evidence"]').click()
        page.wait_for_url("https://cawmmunity.codes/#evidence", timeout=6000)
    assert not errors, errors
    page.close()
    print("PASS", home, "simulated canonical URLs")


def scene(page, preset, name=None):
    expect(page.locator("html")).to_have_attribute("data-theme", preset)
    selected = page.locator('button[data-preset][aria-pressed="true"]')
    expect(selected).to_have_attribute("data-preset", preset)
    caption = name or selected.text_content()
    expect(page.locator(".scene figcaption")).to_have_text(caption)
    expect(page.locator("#theme-toggle")).to_have_accessible_name("Choose a theme. Current theme is " + caption)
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
    default = scene(page, "vale")
    assert default == start + f"{home}-vale.webp"
    capture(page, screenshots, f"{home}-{width}-vale")
    if home == "tech":
        page.locator('input[name="follow"]').check()
        expect(page.locator("#total")).to_have_text("37,000")
    press(toggle, width)
    expect(dialog.locator('button[data-preset="eileen"]')).to_have_text("teh crow")
    expect(dialog.locator('button[data-preset="punk"]')).to_have_text("Neon Cryptopunk")
    expect(dialog.locator("button[data-preset] img")).to_have_count(len(PRESETS))
    dialog.evaluate("el => Promise.all([...el.querySelectorAll('img')].map(img => img.decode()))")
    capture(page, screenshots, f"{home}-{width}-themes")
    page.keyboard.press("Escape")
    expect(dialog).to_be_hidden()
    assert scene(page, "vale") == default

    artwork = {}
    for preset in (*PRESETS[1:], "vale"):
        src = choose(preset)
        filename = f"{home}-{preset}.webp"
        assert src == start + filename
        if preset == "punk":
            expect(page.locator("img[data-scene-art]")).to_have_attribute(
                "alt", "A pixel-art courier and a neon crow against a cathedral of cyan and magenta light.")
            capture(page, screenshots, f"{home}-{width}-punk")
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
    print("PASS", home, width, "nine scenes, persistence and cross-site presets")


def studio(browser, home, width, height, screenshots):
    page, errors = local_domains(browser, width, height)
    start = f"https://cawmmunity.{home}/"
    toggle = page.locator("#theme-toggle")
    dialog = page.get_by_role("dialog")

    def edit():
        press(toggle, width)
        press(dialog.locator(".customize summary"), width)
        expect(page.locator("#design-save")).to_be_visible()
        assert dialog.evaluate("el => el.scrollWidth <= el.clientWidth + 1")

    def selected(name):
        scene(page, "punk", name)
        assert page.evaluate("""() => {
          const style = getComputedStyle(document.documentElement);
          return style.getPropertyValue('--neon').trim() === '#84edbf' &&
                 style.getPropertyValue('--night').trim() === '#120b1c';
        }""")

    page.goto(start)
    edit()
    title = page.locator("#design-name")
    title.fill("Aurora ")
    title.press("5")
    expect(title).to_have_value("Aurora 5")
    page.locator("#design-art").select_option("punk")
    page.locator("#design-paper").select_option("violet")
    page.locator("#design-tint").fill("#84edbf")
    capture(page, screenshots, f"{home}-{width}-editor")
    press(page.locator("#design-save"), width)
    selected("Aurora 5")
    page.reload()
    selected("Aurora 5")
    edit()
    expect(title).to_have_value("Aurora 5")
    title.fill("Evening sky")
    press(page.locator("#design-save"), width)
    selected("Evening sky")
    page.goto(start)
    selected("Evening sky")
    press(toggle, width)
    expect(dialog.locator(".designs span")).to_have_count(1)
    press(dialog.locator('[data-preset="dream"]'), width)
    scene(page, "dream")
    press(toggle, width)
    press(dialog.get_by_role("button", name="Evening sky", exact=True), width)
    selected("Evening sky")
    press(toggle, width)
    press(dialog.get_by_role("button", name="Delete theme Evening sky"), width)
    expect(dialog.locator(".designs span")).to_have_count(0)
    page.keyboard.press("Escape")
    page.reload()
    scene(page, "punk")
    assert page.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--neon').trim()") == "#ff49e2"
    edit()
    title.fill("Raven sky")
    upload=page.locator("#design-file")
    upload.set_input_files({"name":"bad.svg", "mimeType":"image/svg+xml", "buffer":b"<svg/>"})
    expect(dialog.locator(".customize [role=status]")).to_contain_text("smaller")
    upload.set_input_files(Path(__file__).with_name("tech-punk.webp"))
    expect(page.locator("#design-focus")).to_be_visible()
    page.locator("#design-focus").fill("74")
    press(page.locator("#design-save"), width)
    page.reload()
    hero=page.locator("img[data-scene-art]")
    expect(hero).to_have_attribute("alt","Raven sky personal banner")
    assert hero.evaluate("""async img=>{await img.decode(); return img.src.startsWith('data:image/jpeg;') &&
      img.naturalWidth>1000 && img.style.objectPosition.startsWith('74%')}""")
    assert "data:image" not in page.url
    edit()
    title.fill("Raven sky copy")
    press(page.locator("#design-remove"),width)
    press(page.locator("#design-copy"),width)
    press(toggle,width)
    expect(dialog.locator(".designs span")).to_have_count(2)
    for label in ["Delete theme Raven sky copy","Delete theme Raven sky"]:
        press(dialog.get_by_role("button",name=label,exact=True),width)
    page.keyboard.press("Escape")
    press(toggle, width)
    expect(dialog.locator(".designs span")).to_have_count(0)
    assert not errors, errors
    page.close()
    print("PASS", home, width, "custom colors, save, rename, recall and delete")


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
    scene(page, "vale")  # The name on its own cannot skip the five presses.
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
        expect(page.locator("html")).to_have_attribute("data-theme", "vale")
    press(unlock, width)
    expect(dialog).to_be_hidden()
    assert scene(page, "hunter") == start + f"{home}-hunter.webp"
    expect(page.locator(".scene figcaption")).to_have_text("A Hunters Dream 2")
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


def opening(browser, width, height, screenshots, preset):
    page, errors = local_domains(browser, width, height, motion=True)
    intro, canvas = page.locator("#caw-intro"), page.locator("#caw-intro canvas")
    # Freeze the browser clock before load so even a slow renderer samples
    # the same moments of the real requestAnimationFrame sequence.
    epoch = datetime(2026, 1, 1, tzinfo=timezone.utc)
    page.clock.install(time=epoch)
    page.clock.pause_at(epoch + timedelta(seconds=30))
    page.goto("https://cawmmunity.tech/?theme=" + preset, wait_until="domcontentloaded")
    expect(page.locator("html")).to_have_attribute("data-theme", preset)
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
    for phase, ms in (("flock", 490), ("digital", 2100), ("stone", 2750), ("smoke", 3580)):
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
            (screenshots / f"tech-{width}-{preset}-{phase}.png").write_bytes(frame)
    assert len(frames) == 4
    # Cross the natural 4.9 s exit before the 6 s fail-safe, then keep the
    # replay paused so a slow renderer cannot outrun the mute and skip taps.
    page.clock.fast_forward(5100 - prior)
    expect(intro).to_be_hidden(timeout=7000)
    scene(page, preset)
    press(page.locator("#replay-intro"), width)
    expect(intro).to_be_visible()
    sound = page.locator("#intro-audio")
    expect(sound).to_have_attribute("aria-pressed", "true")
    expect(sound).to_have_text("Mute")
    press(sound, width)
    expect(sound).to_have_attribute("aria-pressed", "false")
    expect(sound).to_have_text("Sound on")
    press(page.locator("#skip-intro"), width)
    expect(intro).to_be_hidden()
    scene(page, preset)
    page.emulate_media(reduced_motion="reduce")
    page.reload()
    expect(intro).to_be_hidden()
    scene(page, preset)
    assert not errors, errors
    page.close()
    print("PASS", "tech", width, preset, "full-screen phases, accent pixels, replay, mute, skip and reduced motion")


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
            expect(banner).to_have_attribute("data-scene-preset", "xubu")
            assert banner.evaluate("""async img => {
              await img.decode();
              const later = ['messages','wallet','transfer','checkpoint','watch','forum'].includes(img.dataset.scene);
              return img.currentSrc.endsWith('/scene-xubu'+(later ? '1' : '')+'.webp') && img.naturalWidth === 1145;
            }""")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")

    page.goto(start + "#explore")
    # Verify the packed artwork really decodes, including sheets that this theme
    # doesn't display. A valid filename and a successful fetch are insufficient.
    assert page.evaluate("""async names => {
       for (const name of names) {
         const image = new Image();
         image.src = '/scene-' + name + '.webp';
         try { await image.decode(); }
         catch { throw Error('Could not decode ' + image.src); }
         if (!image.naturalWidth || !image.naturalHeight) return false;
       }
       return true;
    }""", [name for name in PRESETS if name not in ("punk","vale")] + ["relic"])
    route(page.locator('.hero a[href="#journal"]'), "journal")
    expect(journal.locator("h1")).to_have_text("Hunter’s Journal")
    expect(journal.locator('.guest a[href="#privacy"]')).to_be_visible()
    expect(journal.locator(".guest a.primary")).to_have_text("Sign in with ChatGPT")
    expect(journal.locator(".notes")).to_contain_text("Be the first to write here.")
    expect(journal.locator(".reader-banner img")).to_have_attribute("data-scene", "feed")
    expect(journal.locator(".reader-local")).to_contain_text("127.0.0.1")
    expect(journal.locator("[data-evm]")).to_have_text("Open EVM Journal")
    capture(page, screenshots, f"tech-{width}-journal")
    journal.locator("#evm-port").fill("37665")
    expect(journal.locator("[data-evm]")).to_have_attribute("href", "http://127.0.0.1:37665/#feed")
    route(journal.locator('a[href="#journal/samples"]'), "journal/samples")
    expect(journal).to_contain_text("Archive · Test samples")
    expect(journal.locator("[data-entry]")).to_have_count(4)
    capture(page, screenshots, f"tech-{width}-samples")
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

    route(page.locator('.hero a[href="#boards"]'), "boards")
    expect(boards.locator("h1")).to_have_text("Hunter’s Boards")
    topics = boards.locator("a[data-topic]:visible")
    expect(topics).to_have_count(29)
    assert len(set(topics.evaluate_all("links => links.map(a => a.dataset.topic)"))) == 29
    expect(topics.locator(".reader-art > img")).to_have_count(29)
    expect(boards.locator(".reader-chapter h2 img")).to_have_count(5)
    assert boards.locator(".reader-art > img").evaluate_all("""async images => {
      await Promise.all(images.map(img => img.decode()));
      return images.every(img => img.naturalWidth > 0 && img.dataset.scenePreset === 'xubu' &&
        img.parentElement.clientWidth > 0 && img.parentElement.clientHeight > 0);
    }""")
    expect(boards.locator("[data-evm]")).to_have_text("Open EVM Boards")
    expect(boards.locator("[data-evm]")).to_have_attribute("href", "http://127.0.0.1:37665/#/boards")
    capture(page, screenshots, f"tech-{width}-boards")
    zoom = boards.locator(".reader-zoom")
    expect(zoom).to_have_count(5)
    plate = page.locator("dialog.reader-plate")
    for button in zoom.all():
        scene_id = button.locator("..").locator("img").get_attribute("data-scene")
        press(button, width)
        expect(plate).to_be_visible()
        expect(plate.locator("img")).to_have_attribute("data-scene", scene_id)
        plate.locator("img").evaluate("img => img.decode()")
        if scene_id == "forum":
            expect(plate.locator(".reader-blackout")).to_be_visible()
            capture(page, screenshots, f"tech-{width}-illustration")
        press(plate.get_by_role("button"), width)
        expect(plate).to_have_count(0)
    boards.locator("#board-search").fill("Archives")
    expect(topics).to_have_count(1)
    route(boards.locator('a[data-topic="archive"]'), "boards/archive")
    expect(boards.locator("h1")).to_have_text("The Archives")
    expect(boards.locator(".reader-banner img")).to_have_attribute("data-scene", "checkpoint")
    expect(boards.locator('.guest a[href="#privacy"]')).to_be_visible()
    expect(boards.locator(".guest a.primary")).to_have_text("Sign in with ChatGPT")
    expect(boards.locator("[data-evm]")).to_have_attribute("href", "http://127.0.0.1:37665/#/board/archive")
    page.reload()
    expect(page.locator("#caw-intro")).to_be_hidden()
    expect(boards.locator("h1")).to_have_text("The Archives")
    route(boards.locator('.reader-topic a[href="#boards"]'), "boards")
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
        for dimensions in [(1440, 900), (390, 844)]:
            destinations(chromium, *dimensions, args.screenshots)
        for site in ("tech", "codes"):
            canonical(chromium, site)
            for dimensions in [(1440, 900), (390, 844)]:
                themes(chromium, site, *dimensions, args.screenshots)
                hunter(chromium, site, *dimensions, args.screenshots)
                studio(chromium, site, *dimensions, args.screenshots)
        for dimensions in [(1440, 900), (390, 844)]:
            for preset in ("enkidu", "punk"):
                opening(chromium, *dimensions, args.screenshots, preset)
        for dimensions in [(1440, 900), (390, 844), (320, 640), (820, 1000)]:
            for site in ("tech", "codes"):
                run(chromium, site, *dimensions, args.screenshots)
        chromium.close()
