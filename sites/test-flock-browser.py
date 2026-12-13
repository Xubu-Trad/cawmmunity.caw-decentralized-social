"""After node sites/build.mjs, run python3 sites/test-flock-browser.py.

Use Chromium, Playwright and Node 24 on the same machine. Each viewport gets
a new in-memory database. All requests stay inside the local test server.
"""
from contextlib import contextmanager
from pathlib import Path
import json
import os
import re
import subprocess
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


@contextmanager
def local_worker():
    command = ["node", str(Path(__file__).with_name("test-host.mjs")), "--serve"]
    with subprocess.Popen(command, stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True) as host:
        try:
            origin = host.stdout.readline().strip()
            assert re.fullmatch(r"http://127\.0\.0\.1:\d+", origin), origin
            yield origin
        finally:
            host.stdin.close()
            host.wait(timeout=10)
        assert host.returncode == 0


def visitor(browser, origin, width, height, label, errors):
    context = browser.new_context(viewport={"width": width, "height": height},
                                  is_mobile=width < 600, has_touch=width < 600,
                                  reduced_motion="reduce", service_workers="block",
                                  extra_http_headers={"x-test-visitor": label})

    def only_local(route):
        if route.request.url.startswith(origin + "/"):
            return route.continue_()
        errors.append("Unexpected request " + route.request.url)
        route.abort()

    context.route("**/*", only_local)
    page = context.new_page()
    page.set_default_timeout(6000)
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("response", lambda res: errors.append(f"{res.status} {res.url}") if not res.ok else None)
    page.goto(origin + "/#journal/profile")
    return page


def fits(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), page.url


def press(control):
    if control.page.viewport_size["width"] < 600:
        control.tap()
    else:
        control.click()


def submit(control, action):
    page = control.page
    with page.expect_response(lambda r: r.request.method == "POST" and
                              urlsplit(r.url).path == "/api/flock" and
                              r.request.post_data_json["action"] == action) as event:
        press(control)
    response = event.value
    assert response.ok, response.text()
    assert response.json() == {"ok": True}


def commons(page):
    return page.locator(".commons:visible")


def local_art(name):
    return {"name": name, "mimeType": "image/webp", "buffer": Path(__file__).with_name(name).read_bytes()}


def create(page, name, bio, picture=False):
    panel = commons(page)
    panel.locator("#pen-name").fill(name)
    panel.locator("#bio").fill(bio)
    if picture:
        panel.locator("#portrait-file").set_input_files(local_art("tech-hunter.webp"))
        expect(panel.locator('img[src^="data:image/jpeg"]').first).to_be_visible()
    fits(page)
    submit(panel.locator("[data-act=profile]"), "profile")
    expect(panel).to_contain_text("@" + name)


def publish(page, text):
    panel = commons(page)
    panel.locator("#ink").fill(text)
    submit(panel.locator("[data-act=publish]"), "publish")
    expect(panel).to_contain_text(text)
    fits(page)


def entry(page, text):
    card = commons(page).locator("article").filter(has_text=text)
    expect(card).to_be_visible()
    return card


def portrait(page):
    image = commons(page).locator('img[src*="/api/portrait/"]').first
    expect(image).to_be_visible()
    size = image.evaluate("async img => { await img.decode(); return [img.naturalWidth, img.naturalHeight] }")
    assert size == [192, 192], size
    return image.get_attribute("src")


def themes(page):
    press(page.locator("#theme-toggle"))
    dialog = page.get_by_role("dialog")
    expect(dialog).to_be_visible()
    assert dialog.evaluate("el => el.scrollWidth <= el.clientWidth + 1")
    press(dialog.locator('[data-preset="punk"]'))
    expect(dialog).to_be_hidden()
    page.reload()
    expect(page.locator("html")).to_have_attribute("data-theme", "punk")
    expect(page.locator(".reader-banner img")).to_have_attribute("data-scene-preset", "punk")
    press(page.locator("#theme-toggle"))
    press(dialog.locator(".customize summary"))
    dialog.locator("#design-name").fill("Midnight crow")
    dialog.locator("#design-tint").fill("#f8ae32")
    dialog.locator("#design-paper").select_option("ink")
    press(dialog.locator("#design-save"))
    expect(dialog).to_be_hidden()
    page.reload()
    expect(page.locator("#theme-toggle")).to_have_attribute("aria-label", re.compile("Midnight crow"))
    expect(page.locator("html")).to_have_attribute("data-theme", "punk")
    fits(page)


def attach(page, count, first):
    panel = commons(page)
    if count == 1:
        data = page.screenshot(type="png", clip={"x": 0, "y": 0, "width": 288, "height": 216})
        files = [{"name": "private-source-name.png", "mimeType": "image/png", "buffer": data}]
    else:
        names = ["codes-punk.webp", "tech-punk.webp", "codes-dream.webp", "tech-hunter.webp"]
        files = [local_art(name) for name in names[:count]]
    with page.expect_file_chooser() as event:
        press(panel.locator('[data-act="attach"]'))
    event.value.set_files(files)
    expect(panel.locator(".photo-draft")).to_have_count(count, timeout=15000)
    expect(panel.locator(".photo-draft img").first).to_be_visible()
    panel.locator('[data-caption="0"]').fill(first)
    fits(page)


def photo_check(page, post, count, alt):
    images = post.locator('.note-photos img')
    expect(images).to_have_count(count)
    expect(images.first).to_have_attribute("alt", alt)
    images.first.scroll_into_view_if_needed()
    width, height = images.first.evaluate("""async image=>{await image.decode();
        return [image.naturalWidth,image.naturalHeight]}""")
    if count == 1:
        assert [width, height] == [288, 216]
    else:
        assert 750 <= width <= 1800 and 200 <= height <= 1800, (width, height)
    press(post.locator('[data-act="enlarge"]').first)
    dialog = page.locator('.photo-viewer')
    expect(dialog).to_be_visible()
    expect(dialog.locator('img')).to_have_attribute("alt", alt)
    expect(dialog.locator("span")).to_have_text(f"Image 1 of {count}")
    if count > 1:
        press(dialog.get_by_text("Next →"))
        expect(dialog.locator("span")).to_have_text(f"Image 2 of {count}")
        page.keyboard.press("ArrowLeft")
        expect(dialog.locator("span")).to_have_text(f"Image 1 of {count}")
    press(dialog.get_by_text("Close"))
    expect(dialog).to_have_count(0)
    assert not post.locator(".note-photos strong").count()
    fits(page)


def image_only_and_removal(page, origin):
    page.goto(origin + "/#journal")
    panel = commons(page)
    panel.locator("#photo-files").set_input_files(
        {"name":"bad.webp", "mimeType":"image/webp", "buffer":b"invalid"})
    expect(panel.locator(".image-status")).to_contain_text("Could not read")
    expect(panel.locator("[data-act=publish]")).to_be_disabled()
    attach(page, 1, "A temporary view")
    submit(panel.locator("[data-act=publish]"), "publish")
    note = panel.locator("article").filter(has=page.locator("img[alt='A temporary view']"))
    photo_check(page, note, 1, "A temporary view")
    resource = note.locator('.note-photos img').get_attribute('src')
    page.once("dialog", lambda dialog: dialog.accept())
    submit(note.locator("[data-act=remove]"), "remove")
    expect(note).to_have_count(0)
    assert page.request.get(origin + resource).status == 404


def exercise(amber, indigo, origin):
    create(amber, "amber", "First light", picture=True)
    create(indigo, "indigo", "Late watch")
    amber.goto(origin + "/#journal")
    amber.locator("#ink").fill("🌙" * 421)
    expect(amber.locator("[data-act=publish]")).to_be_disabled()
    amber.locator("#ink").fill("🌙" * 420)
    expect(amber.locator("[data-act=publish]")).to_be_enabled()
    note = "What's happening in the Journal today?"
    attach(amber, 4, "A framed <strong>moon</strong>")
    expect(commons(amber).locator('[data-act="attach"]')).to_be_disabled()
    press(commons(amber).get_by_role("button", name="Remove image 2"))
    expect(commons(amber).locator(".photo-draft")).to_have_count(3)
    with amber.expect_response(lambda r: r.request.method == "GET" and
                                urlsplit(r.url).path == "/api/flock"):
        press(commons(amber).locator('[data-act="refresh"]'))
    expect(commons(amber).locator('[data-caption="0"]')).to_have_value("A framed <strong>moon</strong>")
    publish(amber, note)
    expect(commons(amber).locator(".photo-draft")).to_have_count(0)
    press(amber.locator('header a[href="#boards"]'))
    press(amber.locator('a[data-topic="messages"]').first)
    expect(commons(amber).locator('#public-warning')).to_contain_text("This board is public.")
    expect(commons(amber).locator('#ink')).to_have_attribute('aria-describedby','public-warning')
    press(amber.locator('header a[href="#boards"]'))
    press(amber.locator('a[data-topic="threads"]').first)
    expect(commons(amber).locator("#ink")).to_be_in_viewport()
    topic = "Did anyone see three crows at sunrise?"
    attach(amber, 2, "The Journal at sunrise")
    publish(amber, topic)
    expect(commons(amber)).not_to_contain_text(note)
    indigo.goto(origin + "/#journal")
    photo_check(indigo, entry(indigo, note), 3, "A framed <strong>moon</strong>")
    original = entry(indigo, topic)
    photo_check(indigo, original, 2, "The Journal at sunrise")
    first_picture = portrait(indigo)
    press(original.locator('a[href="#journal/u/amber"]').first)
    expect(commons(indigo)).to_contain_text("First light")
    follow = commons(indigo).locator(".person [data-act=follow]")
    submit(follow, "follow")
    expect(follow).to_have_attribute("aria-pressed", "true")
    press(commons(indigo).locator('a[href="#journal/following"]'))
    entry(indigo, note)
    original = entry(indigo, topic)
    for action in ("like", "recaw"):
        mark = original.locator(f"[data-act={action}]")
        submit(mark, action)
        expect(mark).to_have_attribute("aria-pressed", "true")
    indigo.reload()
    for action in ("like", "recaw"):
        expect(original.locator(f"[data-act={action}]")).to_have_attribute("aria-pressed", "true")
    press(original.locator('a[href^="#journal/post/"]').first)
    expect(indigo).to_have_url(re.compile(r"#journal/post/\d+$"))
    conversation = indigo.url
    answer = "Yes, right over the oak tree."
    attach(indigo, 1, "A conversation")
    publish(indigo, answer)
    amber.goto(conversation)
    photo_check(amber, entry(amber, answer), 1, "A conversation")
    original = entry(amber, topic)
    for action in ("like", "recaw"):
        control = original.locator(f"[data-act={action}]")
        expect(control).to_have_attribute("aria-pressed", "false")
        expect(control).to_contain_text("1")
    press(entry(amber, answer).locator('a[href="#journal/u/indigo"]').first)
    expect(commons(amber)).to_contain_text("Late watch")
    entry(amber, topic)
    entry(amber, answer)
    indigo.goto(origin + "/#boards/threads")
    indigo.reload()
    entry(indigo, topic)
    entry(indigo, answer)
    assert portrait(indigo) == first_picture
    expect(commons(indigo)).not_to_contain_text(note)
    fits(amber)
    fits(indigo)
    amber.goto(origin + "/#journal/profile")
    expect(amber.locator("#pen-name")).to_have_value("amber")
    amber.locator("#bio").fill("Now at the lookout")
    submit(commons(amber).locator("[data-act=profile]"), "profile")
    expect(commons(amber).locator(".person")).to_contain_text("Now at the lookout")
    indigo.goto(origin + "/#journal/u/amber")
    expect(commons(indigo).locator(".person")).to_contain_text("Now at the lookout")
    assert portrait(indigo) != first_picture
    expect(follow).to_have_attribute("aria-pressed", "true")
    themes(indigo)
    photo_check(indigo, entry(indigo, topic), 2, "The Journal at sunrise")
    image_only_and_removal(indigo, origin)
    if output := os.environ.get("CAW_PHOTO_CHECKS"):
        card = entry(indigo, topic)
        card.evaluate("node=>node.scrollIntoView({block:'center'})")
        indigo.screenshot(path=Path(output) / f"photo-{indigo.viewport_size['width']}.png")
    return topic


def run(browser, width, height):
    with local_worker() as origin:
        errors = []
        amber = visitor(browser, origin, width, height, "amber", errors)
        indigo = visitor(browser, origin, width, height, "indigo", errors)
        try:
            topic = exercise(amber, indigo, origin)
        except Exception:
            for page in (amber, indigo):
                print(page.url, commons(page).all_inner_texts())
            print(errors)
            raise
        finally:
            amber.context.close()
            indigo.context.close()
        guest = visitor(browser, origin, width, height, "guest", errors)
        try:
            expect(commons(guest).locator('a[href^="/signin-with-chatgpt"]')).to_be_visible()
            guest.goto(origin + "/#journal")
            photo_check(guest, entry(guest, topic), 2, "The Journal at sunrise")
            portrait(guest)
            expect(guest.locator("html")).to_have_attribute("data-theme", "vale")
            expect(commons(guest).locator("#ink, [data-act=like], [data-act=follow]")).to_have_count(0)
        finally:
            guest.context.close()
        member = visitor(browser, origin, width, height, "amber", errors)
        try:
            member.goto(origin + "/#welcome")
            for mode in ["light", "dark"]:
                member.select_option("#reading-mode", mode)
                member.goto(origin + "/#boards")
                member.reload()
                expect(member.locator("html")).to_have_attribute("data-reading", mode)
                expect(member.locator(".reader-art:visible")).to_have_count(0)
                fits(member)
                member.goto(origin + "/#welcome")
            member.goto(origin + "/#journal/general")
            publish(member, "How can I help translate?")
            member.goto(origin + "/#journal/profile")
            panel = commons(member)
            with member.expect_download() as event:
                press(panel.locator("[data-act=export]"))
            data = json.loads(event.value.path().read_text(encoding="utf8"))
            assert data["profile"]["name"] == "amber" and data["profile"]["portrait"]
            assert "principal" not in data["profile"]
            assert data["posts"][-1]["board"] == "general"
            assert any(len(post["photos"]) == 2 for post in data["posts"])
            press(panel.locator(".exit summary"))
            panel.locator("#confirm-name").fill("amber")
            fits(member)
            member.once("dialog", lambda dialog: dialog.accept())
            submit(panel.locator("[data-act=erase]"), "erase")
            expect(panel.locator("#pen-name")).to_have_value("")
            member.goto(origin + "/#journal/general")
            expect(panel).to_contain_text("Be the first")
        finally:
            member.context.close()
        assert not errors, errors
        print("PASS", width, "two local users and a guest, profiles, JPEG, Journal, boards, replies, "
              "reactions, follow, reload, custom theme, gallery, media-only post and removal", flush=True)


if __name__ == "__main__":
    with sync_playwright() as pw:
        chromium = pw.chromium.launch()
        for dimensions in [(1440, 900), (390, 844)]:
            run(chromium, *dimensions)
        chromium.close()
