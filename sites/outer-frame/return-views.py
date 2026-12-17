"""Local observations of ordinary browser navigation. Only fictional profiles."""
import json,os,sys,re
from pathlib import Path
from playwright.sync_api import sync_playwright
origin=os.environ['TEST_URL']
assert __debug__ and re.fullmatch(r'http://127\.0\.0\.1:[0-9]+',origin)
url=origin+'/#journal/profile'
results=[]
def state(p):
    p.locator('.profile-editor,.commons .guest').first.wait_for(state='attached')
    p.wait_for_timeout(250)
    return 'account' if p.locator('.profile-editor').count() else 'guest'
with sync_playwright() as pw:
 for name in ['chromium','webkit','firefox']:
    b=getattr(pw,name).launch(executable_path=os.getenv('CAW_'+name.upper()+'_BIN'))
    a=b.new_context(reduced_motion='reduce',viewport={'width':390,'height':844})
    a.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
    page=a.new_page()
    page.on('pageerror', lambda e:print('Local test error',str(e)[:134],flush=True))
    page.goto(url)
    assert state(page)=='guest'
    page.locator('.commons a[href^="/signin-with-chatgpt"]').first.click()
    page.get_by_text('nightferry',exact=True).click()
    if '--guest' in sys.argv:
        page.locator('[data-local-continue]').wait_for(timeout=10000)
        page.locator('[data-local-continue]').click()
    page.locator('.profile-editor').wait_for(timeout=15000)
    assert state(page)=='account'
    # Model a local tab opened by a same-origin parent and a clean new tab.
    with a.expect_page() as child:
        page.evaluate('()=>{window.open(location.href,"_blank")}')
    other=child.value
    q=state(other)
    other.close()
    same=a.new_page()
    same.goto(url)
    fresh=state(same)
    other_browser=b.new_context(reduced_motion='reduce')
    other_browser.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin+'/') else r.abort())
    guest=other_browser.new_page()
    guest.goto(url)
    isolated=state(guest)
    page.reload()
    restored=state(page)
    row={'browser':name,'tabWithOpener':q,'newTab':fresh,'independentProfile':isolated,'reload':restored}
    results.append(row)
    print(row,flush=True)
    b.close()
Path(sys.argv[1]).write_text(json.dumps({'scope':'Loopback fictional users. A child tab is not another device.','outcomes':results},indent=2)+'\n')
if '--guest' in sys.argv:
    assert all(set(list(item.values())[1:])=={'guest'} for item in results)
