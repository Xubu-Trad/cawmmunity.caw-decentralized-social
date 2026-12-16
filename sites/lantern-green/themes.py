"""Theme, direction, focus restoration, compact view and contrast checks."""
from lab import main, go, capture, inspect, expect
from pathlib import Path
import os, json

THEMES='vale king dream hunter xubu eileen punk cipher gilgamesh enkidu shiba'.split()
def audit(page,row,title):
    axe=os.getenv('CAW_AXE')
    if not axe: return
    if not page.evaluate('Boolean(window.axe)'):
        page.evaluate(Path(axe).read_text(encoding='utf8'))
    result=page.evaluate("""async () => {
      const scope = document.querySelector('dialog[open]') || document.querySelector('.reader:not([hidden])') || document;
      const r=await window.axe.run(scope,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
      return {violations:r.violations.map(v=>[v.id,v.impact,v.nodes.slice(0,4).map(x=>[x.target,x.failureSummary.slice(0,130)])]),
         manual:r.incomplete.map(v=>v.id),passed:r.passes.length};
    }""")
    row.setdefault('access',{})[title]=result

def colors(page):
    return page.evaluate("""()=>{
      const x=document.documentElement,s=getComputedStyle(x);
      const lamp=s.getPropertyValue('--lf-accent').trim(),ink=s.getPropertyValue('--neon').trim();
      const a=document.querySelector('.reader:not([hidden]) .note,.reader:not([hidden]) .reader-entry');
      return {lamp,ink,edge:a?getComputedStyle(a).borderColor:null,
        pref:x.dataset.lantern,theme:x.dataset.theme,overflow:x.scrollWidth-innerWidth};
    }""")

def suite(page,out,row,lab):
    row['illustrations']=[]
    w=row['width']
    for site in ('codes','tech'):
        for i,theme in enumerate(THEMES):
            query='?theme='+theme+('&sigil=5' if theme=='hunter' else '')
            go(page,'top',site,query)
            expect(page.locator('html')).to_have_attribute('data-theme',theme)
            image=page.locator('[data-scene-art]').first
            art=image.evaluate("""async img=>{await img.decode();return {width:img.naturalWidth,src:img.getAttribute('src').slice(0,90),alt:!!img.alt}}""")
            assert art['width']>=680 and art['alt'],art
            assert colors(page)['overflow']<=1
            if theme=='king':
                assert art['width']==2060
                page.locator('#theme-toggle').click()
                expect(page.locator('#lf-color')).to_have_value('green')
                page.locator('#lf-color').select_option('theme')
                assert colors(page)['lamp']==colors(page)['ink']
                page.keyboard.press('Escape')
                page.reload()
                expect(page.locator('#gate[data-ready=true]')).to_be_visible()
                assert colors(page)['pref']=='theme'
                page.locator('#theme-toggle').click()
                page.locator('#lf-color').select_option('green')
                page.keyboard.press('Escape')
                page.locator('.edition-row [data-sigil=changes]').first.click()
                expect(page.locator('.field-dialog[open] .lf-news')).to_be_visible()
                page.keyboard.press('Escape')
            if site=='tech':
                page.evaluate("()=>{location.hash='journal'}")
                expect(page.locator('.note .lf-open').first).to_be_visible()
                current=page.locator('.reader:not([hidden]) .reader-banner img').first
                expect(current).to_have_attribute('data-scene-preset',theme)
                current.evaluate('im=>im.decode()')
                page.locator('.note .lf-open').first.click()
                m=inspect(page)
                assert m['dialog']['border']=='rgb(57, 255, 119)' and m['pane']['overflow']<=1
                page.keyboard.press('Escape')
            c=colors(page)
            assert c['lamp'].lower()=='#39ff77' and c['overflow']<=1,c
            row['illustrations'].append(dict(site=site,**art,**c))
            if out and theme in ('vale','king','xubu','dream','punk','shiba'):
                page.evaluate("()=>scrollTo(0,0)")
                page.screenshot(path=out/(site+'-'+theme+'.jpg'),quality=90,animations='disabled')
        go(page,'top',site)
        page.locator('#theme-toggle').click()
        page.locator('#lf-color').select_option('theme')
        page.locator('details.customize summary').click()
        page.locator('#design-name').fill('Workshop '+site)
        page.locator('#design-tint').fill('#3faaff')
        picture=lab.folder/'preview/cawmmunity.tech/tech-king.webp'
        file=page.locator('details.customize input[type=file]').first
        file.set_input_files(picture)
        expect(page.locator('#design-save')).to_be_enabled()
        page.locator('#design-save').click()
        expect(page.locator('.theme-picker')).to_be_hidden()
        assert colors(page)['lamp']==colors(page)['ink'] and colors(page)['lamp'].lower()=='#3faaff',colors(page)
        if site=='tech':
            page.evaluate("()=>{location.hash='journal'}")
            page.locator('.lf-open').first.click()
            assert inspect(page)['dialog']['border']=='rgb(63, 170, 255)'
            capture(page,out,'custom',row)
            page.keyboard.press('Escape')
        page.locator('#theme-toggle').click()
        page.locator('#lf-color').select_option('green')
        page.keyboard.press('Escape')
        assert colors(page)['lamp'].lower()=='#39ff77' and colors(page)['ink']=='#3faaff'
    go(page,'journal','tech','?theme=vale')
    if row['engine']=='chromium':
        audit(page,row,'feed')
        for label,selector in [('reading','.lf-open'),('composer','.lf-pen'),('message','.lf-message')]:
            page.locator(selector).first.click()
            audit(page,row,label)
            page.keyboard.press('Escape')
        go(page,'journal/thread')
        page.locator('.lf-thread').click()
        audit(page,row,'thread')
        page.keyboard.press('Escape')
    go(page,'journal')
    page.locator('.lf-pen').first.click()
    page.locator('#lf-draft').fill('Read the last line.\n'*16)
    page.set_viewport_size({'width':min(390,w),'height':345})
    page.wait_for_timeout(240)
    capture(page,out,'short-screen',row)
    expect(page.locator('#lf-draft')).to_be_in_viewport()
    expect(page.locator('.lf-close')).to_be_in_viewport()
    page.set_viewport_size({'width':844,'height':390})
    capture(page,out,'landscape',row)
    expect(page.locator('#lf-draft')).to_have_value('Read the last line.\n'*16)
    page.keyboard.press('Escape')
    if any(v['violations'] for v in row.get('access',{}).values()):
        raise ValueError('See the access section for automated findings')
    assert not lab.writes
if __name__=='__main__':main(suite)
