"""Reuse the earlier English tests with the new menu and the two new paintings.
No active sites, sign-in or previously saved data. Output stays outside the build.
"""
import argparse
import os
from pathlib import Path
from shutil import copyfile, copytree
import subprocess
import sys
from tempfile import TemporaryDirectory
from qa import inventory

sites=Path(__file__).resolve().parents[1]

def once(body,marker,replacement):
    assert body.count(marker)==1,marker
    return body.replace(marker,replacement)

def prepare(folder,edition):
    assert inventory(edition)['mode']=='english'
    (folder/'integration').symlink_to(sites.parent/'integration',target_is_directory=True)
    dst=folder/'sites'
    dst.mkdir()
    copytree(edition/'preview',dst/'dist')
    for file in ['test-motion.py','test-custom-banners.py','tech-punk.webp']:
        copyfile(sites/file,dst/file)
    script=(sites/'test-browser.py').read_text()
    script=once(script,'PRESETS = ("vale", ','PRESETS = ("vale", "king", ')
    # Like Punk, the King uses two full paintings, not a composite sheet.
    # The gallery checks both hero art URLs and the opposite site's companion.
    script=once(script,'name not in ("punk","vale")','name not in ("punk","vale","king")')
    script=once(script,'def run(browser,','''def reveal(page,selector):
    link=page.locator(selector)
    expect(link).to_have_count(1)
    if not link.is_visible():
        menu=page.locator("#gate-more")
        expect(menu).to_be_visible()
        menu.click()
        expect(menu).to_have_attribute("aria-expanded","true")
        expect(link).to_be_visible()
    return link

def run(browser,''')
    # All exact selectors and URL expectations stay in place. Show the
    # disclosure before activating a link folded on a small screen.
    script=script.replace("page.locator(f'header nav", "reveal(page,f'header nav")
    script=script.replace("page.locator('header nav", "reveal(page,'header nav")
    script=script.replace("expect(reveal(page,f'header nav", "expect(page.locator(f'header nav")
    (dst/'test-browser.py').write_text(script)
    art=(sites/'test-artwork.py').read_text()
    art=once(art,'assert len(report) == 55','''assert len(report) == 57
    for site in ('tech','codes'):
        assert tuple(report['/'+site+'-king.webp'])==(2060,763)''')
    art=once(art,'10 presets','11 presets')
    (dst/'test-artwork.py').write_text(art)
    return dst

def run():
    parser=argparse.ArgumentParser()
    parser.add_argument('english',type=Path)
    suites=['artwork','custom-banners','motion','browser']
    parser.add_argument('--checks',nargs='+',choices=suites,default=suites)
    args=parser.parse_args()
    with TemporaryDirectory(prefix='art-review-') as name:
        dst=prepare(Path(name),args.english)
        failed=[]
        for key in args.checks:
            print('Testing',key,flush=True)
            result=subprocess.run([sys.executable,'-B','-u','test-'+key+'.py'],cwd=dst,
                env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'})
            if result.returncode:failed.append(key)
        if failed:raise SystemExit('INCOMPLETE: '+', '.join(failed))

if __name__=='__main__':
    run()
