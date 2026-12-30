// Guest-only visual check. Measure painted characters instead of DOM order.
import assert from 'node:assert/strict';

export const swatchCases=[[360,780,'fa'],[390,844,'ar'],[820,1180,'he'],[1440,900,'ur'],
  [390,844,'en'],[820,1180,'ja']];

export async function checkPalette({site,origin,viewport,visit,first,room,snap,result,record,local,before}){
  const [w,h,lang]=viewport;
  const dir=['ar','fa','he','ur'].includes(lang)?'rtl':'ltr';
  const {p,ctx,failures,writes}=await visit(origin,w,h,lang);
  try{
    await first(p,origin,'',lang);
    if(await p.locator('#caw-intro[open]').count())await p.click('#skip-intro');
    await p.locator('#theme-toggle').click();
    const more=p.locator('.r-more-themes');
    if(await more.getAttribute('aria-expanded')!=='true')await more.click();
    // A swatch can be usable while the surrounding library still has placeholders.
    // Check the visible theme choice images before capturing the whole picker.
    const presets=p.locator('.r-library [data-preset] img');
    assert.equal(await presets.count(),7);
    await presets.last().scrollIntoViewIfNeeded();
    const loaded=await presets.evaluateAll(images=>Promise.all(images.map(async image=>{
      image.loading='eager';
      await image.decode();
      return image.complete&&image.naturalWidth>0&&image.naturalHeight>0;
    })));
    assert(loaded.every(Boolean),'Missing theme thumbnail');
    const cards=p.locator('.r-library [data-canvas]');
    assert.equal(await cards.count(),12);
    await cards.nth(5).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
    await p.evaluate(()=>document.fonts.ready);
    await room(p);
    const read=await cards.evaluateAll(list=>list.map(card=>{
      const range=document.createRange();
      const left=[...card.textContent].map((_,i)=>{
        range.setStart(card.firstChild,i);
        range.setEnd(card.firstChild,i+1);
        return range.getBoundingClientRect().left;
      });
      return {id:card.dataset.canvas,code:card.textContent,ink:getComputedStyle(card).direction,
        ordered:left.every((x,i)=>!i||x>left[i-1]),label:card.getAttribute('aria-label'),
        swatch:card.style.getPropertyValue('--surface').trim().toUpperCase()};
    }));
    const grid=await p.locator('.r-library').evaluate(el=>getComputedStyle(el).direction);
    const status=await p.locator('dialog.theme-picker').evaluate(el=>[document.documentElement.lang,
      getComputedStyle(document.documentElement).direction,el.scrollWidth-el.clientWidth]);
    assert.deepEqual(status.slice(0,2),[lang,dir]);
    assert(status[2]<=1);
    await snap(p,'palette-'+site+'-'+w+'-'+lang);
    const reversed=read.filter(v=>!v.ordered).map(v=>v.id);
    for(const r of read){
      assert.match(r.code,/^#[0-9A-F]{6}$/);
      assert.equal(r.code,r.swatch);
      assert(r.label.includes(r.code));
    }
    if(!before){
      assert.deepEqual(reversed,[],'Colour code read out of order');
      assert(read.every(r=>r.ink==='ltr'));
    }
    await p.locator('.r-library [data-canvas=scarlet]').click();
    await p.locator('#design-name').waitFor();
    assert.equal(await p.locator('#design-paper').inputValue(),'scarlet');
    const lists=await p.evaluate(()=>['art','paper'].map(field=>
      [...document.getElementById('design-'+field).options].map(o=>[o.value,o.textContent])));
    for(const r of read){
      const code=before?r.code:'\u2066'+r.code+'\u2069';
      assert(lists[0].some(([id,text])=>id==='paper-'+r.id&&text.endsWith(' · '+code)));
      assert(lists[1].some(([id,text])=>id===r.id&&text===code));
    }
    await p.selectOption('#design-art','paper-snow');
    assert.equal(await p.locator('#design-paper').inputValue(),'snow');
    assert.equal(await p.locator('#design-art').inputValue(),'blank');
    const input=p.locator('#design-hex');
    await input.fill('#BE5021');
    assert.equal(await p.locator('#design-panel').inputValue(),'#be5021');
    assert.equal(await input.inputValue(),'#BE5021');
    assert.equal(await input.evaluate(x=>getComputedStyle(x).direction),'ltr');
    assert.equal(await p.locator('html').getAttribute('lang'),lang);
    assert.equal(writes(),0);
    assert.deepEqual(failures,[]);
    const blocked=await p.evaluate(()=>window.__testPolicy);
    assert.deepEqual(blocked.filter(([kind,what])=>local||kind!=='script-src-elem'||what!=='inline'),[]);
    result.rows.push({site,w,h,lang,dir,grid,swatches:read.length,reversed,
      nativeOptions:2*read.length,thumbnails:loaded.length,selected:true,hex:true,writes:0});
    record();
    console.log('swatches',site,w,lang,dir,reversed.length,'misordered');
  }finally{await ctx.close()}
}
