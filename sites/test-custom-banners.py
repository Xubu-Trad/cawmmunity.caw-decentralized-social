"""Offline banner-import and interaction checks on both packaged sites."""
import importlib
import json
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

fixture = importlib.import_module("test-browser")


def exercise(browser, site, width):
    page, errors = fixture.local_domains(browser, width, 850)
    page.goto("https://cawmmunity." + site + "/")
    html = page.locator("html")
    expect(html).to_have_attribute("data-theme", "vale")
    assert html.evaluate("el => getComputedStyle(el).getPropertyValue('--night').trim()") == "#000000"
    page.emulate_media(reduced_motion="no-preference")

    def click(selector):
        fixture.press(page.locator(selector), width)

    def open_editor():
        click("#theme-toggle")
        click(".customize summary")

    def check_frame(selector):
        canvas = page.locator(selector)
        expect(canvas).to_be_visible()
        page.wait_for_function("""selector => {
          const c = document.querySelector(selector);
          return c.width && c.height && c.getContext('2d')
              .getImageData(0,0,c.width,c.height).data.some(v=>v>0);
        }""", arg=selector, timeout=5000)
        rect = canvas.bounding_box()
        x, y = rect["x"] + .75 * rect["width"], rect["y"] + .45 * rect["height"]
        # A touch or click creates a ring around the contact point.
        if width < 600:
            page.touchscreen.tap(x,y)
        else:
            page.mouse.move(x,y)
            page.mouse.click(x,y)
        page.wait_for_function("""selector => {
          const c = document.querySelector(selector), g=c.getContext('2d');
          const pixels=g.getImageData(.75*c.width-48,.45*c.height-48,96,96).data;
          let lit=0;
          for(let i=3;i<pixels.length;i+=4) if(pixels[i]>60) lit++;
          return lit>80;
        }""", arg=selector, timeout=2500)

    open_editor()
    upload = page.locator("#design-file")
    status = page.locator(".customize [role=status]")
    upload.set_input_files({"name":"bad.png", "mimeType":"image/png", "buffer":b"<svg/>"})
    expect(status).to_contain_text("smaller")
    upload.set_input_files(Path(__file__).with_name("tech-punk.webp"))
    expect(page.locator("#design-motion")).to_be_visible()
    page.locator("#design-name").fill("Falling stars")
    page.locator("#design-tint").fill("#ffd685")
    page.locator("#design-focus").fill("74")
    assert page.locator(".theme-picker").evaluate("d=>d.scrollWidth<=d.clientWidth+1")
    assert page.locator(".cover-options").evaluate("""d=>getComputedStyle(d).display==='grid' &&
        [...d.children].every(el=>el.scrollWidth<=el.clientWidth+1)""")
    for effect in ("embers", "rain", "stars"):
        page.locator("#design-motion").select_option(effect)
        page.locator(".cover-sample").scroll_into_view_if_needed()
        expect(page.locator(".cover-sample canvas.custom-fx")).to_be_visible()
    check_frame(".cover-sample .custom-fx")
    with page.expect_download() as pending:
        click("#design-export")
    download = pending.value
    assert download.suggested_filename.endswith(".caw-banner.json")
    payload = json.loads(download.path().read_bytes())
    assert sorted(payload)==["cover","focus","format","motion","paper","tint"]
    assert payload["cover"].startswith("data:image/jpeg;base64,")
    assert payload["motion"]=="stars" and payload["focus"]==74
    click("#design-remove")

    def attach(obj):
        upload.set_input_files({"name":"night.caw-banner.json", "mimeType":"application/json",
                                "buffer":json.dumps(obj).encode()})
        expect(page.locator("#design-save")).to_be_enabled()

    for change in ({"motion":"javascript:alert(1)"},{"script":"no"},{"focus":110},
                   {"cover":"https://example.invalid/banner.jpg"},{"cover":"data:image/svg+xml;base64,PHN2Zy8+"}):
        attach({**payload,**change})
        expect(status).to_contain_text("Choose a CAW")
        expect(page.locator("#design-export")).to_be_hidden()
    attach(payload)
    expect(status).to_contain_text("Banner loaded")
    expect(page.locator("#design-motion")).to_have_value("stars")
    click("#design-save")
    expect(html).to_have_attribute("data-custom-banner","true")
    expect(html).to_have_attribute("data-motion","stars")
    assert "data:" not in page.url
    page.evaluate("window.scrollTo(0,0)")
    check_frame(".scene .custom-fx")
    html.evaluate("el => el.setAttribute('data-motion-paused','')")
    expect(page.locator(".scene .custom-fx")).to_be_hidden()
    html.evaluate("el => el.removeAttribute('data-motion-paused')")
    expect(page.locator(".scene .custom-fx")).to_be_visible()
    page.emulate_media(reduced_motion="reduce")
    expect(page.locator(".scene .custom-fx")).to_be_hidden()
    page.reload()
    expect(html).to_have_attribute("data-motion","stars")
    expect(page.locator(".scene figcaption")).to_have_text("Falling stars")
    expect(page.locator(".scene .custom-fx")).to_be_hidden()
    page.emulate_media(reduced_motion="no-preference")
    expect(page.locator(".scene .custom-fx")).to_be_visible()
    open_editor()
    page.locator("#design-motion").select_option("off")
    click("#design-save")
    expect(page.locator(".scene .custom-fx")).to_have_count(0)
    click("#theme-toggle")
    click(".visions [data-preset=vale]")
    assert html.get_attribute("data-custom-banner") is None
    assert html.get_attribute("data-motion") is None
    assert not errors, errors
    page.close()
    print("PASS",site,width,"preset, banner round trip, invalid attachments, pointer, reload, reduced motion, reset",flush=True)


if __name__=="__main__":
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        for site in ("tech","codes"):
            for width in (390,1440):
                exercise(browser,site,width)
        browser.close()
