// Test the visible English > Japanese control inside a collapsed conversation.
// Public checks are anonymous reads. Never store post text in the JSON record.
import assert from 'node:assert/strict';
import {catalog} from './local-reader/assemble.mjs';
import {delivery} from './read-reply.mjs';

export async function translateThread({origin,local,viewport,visit,first,room,result,snap,record,fileFault}){
  if(fileFault!==undefined){
    assert(local&&/^http:\/\/127\.0\.0\.1:[1-9][0-9]*$/.test(origin));
    assert(['short','changed'].includes(fileFault));
  }
  const [width,height]=viewport;
  const {p,ctx,writes,failures}=await visit(origin,width,height,'en');
  const [root,id]=local?[1,2]:[20,21];
  const article=p.locator('article.note[data-note="'+id+'"]');
  const toggle=p.locator('.notes > details[data-thread="'+root+'"] > summary');
  const panel=article.locator('.r-translator');
  const offer=panel.locator('[data-local-pair]');
  const src=panel.locator('select').first(),dest=panel.locator('select').last();
  const text=article.locator('.note-copy');
  const view=article.locator('.r-prose[lang=ja]').first();
  const expected=new Set([catalog.engine[2],...catalog.packs['en/ja'][1].map(f=>f[3])].map(h=>'/language-files/'+h));
  const order=[...expected],visited=[],status=[];
  const lastBytes=catalog.packs['en/ja'][1].at(-1)[2];
  let allow=false,bad=0;
  try{
    await ctx.addInitScript(()=>{
      for(const key of ['Translator','LanguageDetector'])Object.defineProperty(window,key,{value:undefined,configurable:true});
    });
    await ctx.route(origin+'/language-files/**',async route=>{
      const request=route.request(),headers=await request.allHeaders(),u=new URL(request.url());
      if(!allow||!expected.has(u.pathname)||u.search||request.method()!=='GET'||request.postData()||
        ['cookie','referer','authorization','x-caw-context','x-caw-view'].some(k=>headers[k])||
        headers['x-caw-request']!=='language-file-v1'){
        bad++;return route.abort();
      }
      visited.push(u.pathname);
      // Return HTTP 200 for the last file on the first attempt. The reader
      // must check its contents before using or storing it. Leave the retry
      // on the normal loopback route so it uses the real pinned file.
      if(fileFault&&visited.length===order.length&&u.pathname===order.at(-1)){
        const size=fileFault==='short'?8:lastBytes;
        return route.fulfill({status:200,contentType:'application/octet-stream',body:Buffer.alloc(size)});
      }
      return route.continue();
    });
    p.on('response',r=>{if(expected.has(new URL(r.url()).pathname))status.push(r.status())});
    await first(p,origin,'#journal','en');
    await p.locator('.door-bar[data-member=guest]').waitFor();
    await toggle.click();
    await article.waitFor();
    const original=await text.textContent();
    assert(original.length>20);
    await panel.locator('summary').click();
    assert.equal(await src.inputValue(),'en');
    assert.equal(await dest.inputValue(),'ja');
    await offer.waitFor();
    assert.equal(visited.length,0);
    await room(p);
    allow=true;
    await offer.click();
    if(fileFault){
      const reason=article.locator('.r-reason:not([hidden])');
      await reason.waitFor({timeout:150000});
      allow=false;
      assert((await reason.innerText()).trim());
      assert.equal(await text.textContent()===original,true);
      assert.equal(await view.count(),0);
      assert.deepEqual(visited,order);
      await offer.waitFor();
      assert.equal(await src.inputValue(),'en');
      assert.equal(await dest.inputValue(),'ja');
      await room(p);
      allow=true;
      await offer.click();
    }
    await Promise.race([view.waitFor({timeout:150000}),
      article.locator('.r-reason:not([hidden])').waitFor({timeout:150000}).then(()=>{throw Error('Translation incomplete')})]);
    allow=false;
    assert.deepEqual(visited,fileFault?[...order,order.at(-1)]:order);
    assert.equal(status.length,visited.length);
    assert(status.every(x=>x===200));
    const rendered=await text.textContent();
    assert(rendered!==original&&(rendered.match(/[ぁ-ゖァ-ヴ一-龯]/gu)||[]).length>6);
    const originalButton=article.locator('[data-msg="r.original"]');
    await originalButton.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));
    await snap(p,'translated-'+width);
    await originalButton.click();
    assert.equal(original===await text.textContent(),true);
    await article.locator('[data-msg="r.translated"]').click();
    assert.equal(rendered===await text.textContent(),true);
    await toggle.click();
    await view.waitFor({state:'hidden'});
    await toggle.click();
    await view.waitFor();
    assert.equal(await p.locator('html').getAttribute('lang'),'en');
    assert.equal(await p.locator('a[href^="/signout-"]').count(),0);
    await room(p);
    assert.equal(bad+writes()+failures.length,0);
    result.rows.push({width,height,pair:'en/ja',originalRestored:true,reopened:true,languageFiles:status,
      ...(fileFault?{retry:{fileFault,originalRetained:true,selectionRetained:true,
        reused:order.length-1,requestsAfterRetry:visited.length-order.length}}:{}),
      inline:await delivery(p),writes:writes(),noTextInRequests:true});
    record();
  }catch(e){
    console.log('Translation check',status,bad,failures);
    throw e;
  }finally{await ctx.close()}
}
