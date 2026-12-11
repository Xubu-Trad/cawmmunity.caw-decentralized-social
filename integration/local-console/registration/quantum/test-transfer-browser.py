import json
import sys
from playwright.sync_api import sync_playwright, expect

fixture = json.load(sys.stdin)
with sync_playwright() as playwright:
    browser = playwright.chromium.launch()
    page = browser.new_page()
    page.goto(fixture["url"])
    page.get_by_role("link", name="Review and sign a test CAW transfer").click()
    page.wait_for_url("**/quantum-transfer", wait_until="load")
    for field in ["custody", "recipient", "deadline"]:
        page.locator(f'[name="{field}"]').fill(str(fixture[field]))
    amount = page.locator('[name="amount"]')
    amount.fill("1")
    review = page.get_by_role("button", name="Review transfer")
    sign = page.get_by_role("button", name="Sign reviewed transfer")
    def mismatched_nonce(route):
        response = route.fetch()
        quote = response.json()
        quote["nonce"] = str(int(quote["nonce"]) + 1)
        route.fulfill(response=response, json=quote)

    page.route("**/quantum-quote?*", mismatched_nonce)
    review.click()
    expect(page.locator("#status")).to_contain_text("disagree with the contract digest")
    expect(sign).to_be_disabled()
    page.unroute("**/quantum-quote?*", mismatched_nonce)
    review.click()
    expect(sign).to_be_enabled()
    amount.fill("2")
    expect(sign).to_be_disabled()
    amount.fill("1")
    review.click()
    terms = page.locator("#terms")
    for value in [fixture["custody"], fixture["recipient"], fixture["domain"], fixture["digest"],
                  f'({fixture["deadline"]})', "Amount: 1.0 CAW", "Nonce: 0", "Chain: 1337"]:
        expect(terms).to_contain_text(value)
    page.locator("#seed").set_input_files({"name":"disposable.bin","mimeType":"application/octet-stream",
                                          "buffer":bytes.fromhex(fixture["seed"])})
    sign.click()
    expect(page.locator("#status")).to_contain_text("Signature verified")
    print(page.locator("#result").input_value())
    browser.close()
