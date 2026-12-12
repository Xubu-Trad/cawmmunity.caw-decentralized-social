import json
import os
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright, expect

fixture = json.load(sys.stdin)
with sync_playwright() as playwright:
    browser = playwright.chromium.launch()
    page = browser.new_page()
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.goto(fixture["url"])
    page.get_by_role("link", name="Review and sign a test CAW transfer").click()
    page.wait_for_url("**/quantum-transfer", wait_until="load")
    page.set_viewport_size({"width": 360, "height": 780})
    status = page.locator("#status")
    review = page.get_by_role("button", name="Review transfer")
    sign = page.get_by_role("button", name="Sign reviewed transfer")
    amount = page.locator("#amount")
    seed = page.locator("#seed")
    terms = page.locator("#terms")
    output = page.locator("#result")
    upload = {"name": "disposable.bin", "mimeType": "application/octet-stream",
              "buffer": bytes.fromhex(fixture["seed"])}

    def fits_screen():
        assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")

    def mismatched_nonce(route):
        response = route.fetch()
        quote = response.json()
        quote["nonce"] = str(int(quote["nonce"]) + 1)
        route.fulfill(response=response, json=quote)

    for field in ["custody", "recipient"]:
        page.locator("#" + field).fill(fixture[field])
    amount.fill("1")
    with page.expect_response("**/quantum-clock") as clock:
        page.get_by_role("button", name="24 hours").click()
    start = clock.value.json()["blockTime"]
    expect(page.locator("#validAfter")).to_have_value(str(start))
    expect(page.locator("#deadline")).to_have_value(str(start + 86400))
    review.click()
    expect(sign).to_be_enabled()
    fits_screen()
    if os.environ.get("CAW_PORTAL_SHOTS"):
        for width in (1280, 360):
            page.set_viewport_size({"width": width, "height": 850})
            fits_screen()
            page.screenshot(path=Path(os.environ["CAW_PORTAL_SHOTS"])/f"transfer-{width}.png", full_page=True)
    page.locator("#deadline").fill(str(start + 86401))
    expect(sign).to_be_disabled()
    expect(terms).to_be_hidden()
    review.click()
    expect(status).to_contain_text("at most 24 hours")
    expect(page.locator("#deadline")).to_have_attribute("aria-invalid", "true")
    for field in ["validAfter", "deadline"]:
        page.locator("#" + field).fill(str(fixture[field]))
    amount.fill("2")
    review.click()
    expect(status).to_contain_text("Insufficient test CAW")
    expect(sign).to_be_disabled()
    amount.fill("1")

    page.route("**/quantum-quote?*", mismatched_nonce)
    review.click()
    expect(status).to_contain_text("disagree with the contract digest")
    expect(sign).to_be_disabled()
    page.unroute("**/quantum-quote?*", mismatched_nonce)
    review.click()
    expect(sign).to_be_enabled()
    amount.fill("0.5")
    expect(sign).to_be_disabled()
    amount.fill("1")
    review.click()
    expect(sign).to_be_enabled()
    seed.set_input_files({**upload, "buffer": b"short"})
    sign.click()
    expect(status).to_contain_text("32-byte seed")
    expect(output).to_have_value("")
    seed.set_input_files(upload)

    # A second read must still agree before producing a signature.
    def changed_balance(route):
        response = route.fetch()
        quote = response.json()
        quote["balance"] = str(int(quote["balance"]) + 1)
        route.fulfill(response=response, json=quote)

    page.route("**/quantum-quote?*", changed_balance)
    sign.click()
    expect(status).to_contain_text("Transfer terms changed")
    expect(seed).to_have_value("")
    expect(output).to_have_value("")
    expect(sign).to_be_disabled()
    page.unroute("**/quantum-quote?*", changed_balance)
    review.click()
    expect(sign).to_be_enabled()
    page.locator("summary").click()
    for value in [fixture["custody"], fixture["recipient"], fixture["domain"], fixture["digest"],
                  f'({fixture["validAfter"]})', f'({fixture["deadline"]})', "Amount: 1.0 CAW",
                  "Available: 1.0 CAW", "Balance after transfer: 0.0 CAW", "Nonce: 0", "Chain: 1337"]:
        expect(terms).to_contain_text(value)
    fits_screen()
    seed.set_input_files(upload)
    sign.click()
    expect(status).to_contain_text("Signature verified")
    expect(sign).to_be_disabled()
    expect(seed).to_have_value("")
    packet = output.input_value()
    assert fixture["seed"] not in packet
    assert json.loads(packet)["digest"] == fixture["digest"]
    fits_screen()
    # Keep the signed test packet out of the actual clipboard.
    page.evaluate("""Object.defineProperty(navigator, 'clipboard', {
      value: {writeText: async value => { window.copied = value; }}
    })""")
    page.get_by_role("button", name="Copy signed transfer").click()
    expect(page.locator("#copy-status")).to_contain_text("copied")
    assert page.evaluate("window.copied") == packet
    page.set_viewport_size({"width": 1280, "height": 900})
    fits_screen()
    page.get_by_role("button", name="New transfer").click()
    expect(amount).to_have_value("")
    expect(terms).to_be_hidden()
    expect(output).to_have_value("")
    expect(sign).to_be_disabled()
    assert not errors, errors
    print(packet)
    browser.close()
