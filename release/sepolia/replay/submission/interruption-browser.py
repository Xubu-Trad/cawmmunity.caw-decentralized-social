"""Smoke test the six offline delivery cases. Only render checked Issue 6 inputs."""
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent


def check(browser, engine, p, width, shots):
    ctx = browser.new_context(viewport={"width": width, "height": 920},
                              reduced_motion="reduce", service_workers="block",
                              offline=engine != "webkit")
    ctx.route(re.compile("^https?://", re.IGNORECASE), lambda route: route.abort())
    page = ctx.new_page()
    problems = []
    page.on("request", lambda req: problems.append("network") if req.url != p.as_uri() else None)
    page.on("pageerror", lambda _: problems.append("script"))
    page.on("console", lambda msg: problems.append("policy") if msg.type == "error" else None)
    page.goto(p.as_uri())

    def layout():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
        assert page.locator(".path").count() == 6
        assert not page.locator("a,form,iframe,script,img,input,video,audio,[onclick]").count()
        assert not problems, problems

    layout()
    assert "0x6813Eb" in page.locator(".terms").inner_text()
    assert "One local post only" in page.locator(".terms").inner_text()
    assert "1800003601" in page.locator(".terms").inner_text()
    assert page.locator(".terms dd").nth(8).evaluate(
        "(el) => el.offsetHeight <= Math.ceil(parseFloat(getComputedStyle(el).lineHeight)) + 1")
    direct = page.locator('[data-case="direct"]')
    assert "5000" in direct.inner_text()
    assert "1666.666666666666666666" in direct.inner_text()
    assert "3333.333333333333333333" in direct.inner_text()
    assert "Rejected at nonce" in direct.inner_text()
    if shots and engine == "chromium":
        page.screenshot(path=shots / f"delivery-{width}.png", caret="initial")
    for case in ("no-arrival", "other-first", "at-deadline", "late", "too-late-to-start"):
        row = page.locator(f'[data-case="{case}"]')
        control = row.locator("summary").first
        control.focus()
        page.keyboard.press("Enter")
        assert row.get_attribute("open") is not None
        body = row.inner_text()
        if case in ("no-arrival", "too-late-to-start"):
            assert "No receipt to compare" in body and "Credit after" not in body
        else:
            assert "Action counter" in body
            if case != "other-first":
                assert "Reverted locally" in body
                assert "Native gas paid" in body
        layout()
        page.keyboard.press("Enter")
        assert row.get_attribute("open") is None
    page.set_viewport_size({"width": 844 if width == 390 else 390, "height": 540})
    layout()
    ctx.close()
    print("PASS", engine, browser.version, width, flush=True)


if __name__ == "__main__":
    if not __debug__ or len(sys.argv) > 3:
        raise SystemExit("Enable assertions. Optional arguments are a report or - and a new output folder.")
    output = Path(sys.argv[2]) if len(sys.argv) == 3 else None
    if output:
        output.mkdir(mode=0o700)
    report = str(Path(sys.argv[1]).absolute()) if len(sys.argv) > 1 and sys.argv[1] != "-" else "-"
    with tempfile.TemporaryDirectory(prefix="delivery-") as root:
        page_file = Path(root).resolve() / "index.html"
        result = subprocess.run(["node", "interruption-page.mjs", report, "22", "node"],
                                capture_output=True, cwd=HERE, timeout=90, check=True)
        page_file.write_bytes(result.stdout)
        with sync_playwright() as pl:
            engines = os.getenv("ENGINES", "chromium webkit").split()
            assert engines and set(engines) <= {"chromium", "webkit", "firefox"}
            for engine in engines:
                with getattr(pl, engine).launch() as browser:
                    for width in (390, 820, 1440):
                        check(browser, engine, page_file, width, output)
