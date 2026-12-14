"""Packaged banners, calendar motion and static reading fallback. No live requests."""
from datetime import datetime, timezone
import importlib.util
from pathlib import Path
from playwright.sync_api import expect, sync_playwright

spec = importlib.util.spec_from_file_location("gallery", Path(__file__).with_name("test-browser.py"))
fixture = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)


def check(browser, width):
    page, errors = fixture.local_domains(browser, width, 900, motion=True)
    # Set the device clock before the page script runs. The public calendar
    # uses the local date of the instant even west of the Eastern time zone.
    instant = datetime(2026, 10, 26, 4, 12, tzinfo=timezone.utc)
    page.clock.set_fixed_time(instant)
    site = "https://cawmmunity.tech/"
    page.goto(site + "#top")
    sky = page.locator("canvas.motion-sky")
    expect(page.locator("[data-hunters-moon]")).to_be_visible()
    page.wait_for_function("""()=> {
      const c = document.querySelector('.motion-sky');
      return c && c.width > 0 && c.getContext('2d')
        .getImageData(0,0,c.width,c.height).data.some((x,i)=>i%4===3 && x>120);
    }""", timeout=8000)
    toggle = page.locator(".motion-toggle")
    fixture.press(toggle,width)
    expect(toggle).to_have_accessible_name("Resume banner motion")
    fixture.press(toggle,width)
    expect(toggle).to_have_accessible_name("Pause banner motion")
    page.clock.set_fixed_time(datetime(2026, 10, 29, 12, tzinfo=timezone.utc))
    page.goto(site + "?theme=vale#top")
    expect(sky).to_be_visible()
    expect(page.locator("[data-hunters-moon]")).to_have_count(0)
    page.goto("https://cawmmunity.codes/?hunters-moon=1#top")
    expect(page.locator("[data-hunters-moon]")).to_be_visible()
    for name in ["xubu", "gilgamesh", "shiba"]:
        page.goto(site+"?theme="+name+"#boards")
        face = page.locator(".reader-banner [data-face]")
        expect(face).to_have_attribute("data-face",name)
        face.locator("img").evaluate("img=>img.decode()")
        expect(face.locator(".motion-sky")).to_be_visible()
        banner=page.locator(".reader-banner")
        pos={"x":banner.bounding_box()["width"]*.8,"y":90}
        if width<600:
            banner.tap(position=pos)
        else:
            banner.click(position=pos)
        expect(face.locator(".reader-blackout")).to_be_visible()
        expect(page.locator(".reader-chapter h2 [data-face]")).to_have_count(1)
    page.emulate_media(reduced_motion="reduce")
    expect(sky).to_have_count(0)
    expect(toggle).to_have_count(0)
    page.emulate_media(reduced_motion="no-preference")
    expect(sky).to_be_visible()
    page.goto(site+"?theme=vale#welcome")
    page.select_option("#reading-mode","dark")
    expect(sky).to_have_count(0)
    assert not errors, errors
    page.close()
    print("PASS", width, "Hunter’s Moon, portrait interactions, pause, reduced motion and reading mode")


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for viewport in [1440,390]:
            check(browser,viewport)
        browser.close()
