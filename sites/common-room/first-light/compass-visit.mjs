// node journey.mjs local|tech|codes PAIR NEW_EVIDENCE_DIR chromium compass
// Fresh contexts, presentation preferences only. Never log in. Local studio
// checks use a disposable design and never run against a public domain.
import assert from 'node:assert/strict';

export async function compassVisit({site,origin,viewport,visit,first,room,snap,result,record,local}){
  const [w,h,lang]=viewport;
  const {p,ctx,writes,failures}=await visit(origin,w,h,lang);
  const tag='compass-'+site+'-'+w+'-'+lang;
  const dialog=p.locator('dialog.theme-picker'),list=dialog.locator('#theme-compass');
  const button=dialog.locator('.theme-compass button');
  const state=()=>p.evaluate(()=>[document.documentElement.dataset.theme,location.href,
    localStorage.getItem('caw.illustrations.v1'),localStorage.getItem('caw.studio.v1')]);
  async function open(active){
    await p.locator('#theme-toggle').click();
    await list.waitFor();
    await p.evaluate(()=>document.fonts.ready);
    assert.equal(await list.inputValue(),active);
    assert(await button.isDisabled());
    assert.equal(await list.evaluate(el=>getComputedStyle(el).direction),lang==='fa'?'rtl':'ltr');
    assert.equal(await list.getAttribute('aria-labelledby'),'preset-heading');
    assert.deepEqual(await dialog.evaluate(d=>{
      const names=sel=>Array.from(d.querySelectorAll(sel),b=>[b.dataset.preset||b.value,b.textContent.trim()]);
      return [names('[data-preset]'),names('optgroup option')];
    }).then(([a,b])=>[a.length,b.length,JSON.stringify(a)===JSON.stringify(b)]),[19,19,true]);
    assert.deepEqual(await list.locator('optgroup').evaluateAll(gs=>gs.map(g=>g.children.length)),[12,7]);
    assert.equal(await dialog.locator('[data-preset][aria-pressed=true]').count(),active?1:0);
    assert(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1));
    assert(await dialog.locator('.theme-compass :is(button,select)').evaluateAll(nodes=>nodes.every(el=>{
      const b=el.getBoundingClientRect();
      return b.height>=44&&b.left>=0&&b.right<=innerWidth+1;
    })));
    await room(p);
  }
  async function pick(id){
    const before=await state();
    await list.selectOption(id);
    assert.deepEqual(await state(),before);
    assert(await button.isEnabled());
    await button.focus();
    await button.press('Enter');
    await dialog.waitFor({state:'hidden'});
    const [theme,href,saved]=await state();
    assert.equal(theme,id);
    assert.equal(new URL(href).searchParams.get('theme'),id);
    assert.equal(JSON.parse(saved).active,id);
    await p.waitForFunction(prefix=>{
      const image=document.querySelector('[data-scene-art]');
      return image?.complete&&image.naturalWidth>0&&new URL(image.src).pathname.startsWith(prefix);
    },'/'+site+'-'+id+'.');
    await room(p);
  }
  try{
    await first(p,origin,'',lang);
    if(await p.locator('#caw-intro[open]').count())await p.click('#skip-intro');
    const start=await state();
    await open(start[0]);
    await list.selectOption('king');
    assert(await button.isEnabled());
    await snap(p,tag);
    await p.keyboard.press('Escape');
    await dialog.waitFor({state:'hidden'});
    assert.deepEqual(await state(),start);
    await open(start[0]);
    await pick('northlight');
    await open('northlight');
    await pick('king');
    await open('king');
    if(local){
      await dialog.locator('.customize > summary').click();
      await p.fill('#design-name','<b>My King</b>');
      await p.click('#design-save');
      await dialog.waitFor({state:'hidden'});
      await open('');
      assert.match(await list.locator('option:checked').textContent(),/<b>My King<\/b>/);
      await pick('king');
      assert.equal(JSON.parse((await state())[3]).designs.length,1);
    }
    assert.equal(writes(),0);
    assert.deepEqual(failures,[]);
    const reports=await p.evaluate(()=>window.__testPolicy);
    assert.deepEqual(reports.filter(([k,v])=>local||k!=='script-src-elem'||v!=='inline'),[]);
    result.rows.push({site,w,h,lang,choices:19,more:7,cancel:true,applied:['northlight','king'],customChecked:local,writes:0});
    record();
    console.log('compass',site,w,lang,'19 presets, cancel and apply OK');
  }catch(err){
    console.error(tag,err.message.slice(0,160));
    if(local)await snap(p,tag+'-failure').catch(()=>{});
    throw err;
  }finally{await ctx.close()}
}
