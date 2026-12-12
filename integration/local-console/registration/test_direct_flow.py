"""One live conversation between two disposable EVM wallet owners."""
from urllib.parse import urlsplit

from playwright.sync_api import expect


def check_direct(first, second, first_name, second_name, layout):
    pages = (first, second)
    packets = [[], []]

    def nonce(page):
        return page.evaluate("""async () => await window.fixtureRpc({
            method: 'eth_getTransactionCount', params: [window.testSigner.address, 'latest']
        })""")

    def capture(queue, invitations):
        def listener(request):
            path = urlsplit(request.url).path
            if path == "/direct/hello":
                invitations.append(request.post_data_json)
            if path == "/direct/send":
                data = request.post_data_json
                # Never retain tickets in the test's encrypted packet fixtures.
                assert set(data) == {"ticket", "seq", "body"} | ({"archive"} if data["seq"] else set())
                data.pop("ticket")
                queue.append(data)
        return listener

    def deliver(sender, message):
        recipient = 1 - sender
        source, destination = pages[sender], pages[recipient]
        field = source.locator("#direct-text")
        field.fill(message)
        expect(source.locator("#direct-send")).to_be_enabled()
        source.locator("#direct-send").click()
        expect(field).to_have_value("", timeout=15000)
        expect(destination.locator("#direct-messages .direct-message:not(.mine) p").last).to_have_text(
            message, timeout=15000
        )
        # seq 0 is the mutual key confirmation.
        queue = packets[sender]
        assert len(queue) >= 2
        envelope = queue[-1]
        assert envelope["seq"] == len(queue) - 1
        assert envelope["body"].startswith("0x")
        assert len(bytes.fromhex(envelope["body"][2:])) == 48
        assert set(envelope["archive"]) == {"anchor", "sealed", "sig"}
        sealed = envelope["archive"]["sealed"]
        assert set(sealed) == {"iv", "body", "wrapped", "peerWrapped"}
        assert sealed["wrapped"] != sealed["peerWrapped"]
        assert all(len(bytes.fromhex(sealed[k][2:])) == 384 for k in ("wrapped", "peerWrapped"))
        encrypted = bytes.fromhex(sealed["body"][2:])
        assert len(encrypted) == len(message.encode()) + 16
        assert message.encode() not in encrypted and message not in str(envelope)

    before = [nonce(page) for page in pages]
    invitations = []
    listeners = [capture(queue, invitations) for queue in packets]
    try:
        for page, peer, listener in zip(pages, (second_name, first_name), listeners):
            page.on("request", listener)
            page.evaluate("peer => { location.hash = '#messages/' + peer }", peer)
            expect(page.locator("#direct-peer")).to_have_value(peer, timeout=15000)
            expect(page.locator("#direct-send")).to_be_disabled()

        first.locator("#direct-connect").click()
        expect(first.locator("#direct-status")).to_contain_text("Waiting", timeout=15000)
        expect(first.locator("#direct-text")).to_be_disabled()
        second.locator("#direct-connect").click()
        for page in pages:
            expect(page.locator("#direct-status")).to_contain_text("Connected", timeout=20000)
            expect(page.locator("#direct-text")).to_be_enabled()

        assert len(invitations) == 2
        assert invitations[0]["vault"] != invitations[1]["vault"]
        for page, invitation in zip(pages, invitations):
            assert set(invitation) == {"from", "to", "key", "expires", "signer", "vault", "signature"}
            assert page.evaluate("""async offer => {
              const {chatIdentity, statement} = await import('/direct-protocol.mjs');
              const {keccak256, verifyMessage} = await import('/ethers.mjs');
              const {vaultFor} = await import('/dm-vault.mjs');
              const cfg = await (await fetch('/config')).json();
              const rpc = (method, params=[]) => ethereum.request({method, params});
              const context = await chatIdentity(rpc, cfg, offer.from, offer.to);
              const invitation = statement(context, offer);
              const vault = await vaultFor(cfg, context.self);
              return invitation.startsWith('community.caw / saved direct chat v3\\n') &&
                invitation.includes(keccak256(offer.vault)) &&
                verifyMessage(invitation, offer.signature) === context.self.owner &&
                context.self.owner === window.testSigner.address && vault.key === offer.vault &&
                vault.privateKey.type === 'private' && vault.privateKey.extractable === false;
            }""", invitation)

        deliver(0, "Did you see my first CAW?")
        deliver(1, "Yes! I opened the receipt and checked the payout.")
        deliver(0, "Nice. Catch you back in the feed.")
        for page in pages:
            expect(page.locator("#direct-messages .direct-message")).to_have_count(3)
        layout(first, "messages")

        second.locator("#direct-text").fill("🌿" * 421)
        expect(second.locator("#direct-count")).to_have_text("421 / 420")
        expect(second.locator("#direct-send")).to_be_disabled()
        deliver(1, "🌿" * 420)
        for queue in packets:
            assert [data["seq"] for data in queue] == [0, 1, 2]

        first.locator("#direct-end").click()
        for page in pages:
            expect(page.locator("#direct-status")).to_contain_text("Chat ended", timeout=15000)
            expect(page.locator("#direct-messages")).to_be_empty()
            expect(page.locator("#direct-send")).to_be_disabled()
        assert [nonce(page) for page in pages] == before
    finally:
        for page, listener in zip(pages, listeners):
            page.remove_listener("request", listener)
    print("PASS direct chat · both owners signed v3 browser vaults, non-extractable private keys, "
          "two encrypted key wraps per message, 420 Unicode limit, "
          "both views cleared, no EVM transactions", flush=True)
