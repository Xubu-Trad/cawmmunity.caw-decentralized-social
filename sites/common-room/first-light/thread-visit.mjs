// Fresh signed-out contexts. No writes or language-file downloads.
// Production ids are existing public Journal examples. Local ids are fictional.
import assert from 'node:assert/strict';
import {delivery} from './read-reply.mjs';

export async function threadVisit({site,local,origin,visit,viewport,first,room,record,result,snap}){
  const [w,h,lang]=viewport;
  const {p,ctx,failures,writes}=await visit(origin,w,h,lang);
  const tag='thread-'+site+'-'+w+'-'+lang;
  const show=async loc=>{
    await loc.waitFor();
    await loc.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));
    await p.evaluate(()=>document.fonts.ready);
    await room(p);
  };
  const details=id=>p.locator('.notes > details[data-thread="'+id+'"]');
  const note=id=>p.locator('article.note[data-note="'+id+'"]');
  const stats={site,w,h,lang};
  // Firefox can round two remote edge coordinates separately and report
  // 43.999969px for a 44px box. Measure the rendered box inside the page.
  const target=async(locator,key)=>{
    const [width,height]=await locator.evaluate(n=>{
      const rect=n.getBoundingClientRect();
      return [rect.width,rect.height];
    });
    assert(width>=44&&height>=44,'Small touch target: '+key);
    stats[key]=[width,height];
  };
  let phase='first',downloads=0;
  try{
    // Exercise the portable path even in browsers with their own translator.
    await ctx.addInitScript(()=>{
      for(const key of ['Translator','LanguageDetector'])Object.defineProperty(window,key,{value:undefined,configurable:true});
    });
    p.on('request',q=>{if(new URL(q.url()).pathname.startsWith('/language-files/'))downloads++});
    await first(p,origin,site==='tech'?'#journal':'',lang);
    if(site==='codes'){
      await p.locator('#theme-toggle').waitFor();
      await p.locator('#theme-toggle').click();
      await p.locator('#theme-compass').waitFor();
      assert.equal(await p.locator('#theme-compass optgroup option').count(),19);
      await room(p);
      await snap(p,tag+'-guide');
      stats.themes=19;
    }else{
      const [a,b,c]=local?[1,2,3]:[20,21,22];
      const branch=details(a),button=branch.locator(':scope > summary');
      phase='collapsed';
      await p.locator('.door-bar[data-member=guest]').waitFor();
      await show(button);
      await target(button,'repliesBox');
      assert.equal(await branch.evaluate(n=>n.open),false);
      assert.equal(await branch.evaluate(n=>+n.previousElementSibling.dataset.note),a);
      assert.equal(await note(a).count(),1);
      assert.equal(await note(b).count(),0);
      assert.equal(await note(c).count(),0);
      assert(Number(await button.locator('bdi').getAttribute('data-number'))>=2);
      await snap(p,tag+'-closed');
      phase='keyboard opening';
      await button.focus();
      await p.keyboard.press('Enter');
      await note(c).waitFor();
      assert.equal(await note(b).getAttribute('data-parent'),String(a));
      assert.equal(await note(c).getAttribute('data-parent'),String(b));
      assert.equal(await note(c).getAttribute('data-level'),'2');
      for(const id of [b,c]){
        assert.equal(await note(id).count(),1);
        assert.equal(await note(id).evaluate(n=>+n.closest('.thread-fold').dataset.thread),a);
        await note(id).locator('.leaf-save').waitFor();
        await note(id).locator('.veil-open').waitFor();
        await note(id).locator('.public-reader').waitFor();
      }
      await show(note(b).locator('.by').first());
      await snap(p,tag+'-open');
      stats.nesting=[a,b,c];
      phase='translation controls';
      const english=local?note(a):note(b);
      const tools=english.locator('.r-translator');
      await tools.locator('summary').click();
      const from=tools.locator('select').first(),to=tools.locator('select').last();
      const pack=tools.locator('[data-local-pair]');
      if(lang==='en'){
        assert.equal(await from.inputValue(),'en');
        assert.equal(await to.inputValue(),'ja');
      }
      await from.selectOption('en');
      await to.selectOption('ja');
      await show(pack);
      await target(pack,'downloadBox');
      assert.match(await pack.innerText(),/MB/);
      assert.equal(await from.inputValue(),'en');
      await snap(p,tag+'-picker');
      await to.selectOption('es');
      await pack.waitFor();
      assert.equal(await from.inputValue(),'en');
      stats.offers=['en/ja','en/es'];
      phase='collapse and reopen';
      await button.click();
      await note(c).waitFor({state:'hidden'});
      await button.click();
      await note(c).waitFor();
      assert.equal(await note(c).count(),1);
      assert.equal(await to.inputValue(),'es');
      await tools.locator('summary').click();
      phase='expanded reply';
      await note(c).locator('.veil-open').click();
      await p.locator('dialog[open] article[data-note="'+c+'"]').waitFor();
      await room(p);
      await p.keyboard.press('Escape');
      await branch.locator('article[data-note="'+c+'"]').waitFor();
      assert(await branch.evaluate(n=>n.open));
      phase='search inside a closed thread';
      await button.click();
      await note(c).waitFor({state:'hidden'});
      const field=p.locator('.leaf-search input').first();
      const query=await note(c).locator('p.note-copy').evaluate(n=>n.textContent.trim().slice(0,12));
      await field.fill(query);
      const hit=p.locator('.leaf-hit').filter({hasText:query}).first();
      await hit.waitFor();
      await hit.click();
      assert(await branch.evaluate(n=>n.open));
      await field.fill('');
      stats.search=true;
      stats.expand=true;
      if(!local&&lang==='en'){
        phase='Japanese reply on public site';
        await details(13).locator(':scope > summary').click();
        const offer=note(14).locator('[data-local-pair]');
        await show(offer);
        assert.match(await offer.innerText(),/41 MB/);
        await snap(p,tag+'-japanese');
        stats.offers.push('ja/en');
      }
      assert.equal(await p.locator('a[href^="/signout-"]').count(),0);
    }
    assert.equal(downloads,0);
    assert.equal(writes(),0);
    assert.deepEqual(failures,[]);
    if(local)assert.deepEqual(await p.evaluate(()=>window.__testPolicy),[]);
    else stats.inline=await delivery(p);
    result.rows.push({...stats,writes:0,downloads});
    record();
  }catch(e){
    console.log('check',tag,phase,failures);
    if(local)await snap(p,tag+'-check').catch(()=>{});
    throw e;
  }finally{await ctx.close()}
}
