"""Run with --separate-relay against a fresh disposable test-caw-runtime.mjs --portal."""
import importlib.util
import os
from pathlib import Path
import re
import sys
from urllib.parse import urlsplit

from playwright.sync_api import expect, sync_playwright

from test_dm_history import nonce, send, start, unlock


# Independent expectations, not generated from the board routing table.
PAGES = {
    'feed': '#timeline article',
    'following': '#topic a[href="#following"][aria-current="true"]',
    'threads': '#timeline .preview',
    'conversation': '#timeline article',
    'compose': '#composer textarea',
    'profile': '.bio',
    'workshop': '#wallet-page #connect',
    'review': '#runtime #inspect-action',
    'messages': '#direct-connect',
    'before-transfer': '#dm-unlock',
    'former-owner': '#dm-unlock',
    'pending-recovery': '#dm-unlock',
    'shared-history': '#direct-connect',
    'inherited': '#dm-unlock',
    'saved': '#dm-unlock',
    'handoff-review': '#succession #review-handoff',
    'handoff-receipt': '#succession #handoff-code',
    'handoff-history': '#dm-unlock',
    'confirmed': '#dm-unlock',
    'attested': '#succession #review-handoff',
    'archive-recovery': '#dm-open-file',
    'third-owner': '#dm-unlock',
    'flock': '#fly',
    'flight': '#fly',
    'palette': '#palette[open] #tint',
    'custom': '#palette[open] #tint-code',
}
TOOLS = {'crossing': '/quantum-transfer', 'archive': '/checkpoint', 'watch': '/checkpoint/following'}
NAMES = ('evergreen', 'nightowl')
POSTS = ('Can you see my message from the workshop?', 'Testing the journal from my phone.')
REPLIES = ('Your post came through on mobile.', 'I can see this one on desktop.')


def load_fixture():
    spec = importlib.util.spec_from_file_location('social_fixture', Path(__file__).with_name('test-social-browser.py'))
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class TouchBrowser:
    """Use the social fixture's disposable wallet in a separate touch context."""
    def __init__(self, browser):
        self.browser = browser

    def new_page(self, *, viewport):
        return self.browser.new_page(viewport={**viewport, 'height': 844}, is_mobile=True, has_touch=True)


def activate(page, target):
    if page.viewport_size['width'] == 390:
        target.tap()
    else:
        target.click()


def check_width(page):
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (page.url, page.viewport_size)


def capture(page, name):
    if os.environ.get('CAW_PORTAL_SHOTS'):
        page.evaluate("""async () => {
          const banner=document.querySelector('.sky .panorama');
          if (banner?.src) await banner.decode();
          await document.fonts.ready;
        }""")
        target = Path(os.environ['CAW_PORTAL_SHOTS']) / f"live-{name}-{page.viewport_size['width']}.png"
        page.screenshot(path=target)


def catalog(page):
    if urlsplit(page.url).fragment != '/boards':
        activate(page, page.locator('a[href="#/boards"]:visible').first)
    page.wait_for_url('**/#/boards')
    links = page.locator('a[data-topic]')
    expect(links).to_have_count(29)
    assert set(links.evaluate_all('nodes => nodes.map(a => a.dataset.topic)')) == PAGES.keys() | TOOLS.keys()
    check_width(page)


def open_board(page, topic):
    catalog(page)
    activate(page, page.locator(f'a[data-topic="{topic}"]'))
    if topic in TOOLS:
        page.wait_for_url(lambda url: urlsplit(url).path == TOOLS[topic])
        return
    page.wait_for_url('**/#/board/' + topic)
    expect(page.locator(f'[data-live-topic="{topic}"]').first).to_be_visible()
    expect(page.locator(PAGES[topic]).first).to_be_visible(timeout=40000)
    expect(page.locator('a[data-topic]:visible')).to_have_count(0)
    check_width(page)


def public_flow(fixture, pages, index):
    author, reader = pages[index], pages[1-index]
    text, answer = POSTS[index], REPLIES[index]
    open_board(author, 'compose')
    author.fill('#body', text)
    author.click('#publish')
    fixture.pay(author, '5,000')
    original = author.locator('#timeline article').filter(has_text=text).first
    expect(original).to_be_visible(timeout=40000)
    tx = original.get_attribute('data-hash')
    assert re.fullmatch('0x[0-9a-f]{64}', tx)

    open_board(reader, 'feed')
    reader.click('#reload-social')
    card = reader.locator(f'#timeline [data-hash="{tx}"]')
    expect(card).to_contain_text(text, timeout=40000)
    card.locator('.person').click()
    expect(reader.locator('.bio')).to_contain_text('@' + NAMES[index])
    reader.click('[data-op="follow"]')
    fixture.pay(reader, '30,000')
    expect(reader.locator('.bio')).to_contain_text('Following', timeout=40000)
    open_board(reader, 'following')
    expect(card).to_be_visible()
    card.locator('[data-op="reply"]').click()
    expect(reader.locator('#reply-to')).to_contain_text(NAMES[index])
    reader.fill('#body', answer)
    reader.click('#publish')
    expect(reader.locator('#review-data')).to_contain_text(tx)
    fixture.pay(reader, '5,000')
    expect(reader.locator('#timeline')).to_contain_text(answer, timeout=40000)
    open_board(author, 'profile')
    expect(author.locator('.bio')).to_contain_text('@' + NAMES[index])
    author.click('#reload-social')
    expect(author.locator('.bio')).to_contain_text('1 follower', timeout=40000)
    open_board(author, 'threads')
    # A thread preview shows the opening post. The reply is in the conversation.
    author.locator('#timeline .preview').filter(has_text=text).click()
    expect(author.locator('#timeline article')).to_have_count(2)
    expect(author.locator('#timeline')).to_contain_text(text)
    expect(author.locator('#timeline')).to_contain_text(answer)
    check_width(author)
    capture(author, 'conversation')
    print('PASS compose, profile, follow, paid reply and linked thread from', author.viewport_size['width'])


def private_flow(pages):
    before = [nonce(page) for page in pages]
    for page in pages:
        open_board(page, 'messages')
    start(*pages)
    texts = ['A note from the workshop.', 'I got it on my phone.']
    for i, text in enumerate(texts):
        send(pages[i], pages[1-i], text)
    pages[0].click('#direct-end')
    expect(pages[1].locator('#direct-status')).to_contain_text('Chat ended')
    for page in pages:
        open_board(page, 'saved')
        expect(page.locator('#dm-entries')).to_be_empty()
        assert unlock(page, 2) == texts[::-1]
        catalog(page)
        expect(page.locator('#dm-entries')).to_be_empty()
    assert before == [nonce(page) for page in pages]
    print('PASS bidirectional private chat, signed saved history, clearing on exit and no DM transactions')


def every_topic(page, index):
    width = page.viewport_size['width']
    catalog(page)
    page.evaluate('window.scrollTo(0,0)')
    capture(page, 'boards')
    before = nonce(page)
    for topic in PAGES:
        print('Checking', width, topic)
        open_board(page, topic)
        if topic in ('palette', 'custom'):
            if topic == 'custom':
                page.fill('#tint-code', '#39bcff')
                expect(page.locator('#tint')).to_have_value('#39bcff')
            page.click('#theme-done')
        if topic == 'saved':
            expect(page.locator('#dm-entries')).to_be_empty()
    assert nonce(page) == before
    # Last because these existing tools use their own HTML documents.
    for topic in TOOLS:
        print('Checking', width, topic)
        open_board(page, topic)
        if topic == 'crossing':
            page.click('[data-seconds="600"]')
            expect(page.locator('#deadline')).to_have_value(re.compile(r'^[0-9]+$'))
            assert int(page.input_value('#deadline')) - int(page.input_value('#validAfter')) == 600
        elif topic == 'archive':
            page.click('#example')
            expect(page.locator('#status')).to_contain_text('1 verified · 0 unresolved')
        else:
            page.fill('#name', NAMES[index])
            page.click('form [type="submit"]')
            expect(page.locator('#items')).to_contain_text(POSTS[1-index], timeout=40000)
            expect(page.locator('#status')).to_contain_text('0 unresolved')
            page.click('#stop')
        check_width(page)
        page.go_back()
        page.wait_for_url('**/#/boards')
        catalog(page)
    print('PASS 29 working topics, transfer clock, sample proof and live followed posts at', width)


if __name__ == '__main__':
    if '--separate-relay' not in sys.argv:
        raise SystemExit('Run on a fresh disposable --portal with --separate-relay')
    fixture = load_fixture()
    with fixture.client_origin(), sync_playwright() as pw:
        browser = pw.chromium.launch()
        try:
            pages = [fixture.participant(browser, NAMES[0], 1440),
                     fixture.participant(TouchBrowser(browser), NAMES[1], 390)]
            assert pages[1].evaluate('navigator.maxTouchPoints > 0 && innerWidth === 390')
            before = [int(nonce(page), 16) for page in pages]
            for index in range(2):
                public_flow(fixture, pages, index)
            # Each wallet approves three exact fees and signs the three paid actions.
            assert [int(nonce(page), 16) for page in pages] == [n + 6 for n in before]
            private_flow(pages)
            for index, page in enumerate(pages):
                every_topic(page, index)
            assert not fixture.errors, fixture.errors
        finally:
            browser.close()
