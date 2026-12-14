"""Exercise the packaged observer at two viewport sizes, with every request intercepted.

Run after `node sites/build.mjs` using Python Playwright and Chromium.
The fixtures and controlled clock make this a UI test, never a live observation.
"""
from datetime import datetime, timezone
import json
from pathlib import Path
import re
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright


SITES = Path(__file__).resolve().parent
ROOT = SITES / "dist" / "cawmmunity.codes"
SAMPLES = SITES.parent / "release" / "sepolia" / "observer"
HEADER = json.loads((SAMPLES / "sample-header.json").read_text(encoding="utf-8"))
PARENT = json.loads((SAMPLES / "sample-parent.json").read_text(encoding="utf-8"))
GENESIS = {
    "number": "0x0",
    "hash": "0x25a5cc106eea7138acab33231d7160d69cb777ee0c2c553fcddf5138993e6dd9",
    "parentHash": "0x" + "00" * 32,
}
BLOCKS = {"0x0": GENESIS, "finalized": HEADER, HEADER["number"]: HEADER, PARENT["number"]: PARENT}
ORIGIN = "https://cawmmunity.codes"
PROVIDERS = ("ethereum-sepolia-rpc.publicnode.com", "rpc.sepolia.ethpandaops.io")
ALTERNATE = (PROVIDERS[0], "sepolia.gateway.tenderly.co")
CORS = {
    "Access-Control-Allow-Origin": ORIGIN,
    "Access-Control-Allow-Headers": "content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Cache-Control": "no-store",
}


def run(browser, width, height):
    touch = width < 600
    context = browser.new_context(
        viewport={"width": width, "height": height}, is_mobile=touch, has_touch=touch,
        accept_downloads=True, service_workers="block",
    )
    errors, calls, downloads, pending = [], [], [], []
    phase = "load"

    def intercept(route):
        request = route.request
        target = urlsplit(request.url)
        if target.scheme == "https" and target.netloc == "cawmmunity.codes" and request.method == "GET":
            path = ROOT / (target.path[1:] or "index.html")
            if path.resolve().parent == ROOT.resolve() and path.is_file():
                route.fulfill(path=path)
                return

        # Fail closed, including for unknown hosts, URL parameters and signing or write methods.
        def refuse(reason):
            errors.append((reason, request.method, target.netloc, target.path))
            route.abort()

        pair = ALTERNATE if phase == "alternate" else PROVIDERS
        if (phase == "load" or target.scheme != "https" or target.netloc not in pair
                or target.path != "/" or target.query or target.fragment):
            return refuse("Unrequested connection")
        if request.method == "OPTIONS":
            return route.fulfill(status=204, headers=CORS)
        if request.method != "POST":
            return refuse("Expected a JSON-RPC read")
        if request.headers.get("referer") or request.headers.get("cookie"):
            return refuse("Unexpected identifying headers")
        message = json.loads(request.post_data)
        if (not isinstance(message, dict) or message.get("jsonrpc") != "2.0" or "id" not in message):
            return refuse("Nonstandard JSON-RPC request")
        method, params = message.get("method"), message.get("params")
        if method == "eth_chainId" and params == []:
            key = "chain"
            value = "0x1" if phase == "wrong chain" and target.netloc == PROVIDERS[1] else "0xaa36a7"
        elif (method == "eth_getBlockByNumber" and isinstance(params, list) and len(params) == 2
              and params[1] is False and isinstance(params[0], str) and params[0] in BLOCKS):
            key = params[0]
            value = {**BLOCKS[key], "uncles": [], "transactions": [], "withdrawals": []}
        else:
            return refuse("Unexpected RPC method or block selection")
        calls.append((phase, target.netloc, key))
        if phase == "busy" and target.netloc == PROVIDERS[1]:
            return route.fulfill(status=429, headers=CORS, body="ignore remote text")
        result = {"jsonrpc": "2.0", "id": message["id"], "result": value}
        # Leave one request in flight so the previously successful observation
        # cannot be downloaded while a replacement is being checked.
        if value == "0x1":
            pending.append((route, result))
            return
        route.fulfill(headers=CORS, json=result)

    try:
        context.route("**/*", intercept)
        page = context.new_page()
        page.set_default_timeout(12000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.on("download", lambda item: downloads.append(item))
        page.clock.set_fixed_time(datetime.fromtimestamp(int(HEADER["timestamp"], 16) + 90, timezone.utc))
        page.goto(ORIGIN + "/")
        button = page.locator("#check-sepolia")
        status = page.locator("#observation-status")
        details = page.locator("#observation-details")
        save = page.locator("#download-observation")

        def press(control):
            if touch:
                control.tap()
            else:
                control.click()

        def viewport():
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), width

        def success(pair=PROVIDERS):
            expect(status).to_contain_text(re.compile(r"\bagree\b", re.I))
            expect(button).to_be_enabled()
            expect(details).to_be_visible()
            expect(details).to_contain_text(HEADER["hash"])
            expect(save).to_be_visible()
            for host in pair:
                read = {key for step, origin, key in calls if step == phase and origin == host}
                assert {"chain", "0x0", "finalized", HEADER["number"], PARENT["number"]} <= read, calls
            viewport()
            assert not errors, errors

        expect(button).to_be_visible()
        expect(status).to_have_attribute("role", "status")
        expect(details).to_be_hidden()
        expect(save).to_be_hidden()
        button.scroll_into_view_if_needed()
        assert not calls and not downloads and not errors, (calls, errors)
        phase = "first check"
        press(button)
        success()
        with page.expect_download() as report:
            press(save)
        data = json.loads(report.value.path().read_text(encoding="utf-8"))
        assert data["header"] == HEADER and data["parent"] == PARENT
        assert data["parent"]["hash"] == data["header"]["parentHash"]
        assert data["sources"] == ["https://" + host for host in PROVIDERS]
        assert data["chainId"] == 11155111 and data["genesis"] == GENESIS["hash"]
        assert data["observedAt"] == int(HEADER["timestamp"], 16) + 90
        for flag in ("consensusVerified", "executionVerified", "finalityVerified", "deploymentEnabled"):
            assert data[flag] is False

        phase = "wrong chain"
        press(button)
        expect(status).to_have_text(re.compile(r"^Checking"))
        expect(button).to_be_disabled()
        expect(details).to_be_hidden()
        expect(save).to_be_hidden()
        assert len(pending) == 1, (calls, errors)
        route, response = pending.pop()
        route.fulfill(headers=CORS, json=response)
        expect(status).to_have_text(re.compile(r"^No match recorded\."))
        expect(button).to_be_enabled()
        expect(details).to_be_hidden()
        expect(save).to_be_hidden()
        assert ("wrong chain", PROVIDERS[1], "chain") in calls
        assert len(downloads) == 1 and not errors, errors
        viewport()

        phase = "retry"
        press(button)
        success()
        assert len(downloads) == 1
        phase = "busy"
        press(button)
        expect(status).to_contain_text("eth_chainId response. HTTP 429")
        expect(status).not_to_contain_text("ignore remote text")
        expect(save).to_be_hidden()
        selector=page.locator("#comparison-provider")
        selector.select_option("tenderly")
        phase = "alternate"
        press(button)
        success(ALTERNATE)
        with page.expect_download() as alternate:
            press(save)
        data=json.loads(alternate.value.path().read_text(encoding="utf-8"))
        assert data["sources"] == ["https://"+host for host in ALTERNATE]
        selector.select_option("panda")
        expect(details).to_be_hidden()
        expect(save).to_be_hidden()
        assert not errors, errors
        print(f"PASS {width}×{height} observer, explicit two-provider reads, report, wrong chain and retry")
    finally:
        context.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch()
        try:
            for dimensions in [(1440, 900), (390, 844)]:
                run(browser, *dimensions)
        finally:
            browser.close()
