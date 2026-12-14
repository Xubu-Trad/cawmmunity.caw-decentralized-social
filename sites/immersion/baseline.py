"""Read-only artwork inventory, framing and browser timing check."""
from pathlib import Path
import argparse
import json
from hashlib import sha256
from xml.etree import ElementTree
from PIL import Image
from playwright.sync_api import sync_playwright

SITES = Path(__file__).resolve().parents[1]
ROOT = SITES.parent
PRESETS = 'vale dream hunter xubu eileen punk cipher gilgamesh enkidu shiba'.split()
WIDTHS = (320,390,820,1440)


def artwork(path):
    if path.suffix=='.svg':
        dimensions=ElementTree.parse(path).getroot().attrib['viewBox'].split()[-2:]
    else:
        with Image.open(path) as img:
            dimensions=img.size
    return {'size':list(map(int,dimensions)), 'sha256':sha256(path.read_bytes()).hexdigest()}


def inventory(folder):
    registry=ROOT/'integration/local-console/registration'
    result={}
    for base in [registry,registry/'web-art',SITES,folder/'cawmmunity.tech',folder/'cawmmunity.codes']:
        for path in sorted(base.iterdir()):
            if path.suffix.lower() not in ['.svg','.webp','.png','.jpg','.jpeg','.avif']: continue
            name=('dist/'+str(path.relative_to(folder))) if folder in path.parents else str(path.relative_to(ROOT))
            result[name]=artwork(path)
            result[name]['render']=('master' if base==registry else 'symbol' if path.suffix=='.svg'
                else 'hero' if path.name.startswith(('tech-','codes-')) else 'scene or chapter')
    return result


def measure(browser,folder,out):
    framing={}
    timings={}
    for width in WIDTHS:
        page=browser.new_page(offline=True,viewport={'width':width,'height':844 if width<600 else 900},
            has_touch=width<600,reduced_motion='reduce')
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        for site in ['tech','codes']:
            for theme in PRESETS:
                key=f'{site}-{theme}-{width}'
                query='?theme='+theme+('&sigil=5' if theme=='hunter' else '')
                page.goto((folder/f'cawmmunity.{site}/index.html').resolve().as_uri()+query)
                frame=page.evaluate("""async()=>{
                    const img=document.querySelector('[data-scene-art]');
                    await document.fonts.ready;
                    await img.decode();
                    const c=getComputedStyle(img),box=img.getBoundingClientRect();
                    return {preset:document.documentElement.dataset.theme, file:img.src.split('/').pop(),
                        size:[img.naturalWidth,img.naturalHeight], fit:c.objectFit,position:c.objectPosition,
                        box:[box.x,box.y,box.width,box.height], overflow:document.documentElement.scrollWidth-innerWidth,
                        accent:getComputedStyle(document.documentElement).getPropertyValue('--neon').trim()};
                }""")
                assert frame['preset']==theme and frame['file']==f'{site}-{theme}.webp',(key,frame)
                framing[key]=frame
                timings[key]=page.evaluate("performance.getEntriesByType('navigation')[0].loadEventEnd")
                if theme in ['vale','xubu'] and width in (390,1440):
                    page.screenshot(path=out/(key+'.png'))
        print('Measured',width,flush=True)
        page.close()
        assert not errors,errors
    return framing,timings


def save(path,data):
    path.write_text(json.dumps(data,sort_keys=True,indent=2)+'\n')


if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    parser.add_argument('--variant',type=Path)
    args=parser.parse_args()
    folder=args.variant or SITES/'dist'
    out=args.output/('after' if args.variant else 'before')
    out.mkdir(parents=True,exist_ok=True)
    info=inventory(folder)
    print('Artwork files',len(info),flush=True)
    save(out/'artwork.json',info)
    with sync_playwright() as pw:
        browser=pw.chromium.launch()
        frame,times=measure(browser,folder,out)
        browser.close()
    save(out/'frames.json',frame)
    save(out/'navigation-ms.json',times)
    print('Navigation load time, median ms',sorted(times.values())[len(times)//2])
    if args.variant:
        for name in ['frames.json','artwork.json']:
            assert (out/name).read_bytes()==(args.output/'before'/name).read_bytes(),name
        print('Original artwork inventory and 80 render measurements match')
