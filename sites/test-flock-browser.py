"""After node sites/build.mjs, run python3 sites/test-flock-browser.py.

Use Chromium, Playwright and Node 24 on the same machine. Each viewport gets
a new in-memory database. All requests stay inside the local test server.
"""
from contextlib import contextmanager
from pathlib import Path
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


def create(page, name, bio, picture=False):
    panel = commons(page)
    panel.locator("#pen-name").fill(name)
    panel.locator("#bio").fill(bio)
    if picture:
        # A small local screenshot provides a real JPEG without a fixture dependency.
        data = page.screenshot(type="jpeg", clip={"x": 0, "y": 0, "width": 288, "height": 216})
        panel.locator("#portrait-file").set_input_files(
            {"name": "portrait.jpg", "mimeType": "image/jpeg", "buffer": data})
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
    fits(page)


def exercise(amber, indigo, origin):
    create(amber, "amber", "First light", picture=True)
    create(indigo, "indigo", "Late watch")
    amber.goto(origin + "/#journal")
    amber.locator("#ink").fill("🌙" * 421)
    expect(amber.locator("[data-act=publish]")).to_be_disabled()
    amber.locator("#ink").fill("🌙" * 420)
    expect(amber.locator("[data-act=publish]")).to_be_enabled()
    note = "What's happening in the Journal today?"
    publish(amber, note)
    press(amber.locator('header a[href="#boards"]'))
    press(amber.locator('a[data-topic="threads"]').first)
    expect(commons(amber).locator("#ink")).to_be_in_viewport()
    topic = "Did anyone see three crows at sunrise?"
    publish(amber, topic)
    expect(commons(amber)).not_to_contain_text(note)
    indigo.goto(origin + "/#journal")
    entry(indigo, note)
    original = entry(indigo, topic)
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
    publish(indigo, answer)
    amber.goto(conversation)
    entry(amber, answer)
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
            entry(guest, topic)
            portrait(guest)
            expect(guest.locator("html")).to_have_attribute("data-theme", "dream")
            expect(commons(guest).locator("#ink, [data-act=like], [data-act=follow]")).to_have_count(0)
        finally:
            guest.context.close()
        assert not errors, errors
        print("PASS", width, "two local users and a guest, profiles, JPEG, Journal, boards, replies, "
              "reactions, follow, reload and themes", flush=True)


if __name__ == "__main__":
    with sync_playwright() as pw:
        chromium = pw.chromium.launch()
        for dimensions in [(1440, 900), (390, 844)]:
            run(chromium, *dimensions)
        chromium.close()
