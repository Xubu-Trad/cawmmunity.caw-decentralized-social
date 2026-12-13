"""Check the actual chapter crops, both entrance galleries and every board preset."""
import argparse
import importlib.util
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

spec = importlib.util.spec_from_file_location("gallery", Path(__file__).with_name("test-browser.py"))
fixture = importlib.util.module_from_spec(spec)
spec.loader.exec_module(fixture)
presets = [*fixture.PRESETS, "hunter"]


def audit(browser, width, output):
    page, errors = fixture.local_domains(browser, width, 900 if width > 500 else 844)
    page.goto("https://cawmmunity.tech/#boards")
    topics = page.locator('a[data-topic]:visible')
    expect(topics).to_have_count(29)
    ids = topics.evaluate_all("nodes => nodes.map(n=>n.dataset.topic)")
    # Use production layout code and keep one contact sheet in memory at a time.
    chapters = "feed following threads thread compose profile messages wallet transfer checkpoint watch forum".split()
    report = {}
    for theme in presets:
        measured = page.evaluate(r"""async ({theme,ids,chapters})=>{
      const host=document.createElement('main');
      host.style.cssText='margin:0;padding:0;background:#06090b;display:grid;grid-template-columns:repeat(3,1fr);width:100%;gap:2px';
      document.body.replaceChildren(host);
      const files=new Map();
      async function decode(path){
        if(!files.has(path)){
          const pic=new Image();pic.src=path;await pic.decode();
          files.set(path,[pic.naturalWidth,pic.naturalHeight]);
        }
      }
      {
        for(const site of ['tech','codes'])await decode('/'+site+'-'+theme+'.webp');
        document.documentElement.dataset.theme=theme;
        for(const id of [...chapters,...ids]){
          const tile=document.createElement('div'),img=new Image();
          tile.append(img);
          host.append(tile);
          window.paintScene(img,id);
          const frame=img.parentNode;
          frame.style.cssText='width:100%;aspect-ratio:4.8';
          await img.decode();
          const box=frame.getBoundingClientRect(),r=img.getBoundingClientRect();
          if (r.left>box.left+.6 || r.right<box.right-.6 || r.top>box.top+.6 || r.bottom<box.bottom-.6)
            throw Error('Blank edge in '+theme+'/'+id);
          await decode(new URL(img.src).pathname);
          const detail=frame.querySelector('.reader-detail .reader-cell');
          if(theme==='vale' && (detail || !/-(?:vale|vale\d+)\.webp$/.test(img.src)))
            throw Error('Unexpected art in '+theme+'/'+id);
          if(detail)await decode(new URL(detail.style.backgroundImage.split('"')[1]).pathname);
          if(!chapters.includes(id))tile.remove();
          // Keep samples independent of the live theme-change observer.
          img.removeAttribute('data-scene-topic');
        }
      }
      return Object.fromEntries(files);
    }""", {"theme":theme, "ids":ids, "chapters":chapters})
        report.update(measured)
        if output:
            page.locator("main").screenshot(path=output / f"gallery-{width}-{theme}.png",animations="disabled")
    print("Inspected",len(report),"images",flush=True)
    for path, (w,h) in report.items():
        assert w >= 1145 and h >= 220, (path,w,h)
        if '-vale' in path:
            assert (w,h) == (1254,402), (path,w,h)
        elif path.startswith("/scene-"):
            assert (w,h) in [(2172,724),(1145,1374)], (path,w,h)
    assert sum(path.startswith('/scene-') for path in report) == 35, report.keys()
    assert len(report) == 55
    assert len({path for path in report if '-vale' in path}) == 12
    assert not errors, errors
    page.close()
    print("PASS", width, len(report), "native art assets, 10 presets, 12 chapters and 29 topics each")


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("--screenshots",type=Path)
    args=parser.parse_args()
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        for width in (1440,390):
            audit(browser,width,args.screenshots)
        browser.close()
