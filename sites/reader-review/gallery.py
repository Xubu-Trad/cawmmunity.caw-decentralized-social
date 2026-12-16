"""Capture public reading UI from a pinned local build. No real visitors or website writes."""
from hashlib import sha256
from pathlib import Path
import json
import runpy
import sys
from playwright.sync_api import expect, sync_playwright
from check_access import inventory
from check_first import load_manifest

suite = runpy.run_path(str(Path(__file__).resolve().parents[1] / 'reading/screens.py'))


def capture(src, dest):
    if not __debug__:
        raise RuntimeError('Run without -O')
    root = sha256((src/'SHA256SUMS').read_bytes()).hexdigest()
    if root != inventory:
        manifest = load_manifest(src.parent/'separate.json')
        assert manifest['inventory'] == root and manifest['sourceInventory'] == inventory
    for line in (src/'SHA256SUMS').read_text().splitlines():
        pin, path = line.split('  ')
        assert sha256((src/path).read_bytes()).hexdigest() == pin
    dest.mkdir()
    shots = []
    with sync_playwright() as pw, suite['service'](src) as origin:
        browser = pw.chromium.launch()
        for width in (390, 1440):
            errors = []
            page = suite['fixture'](browser, origin, width, errors)
            page.set_default_timeout(11000)

            def route(path, lang):
                page.goto(origin + '/' + path)
                page.locator('header .choose-language').first.wait_for()
                suite['switch'](page, lang)
                page.evaluate('document.fonts.ready')
                page.evaluate('window.scrollTo({top:0,behavior:"instant"})')

            def save(name, element=None):
                assert not suite['report'](page)
                assert not page.evaluate('window.csp||[]')
                output = dest / (name + '-' + str(width) + '.jpg')
                shot = element if element is not None else page
                shot.screenshot(path=output, type='jpeg', quality=87, animations='disabled')
                shots.append(dict(file=output.name, language=page.locator('html').get_attribute('lang'),
                                  sha256=sha256(output.read_bytes()).hexdigest()))

            route('', 'en')
            save('home')
            sheet = page.locator('details.availability')
            sheet.locator('summary').click()
            save('availability', sheet)
            route('codes.html', 'ja')
            save('guide')
            if width == 390:
                page.locator('header .choose-language').first.click()
                expect(page.locator('#language-search')).to_be_focused()
                save('languages')
                page.keyboard.press('Escape')
                page.locator('.trail button').first.click()
                expect(page.locator('.guide-sheet[open]')).to_be_visible()
                save('guide-steps')
                page.keyboard.press('Escape')
            route('ledger.html', 'fa')
            page.locator('details.availability summary').click()
            save('ledger', page.locator('.access-explainer'))
            route('', 'es')
            page.locator('details.availability summary').click()
            page.locator('details.availability a[href="#explore"]').click()
            table = page.locator('details.fee-table')
            table.wait_for()
            if not table.evaluate('el=>el.open'):
                table.locator('summary').click()
            page.locator('#example-amount').fill('40000')
            page.locator('#example-amount').blur()
            save('fees', table if width == 1440 else page.locator('.try-amount'))
            suite['legacy']['finish'](page, errors)
        browser.close()
        result = dict(source=root, browser=browser.version, captures=shots,
                      local=True, hosted=False, published=False)
    (dest/'capture.json').write_text(json.dumps(result, indent=2)+'\n')
    print(len(shots),'local captures', root)


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('Usage: gallery.py PREVIEW NEW_DIRECTORY')
    capture(Path(sys.argv[1]), Path(sys.argv[2]))
