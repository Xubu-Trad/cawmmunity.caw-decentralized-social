"""Offline checks of the packaged developer guide and production Sepolia worker.

Run after node sites/build.mjs. Only the clock and provider responses are
controlled. The worker loads the exact built bytes via importScripts.
"""
import json
from pathlib import Path

from playwright.sync_api import expect, sync_playwright


HERE = Path(__file__).resolve().parent
GUIDE = HERE.parents[2] / "sites/dist/cawmmunity.codes"
ORIGIN = "https://localhost/"
ROOT = "0xcb039f9f97e8da8b189d6640c936936c81e97c5d69f0adff6a3045664c646990"
HEADERS = {"Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "content-type",
           "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Cache-Control": "no-store"}


def load(name):
    return json.loads((HERE.parent / "observer" / (name + ".json")).read_text(encoding="utf-8"))


class Recording:
    def __init__(self, case):
        anchor, rotation = load("previous-period"), load("rotation")
        tip = load("advanced-tip")
        self.clock = tip["at"]
        self.bootstrap = anchor["bootstrap"]
        self.updates = [anchor["transition"], *rotation["transitions"]]
        self.finality = tip["update"]
        self.execution = tip["execution"]
        self.proof = load("beacon-state")
        self.methods = []
        self.loaded = False
        if case == "signature":
            # A valid BLS signature for a different block exercises verification
            # instead of merely rejecting malformed signature bytes.
            self.finality["data"]["sync_aggregate"]["sync_committee_signature"] = (
                rotation["update"]["data"]["sync_aggregate"]["sync_committee_signature"])
        elif case == "committee":
            self.updates[0]["data"]["next_sync_committee"] = (
                self.bootstrap["data"]["current_sync_committee"])
        elif case == "header":
            # Retain the signed block hash but change the state commitment.
            self.execution["stateRoot"] = rotation["execution"]["stateRoot"]
        elif case == "storage":
            self.proof["storageProof"][1]["proof"].pop()
        elif case == "expired":
            slot = int(self.finality["data"]["finalized_header"]["beacon"]["slot"])
            self.clock = 1655733600 + slot * 12 + 3601
        else:
            assert case == "valid"

    def intercept(self, route):
        request = route.request
        url = request.url
        if url.startswith(ORIGIN):
            filename = url[len(ORIGIN):].split("?")[0] or "index.html"
            assert "/" not in filename
            if filename == "proof-reader.js":
                return route.fulfill(content_type="text/javascript", headers=HEADERS,
                                     body=f'Date.now=()=>{self.clock * 1000};importScripts("/bundled-reader.js");')
            if filename == "bundled-reader.js":
                self.loaded = True
                return route.fulfill(path=GUIDE / "proof-reader.js", headers=HEADERS)
            return route.fulfill(path=GUIDE / filename)
        if request.method == "OPTIONS":
            return route.fulfill(status=204, headers=HEADERS)
        if url.endswith("/bootstrap/" + ROOT):
            data = self.bootstrap
        elif "/updates?" in url:
            data = self.updates
        elif url.endswith("/finality_update"):
            data = self.finality
        else:
            body = request.post_data_json
            method, args = body["method"], body["params"]
            self.methods.append(method)
            if method == "eth_getBlockByHash":
                assert args == [self.execution["hash"], False]
                value = self.execution
            else:
                assert method == "eth_getProof"
                assert args == [self.proof["address"], [row["key"] for row in self.proof["storageProof"]],
                                {"blockHash": self.execution["hash"], "requireCanonical": True}]
                value = self.proof
            data = {"id": body["id"], "jsonrpc": "2.0", "result": value}
        return route.fulfill(json=data, headers=HEADERS)


def exercise(browser, width):
    page = browser.new_page(viewport={"width": width, "height": 844}, reduced_motion="reduce",
                            service_workers="block")
    sample = Recording("valid")
    page.route("**/*", lambda route: sample.intercept(route))
    page.add_init_script(f'Date.now=()=>{sample.clock * 1000}')
    page.goto(ORIGIN + "#account-proof")
    page.fill("#proof-root", ROOT)
    run = page.locator("#proof-check")
    result = page.locator("#proof-result")
    status = page.locator("#proof-status")
    for case, reason in [("valid", None), ("signature", "committee signature"),
                         ("committee", "committee branch"), ("header", "signature and execution link"),
                         ("storage", "beacon-roots contract storage"), ("expired", "time window"),
                         ("valid", None)]:
        sample = Recording(case)
        run.click()
        expect(run).to_be_enabled(timeout=30000)
        assert sample.loaded, "Production worker did not load"
        expected = ["eth_getBlockByHash"]
        if case in ("storage", "valid"):
            expected.append("eth_getProof")
        assert sample.methods == expected, (case, sample.methods, status.inner_text())
        if reason:
            expect(status).to_contain_text("Stopped at")
            expect(status).to_contain_text(reason)
            expect(result).to_be_empty()
        else:
            expect(result).to_contain_text("Sepolia block 12331761")
            expect(result).to_contain_text("Beacon-roots storage verified")
            expect(result).to_contain_text("No CAW account checked")
        print("PASS", width, case, flush=True)
    page.close()


if __name__ == "__main__":
    with sync_playwright() as pw:
        browser = pw.chromium.launch()
        for width in (1440, 390):
            exercise(browser, width)
        browser.close()
