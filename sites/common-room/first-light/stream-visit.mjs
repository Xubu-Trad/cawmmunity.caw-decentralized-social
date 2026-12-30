// Playwright with the bundled site, a loopback-only database, unrelated
// fictional profiles, and the real pinned CPU translator. No public posts.
import assert from 'node:assert/strict';
import {catalog} from './local-reader/assemble.mjs';
const directory=process.env.CAW_LANGUAGE_FILES;
const files=new Map();
const root='/language-files/';
const put=([,size,sha])=>files.set(root+sha,{size,sha});
put(catalog.engine);
for(const leg of ['ja/en','en/es','en/ja'])for(const [,path,size,sha] of catalog.packs[leg][1])
  put(['main-workspace/translations-models-v2/'+path+'.zst',size,sha]);
const note=i=>'.note[data-note="'+i+'"]';
const self='.door-bar[data-member="member"]';
const guest='.door-bar[data-member="guest"]';
const control=' button[data-act=follow]';
const show=async l=>{
  await l.waitFor();
  await l.evaluate(n=>n.scrollIntoView({block:'center',behavior:'instant'}));
};
async function arrive(state,origin,first,name,lang){
  await state.ctx.addInitScript(()=>{
    for(const k of ['LanguageDetector','Translator'])
      Object.defineProperty(window,k,{value:undefined,configurable:true});
  });
  const p=state.p;
  await first(p,origin,'#journal',lang);
  await p.locator(guest).waitFor();
  assert.equal(await p.locator('[href="#journal/activity"]').count(),0);
  if(!name)return;
  await p.locator(guest+' a[href^="/signin-"]').first().click();
  await p.getByText(name,{exact:true}).click();
  await p.locator('[data-local-continue]').click();
  await p.locator(self).waitFor();
}
async function contrast(l){
  return l.evaluate(el=>{
    const parse=v=>{const a=v.match(/[\d.]+/g).map(Number);return v.startsWith('color(srgb ')?a.map(c=>c*255):a};
    const lum=v=>parse(v).slice(0,3).reduce((n,x,i)=>{
      const r=x/255;
      return n+[.2126,.7152,.0722][i]*(r<=.04045?r/12.92:((r+.055)/1.055)**2.4);
    },0);
    const val=k=>getComputedStyle(k);
    const bg=val(el).backgroundColor;
    const fg=val(el.querySelector('span')||el);
    if(!/^(?:rgb|color\(srgb )/.test(bg))return {bg,fg:fg.color,ratio:0};
    const a=lum(bg),b=lum(fg.webkitTextFillColor||fg.color);
    return {bg,fg:fg.color,ratio:+((Math.max(a,b)+.05)/(Math.min(a,b)+.05)).toFixed(2)};
  });
}
export async function visitStreams({styles=false,origin,viewport,visit,first,choose,room,snap,engine,record,result}){
  assert.match(origin,/^http:\/\/127\.0\.0\.1:[1-9][0-9]*$/);
  assert.ok(styles||directory||process.env.CAW_PACK_CDN==='1','Provide CAW_LANGUAGE_FILES or explicitly allow the pinned public language files.');
  const shortFile=process.env.CAW_TEST_SHORT_LANGUAGE_FILE==='1';
  if(shortFile)assert(!styles&&directory&&process.env.CAW_PACK_CDN!=='1','Use the offline streams exercise.');
  const [w,h,lang]=viewport;
  const state=await visit(origin,w,h,lang,true),{p,ctx}=state;
  let other,phase='first',granted=false,obtained=0;
  const cdn=!styles&&process.env.CAW_PACK_CDN==='1';
  const proof={w,h,lang,source:styles?'no language files':cdn?'official CDN':'local archive'},log=[];
  const requested=[];
  const photo=kind=>snap(p,'stream-'+w+'-'+kind);
  const route=async r=>{
    const request=r.request();
    try{
      const meta=files.get(new URL(request.url()).pathname),headers=await request.allHeaders();
      assert(granted&&meta&&request.method()==='GET'&&!request.postData());
      for(const key of ['authorization','cookie','referer','x-caw-view','x-caw-context'])assert(!headers[key]);
      assert.equal(headers['x-caw-request'],'language-file-v1');
      requested.push(meta.sha);
      // A truncated successful response from the local test fixture. Prove
      // the reader offers a retry without asking for the intact files again.
      if(shortFile&&requested.length===3){
        assert.equal(obtained,2);
        await r.fulfill({status:200,contentType:'application/octet-stream',body:Buffer.of(0)});
        return;
      }
      obtained++;
      await r.continue();
    }catch(e){log.push('request '+e.name);await r.abort().catch(()=>{})}
  };
  try{
    await ctx.route(origin+root+'**',route);
    if(cdn){
      ctx.on('requestfailed',r=>{if(files.has(new URL(r.url()).pathname))console.log('pack failed', files.get(new URL(r.url()).pathname).size, r.failure()?.errorText?.slice(0,80))});
      ctx.on('response',r=>{if(files.has(new URL(r.url()).pathname))console.log('pack response',r.status(),files.get(new URL(r.url()).pathname).size)});
    }
    proof.blockedFixtureIcons=0;
    p.on('console',m=>{
      if(m.type()!=='error')return;
      // The separate fictional login chooser has default-src 'none' and
      // deliberately no icon. Count Firefox's own request for that exact
      // loopback fallback. Keep every application error and CSP assertion.
      if(engine==='firefox'&&m.location().url==='resource:///modules/FaviconLoader.sys.mjs'&&
         m.text().includes('(img-src) at '+origin+'/favicon.ico ')&&m.text().includes("default-src 'none'")){
        proof.blockedFixtureIcons++;return;
      }
      log.push(m.text().slice(0,106));
    });
    const message='青い傘を駅に忘れました。明日の午後に取りに行きます。\n\nログイン時にエラーが表示されます。もう一度試しました。\n\n**返事をありがとうございます。** #Evening @nightferry https://example.invalid/notes';
    other=await visit(origin,w,h,'ja',true);
    await arrive(other,origin,first,'paperlantern','ja');
    const q=other.p;
    const send=async(text,id)=>{
      await q.locator('.lf-expand-desk').first().click();
      await q.fill('#ink',text);
      await q.locator('[data-act=publish]').click();
      await q.locator(note(id)).waitFor();
    };
    phase='reply by a different writer';
    await q.locator(note(7)+' .reply-link').click();
    await q.locator('.conversation').first().waitFor({state:'attached'});
    await send(message,14);
    assert.equal(other.writes(),1);
    await p.bringToFront();
    await arrive(state,origin,first,'nightferry',lang);
    const fold=async page=>{
      const button=page.locator('.notes > details[data-thread="7"] > summary');
      await button.waitFor();
      await button.click();
      await page.locator(note(14)).waitFor();
    };
    await fold(p);
    await p.locator('#seal summary').focus();
    await p.keyboard.press('End');
    const navExit=p.locator('#seal [data-member-exit]');
    await navExit.waitFor();
    assert.equal(await navExit.getAttribute('href'),'/signout-with-chatgpt?return_to=%2F');
    assert(await navExit.evaluate(n=>n===document.activeElement));
    await p.keyboard.press('Escape');
    await p.locator('#seal[open]').waitFor({state:'hidden'});
    proof.exitInMenu=true;
    proof.latest=await p.locator('.notes > .note .post-room').evaluateAll(ls=>Array.from(new Set(ls.map(n=>n.hash))));
    for(const route of ['#journal','#boards/workshop','#boards/messages'])assert(proof.latest.includes(route));
    const row=p.locator(note(14));
    assert.equal(await row.locator('.thread-origin a').getAttribute('href'),'#journal/post/7');
    assert.equal(await row.locator('.post-room').getAttribute('href'),'#boards/messages');
    phase='profile and activity';
    await p.locator('.reader-tabs a[href="#journal/activity"]').click();
    await p.locator('.activity-key').waitFor();
    await fold(p);
    await row.locator('.your-reply').waitFor();
    const ids=await p.locator('.notes .note').evaluateAll(v=>v.map(el=>Number(el.dataset.note)));
    assert.deepEqual(ids,[7,14,12,9,4]);
    proof.personal=ids;
    assert.equal(await row.locator('.folio-reshare').count(),0);
    await room(p);
    await photo('activity');
    phase='follow';
    await row.locator(control).click();
    await row.locator(control+'[aria-pressed=true]').waitFor();
    await row.locator('.by a').first().click();
    const follow=p.locator('.person'+control+'[aria-pressed=true]');
    await follow.waitFor();
    assert.equal(await row.count(),0);
    const posts=await p.locator('.notes .note .by bdi').allTextContents();
    assert(posts.length>0&&posts.every(name=>name==='@paperlantern'));
    assert.equal(await p.locator('.notes .note[data-parent]').count(),0);
    proof.profileContrast=await contrast(follow);
    proof.postContrast=await contrast(p.locator(note(13)+control));
    await room(p);await show(follow);await photo('following');
    for(const value of [proof.profileContrast,proof.postContrast])assert(value.ratio>=4.5,JSON.stringify(value));
    if(styles){
      phase='selected follow contrast';
      const results=[];
      const sample=async key=>{
        phase=key;
        await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
        const noteButton=p.locator(note(13)+control+'[aria-pressed=true]');
        await follow.waitFor();await noteButton.waitFor();
        const a=await visibleInk(follow),b=await visibleInk(noteButton);
        for(const [item,c] of [[follow,a],[noteButton,b]]){
          const stats=await item.evaluate(e=>{
            const label=e.querySelector('span,bdi')||e,css=getComputedStyle(label);
            return {fg:css.webkitTextFillColor||css.color,height:e.getBoundingClientRect().height,
              noClip:e.scrollWidth<=e.clientWidth+1,opaque:[label,e].every(k=>getComputedStyle(k).opacity==='1')};
          });
          assert(c.ratio>=4.5&&stats.height>=44&&stats.opaque&&stats.noClip,JSON.stringify({key,w,lang,c,stats}));
        }
        await room(p);
        results.push({key,profile:+a.ratio.toFixed(3),post:+b.ratio.toFixed(3)});
      };
      const theme=p.locator('#theme-toggle'),modal=p.locator('dialog.theme-picker');
      const cycle=['vale','xubu','eileen','ryoshi','cipher','shiba','king','gilgamesh','enkidu','dream','hunter','punk','herring','arcade','rail','orbit','tide','roseglass','northlight'];
      for(const id of cycle){
        phase='switch to '+id;
        await theme.click();
        await modal.waitFor();
        const preset=modal.locator('button[data-preset="'+id+'"]');
        if(!await preset.isVisible())await modal.locator('button[aria-controls="r-library"]').click();
        await preset.click();
        await modal.waitFor({state:'hidden'});
        assert.equal(await p.locator('html').getAttribute('data-theme'),id);
        await sample(id);
      }
      for(const mode of ['light','dark']){
        await p.locator('#reading-mode').selectOption(mode,{force:true});
        assert.equal(await p.locator('html').getAttribute('data-reading'),mode);
        for(const name of ['gothic','tablet','wire','folio','mono']){
          await p.locator('.letterpress [data-style="'+name+'"]').evaluate(e=>e.click());
          assert.equal(await p.locator('html').getAttribute('data-paper'),name);
          await sample(mode+'/'+name);
        }
      }
      assert.equal(results.length,29);
      assert.equal(state.writes(),1);
      assert.equal(other.writes(),1);
      assert.deepEqual(state.failures,[]);
      assert.deepEqual(other.failures,[]);
      assert.equal(obtained,0);
      assert.deepEqual(log,[]);
      proof.styles=results;
      result.rows.push(proof);
      record();
      return;
    }
    await p.locator('.by-author [data-section=replies]').click();
    await row.waitFor();
    assert.equal(await p.locator('.notes .note:not([data-parent])').count(),0);
    phase='from profile replies to one board';
    // The same note is in both views. Wait for the profile to leave
    // before inspecting the newly rendered board's other cards.
    const wasReply=await row.elementHandle();
    await row.locator('.post-room').click();
    await p.waitForURL(origin+'/#boards/messages');
    await p.locator('.by-author').waitFor({state:'detached'});
    await p.waitForFunction(old=>!old.isConnected,wasReply);
    await wasReply.dispose();
    await fold(p);
    await row.waitFor();
    assert.equal(await p.locator('.notes .note .post-room:not([href="#boards/messages"])').count(),0);
    await room(p);
    if(lang!=='en')await choose(p,'en');
    phase='offer';
    const body=row.locator('.note-copy'),offer=row.locator('[data-local-pair]');
    await offer.waitFor();
    await show(offer);await photo('pack');
    await room(p);
    assert.equal(obtained,0);
    assert.match(await offer.textContent(),/41 MB/);
    assert((await body.textContent()).includes('青い傘'));
    if(shortFile){
      phase='return after partial file';
      granted=true;
      await offer.click();
      const reason=row.locator('.r-reason:not([hidden])');
      await reason.waitFor({timeout:80000});
      granted=false;
      assert((await reason.textContent()).trim());
      assert((await body.textContent()).includes('青い傘'));
      assert.equal(await row.locator('.r-prose').count(),0);
      assert.match(await offer.textContent(),/41 MB/);
      assert.equal(requested.length,3);
      await show(offer);await room(p);await photo('retry');
    }
    phase='real Japanese to English';
    granted=true;
    await offer.click();
    await Promise.race([row.locator('.r-prose').waitFor({timeout:110000}),
      row.locator('.r-reason:not([hidden])').waitFor({timeout:110000}).then(()=>{throw Error('Pack rejected')})]);
    granted=false;
    const verify=async()=>{
      assert.match(await body.textContent(),/umbrella/i);
      assert.match(await body.textContent(),/station/i);
      assert((await body.textContent()).includes('@nightferry'));
      assert.equal(await body.locator('.folio-url').getAttribute('href'),'https://example.invalid/notes');
    };
    assert.equal(obtained,4);
    await verify();await show(body);await room(p);await photo('english');
    if(shortFile){
      const order=[catalog.engine[2],...catalog.packs['ja/en'][1].map(f=>f[3])];
      assert.deepEqual(requested,[...order.slice(0,3),...order.slice(2)]);
      proof.retry={originalRetained:true,shortResponses:1,reused:2,requestsAfterRetry:2,translated:true};
    }
    await row.locator('[data-msg="r.original"]').click();
    assert((await body.textContent()).includes('青い傘'));
    await row.locator('[data-msg="r.translated"]').click();
    await verify();
    phase='new reply without another download';
    await q.bringToFront();
    await send('明日の朝、図書館の前で待っています。',15);
    await p.bringToFront();
    const before=await row.elementHandle();
    await p.locator('[data-act=refresh]').first().click();
    await p.waitForFunction(el=>!el.isConnected,before);
    await before.dispose();
    await fold(p);
    await p.locator(note(15)+' .r-prose').waitFor({timeout:40000});
    assert.match(await p.locator(note(15)+' .note-copy').textContent(),/library/i);
    assert.equal(obtained,4);
    proof.automatic=true;
    phase='another target without changing interface';
    await row.locator('button[data-msg="globe.to"]').click();
    const alternate=row.locator('.r-translator');
    await alternate.locator('select').last().selectOption('es');
    await room(p);
    granted=true;
    await row.locator('[data-local-pair]').click();
    await row.locator('.r-prose[lang=es]').waitFor({timeout:110000});
    assert.match(await body.textContent(),/paraguas/i);
    assert.equal(await p.locator('html').getAttribute('lang'),'en');
    assert.equal(obtained,7);
    await show(body);await photo('spanish');
    granted=false;
    phase='new context';
    assert.equal(state.writes(),1);
    assert.deepEqual(other.failures,[]);
    await other.ctx.close();other=null;
    other=await visit(origin,w,h,'en');
    await arrive(other,origin,first,null,'en');
    await fold(other.p);
    await other.p.locator(note(15)+' [data-local-pair]').waitFor();
    assert.equal(await other.p.locator('a[href^="/signout-"]').count(),0);
    assert.equal(await other.p.locator('.your-reply').count(),0);
    assert.deepEqual(other.failures,[]);
    await p.bringToFront();
    phase='sign out';
    await p.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
    const exit=p.locator(self+' a[href^="/signout-"]');
    await exit.waitFor();
    await show(exit);
    assert((await exit.boundingBox()).height>=44);
    await exit.click();
    await p.waitForURL(origin+'/');
    await p.goto(origin+'/#journal');
    await p.locator(guest).waitFor();
    assert.equal(await p.locator('.session-member[data-member=member],.your-reply').count(),0);
    await fold(p);
    await p.locator(note(14)+' .r-prose').waitFor({timeout:50000});
    assert.equal(obtained,7);
    assert.equal(await p.locator('[data-member-exit]').count(),0);
    proof.signOut=true;proof.packRequests=requested.length;
    if(shortFile)assert.equal(proof.packRequests,8);
    assert.deepEqual(state.failures,[]);
    assert.deepEqual(await p.evaluate(()=>window.__testPolicy),[]);
    assert.deepEqual(log,[]);
    result.rows.push(proof);record();
  }catch(err){
    console.log('phase',phase,'pack requests',obtained,'failures',state.failures,log.slice(-4));
    await photo('check').catch(()=>{});
    console.log('fixture controls',await p.locator(note(14)+' .public-reader').first().innerText({timeout:800}).catch(()=>'none'));
    throw err;
  }finally{
    await ctx.close();await other?.ctx.close();
  }
}

// Read computed CSS colors in the browser's sRGB color space. During a
// theme change the engine can report an intermediate color in OKLab.
async function visibleInk(control){
  const value=await control.evaluate(async el=>{
    void el.offsetHeight;
    await Promise.allSettled(el.getAnimations({subtree:true}).filter(a=>
      a.effect?.getComputedTiming().endTime<=1200).map(a=>a.finished));
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=1;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    function rgb(color){
      if(!CSS.supports('color',color))throw Error('Unknown CSS color');
      ctx.clearRect(0,0,1,1);
      ctx.fillStyle=color;
      ctx.fillRect(0,0,1,1);
      const [r,g,b,a]=ctx.getImageData(0,0,1,1).data;
      if(a!==255)throw Error('Check the layer behind this color');
      return [r,g,b];
    }
    const s=getComputedStyle(el.querySelector('span,bdi')||el);
    const base=getComputedStyle(el);
    if(base.backgroundImage!=='none')throw Error('Verify all background layers');
    return {bg:rgb(base.backgroundColor),fg:rgb(s.webkitTextFillColor||s.color)};
  });
  const lum=channels=>channels.reduce((sum,x,i)=>{
    const v=x/255;
    return sum+[.2126,.7152,.0722][i]*(v<=.04045?v/12.92:((v+.055)/1.055)**2.4);
  },0);
  const a=lum(value.bg),b=lum(value.fg);
  return {...value,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)};
}
