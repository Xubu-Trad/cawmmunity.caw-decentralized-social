// Local browsers only. Real front end and in-memory Journal, invented accounts.
// No live identity flow, real credentials, AI downloads or data sent outside loopback.
import assert from 'node:assert/strict';
const guest='.door-bar[data-member="guest"]';
const member='.door-bar[data-member="member"]';
const consent='.journal-refresh-choice input';
const begin='[data-recheck]';
const finish='[data-recheck-here]';
const entry='[data-local-continue]';
const note=id=>'article.note[data-note="'+id+'"]';
const settle=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
const localOnly=origin=>assert.match(origin,/^http:\/\/127\.0\.0\.1:[1-9][0-9]*$/);
const status=async p=>{
  await p.locator(guest).waitFor();
  assert.equal(await p.locator(member+',.door-bar[data-member="new"]').count(),0);
};
async function join(s,name,allow=false,inspect=async()=>{}){
  const {p}=s;
  await p.locator(guest+' a[href^="/signin-"]').first().click();
  await p.getByText(name,{exact:true}).click();
  await p.locator(entry).waitFor();
  assert.equal(await p.isChecked(consent),false);
  if(allow)await p.check(consent);
  await inspect();
  await p.click(entry);
  await p.locator(member).waitFor();
  assert((await p.locator(member).textContent()).includes('@'+name));
  await settle(p);
}
const expectSafe=async state=>{
  assert.deepEqual(state.failures,[]);
  assert.deepEqual(await state.p.evaluate(()=>window.__testPolicy),[]);
};
async function reload(p){
  // Firefox automation can describe a protocol-driven page.reload() as
  // a fresh navigation. Request the document's real reload, then verify
  // its type. A normal navigation has a separate negative test below.
  await Promise.all([
    p.waitForEvent('framenavigated',{predicate:frame=>frame===p.mainFrame()}),
    p.evaluate(()=>{setTimeout(()=>location.reload(),0)})
  ]);
  await p.waitForLoadState('domcontentloaded');
  assert.equal(await p.evaluate(()=>performance.getEntriesByType('navigation')[0]?.type),'reload');
  await status(p);
  assert.equal(await p.evaluate(()=>sessionStorage.getItem('caw.journal.reload.1')),null);
}
async function accept(p){
  await p.click(begin);
  await p.locator(finish).waitFor();
  await status(p);
  await p.click(finish);
}
async function responseSafety(s,origin,where){
  localOnly(origin);
  const {p,ctx}=s;
  let mode='pass',attempts=0;
  const errors=[];
  await p.route('**/api/flock?*',async route=>{
    const q=route.request(),headers=await q.allHeaders();
    if(headers['x-caw-view']==='public'&&(headers.cookie||headers['x-caw-context']||headers['x-caw-recheck']))errors.push('personalized guest');
    if(!headers['x-caw-recheck'])return route.fallback();
    attempts++;
    if(!q.url().endsWith('/api/flock?presence=1')||q.method()!=='GET'||headers['x-caw-view']!=='enter'||
       headers['x-caw-context']||!headers['x-caw-request']||!(/^[0-9a-f-]{36}$/.test(headers['x-caw-recheck'])))errors.push('wrong request');
    if(mode==='fail')return route.fulfill({status:503,contentType:'application/json',body:'{}'});
    if(mode==='old'){
      const r=await route.fetch();
      const h=r.headers();delete h['x-caw-rechecked'];
      return route.fulfill({response:r,headers:h});
    }
    return route.fallback();
  });
  const start=async()=>{await reload(p);await p.locator(begin).waitFor()};
  const rejected=async()=>{
    await p.locator('[data-recheck-slot] [data-msg="visit.failed"]').waitFor();
    await status(p);
    assert.equal(await p.locator(begin).count(),0);
  };
  where('default off');
  await join(s,'nightferry');
  await reload(p);
  assert.equal(await p.locator(begin).count(),0);
  assert.equal(attempts,0);
  where('expired session');
  await join(s,'nightferry',true);
  await start();
  await ctx.clearCookies();
  await accept(p);
  await rejected();
  for(const fault of ['old','fail']){
    where(fault);
    mode=fault;
    await join(s,'nightferry',true);
    await start();
    await accept(p);
    await rejected();
  }
  assert.equal(attempts,3);
  mode='pass';
  where('cancel');
  await join(s,'nightferry',true);
  await start();
  await p.click(begin);
  await p.locator(finish).waitFor();
  await p.keyboard.press('Escape');
  await p.locator(finish).waitFor({state:'detached'});
  assert.equal(await p.locator(begin).count(),0);
  await reload(p);
  assert.equal(await p.locator(begin).count(),0);
  where('ordinary navigation');
  await join(s,'nightferry',true);
  await p.goto(origin+'/?view=test#journal',{waitUntil:'domcontentloaded'});
  await status(p);
  assert.equal(await p.locator(begin).count(),0);
  assert.equal(await p.evaluate(()=>sessionStorage.getItem('caw.journal.reload.1')),null);
  await reload(p);
  assert.equal(await p.locator(begin).count(),0);
  where('expired check');
  await join(s,'nightferry',true);
  await start();
  await p.evaluate(()=>{const clock=Date.now;Date.now=()=>clock()+301000});
  await p.click(begin);
  await rejected();
  assert.equal(attempts,3);
  await reload(p);
  where('manual sign out');
  await join(s,'nightferry',true);
  await p.locator(member+' a[href^="/signout-"]').first().click();
  await p.waitForURL(origin+'/');
  await p.goto(origin+'/#journal',{waitUntil:'domcontentloaded'});
  await status(p);
  await reload(p);
  assert.equal(await p.locator(begin).count(),0);
  assert.equal(attempts,3);
  assert.deepEqual(errors,[]);
}
async function returning(config,state,where){
  const {origin,viewport:[w,h,lang],visit,first,snap,room}=config;
  const {p,ctx}=state;
  const other=await visit(origin,w,h,lang);
  // Observe only the shape of the synthetic reload hint, never its value.
  await p.addInitScript(()=>{
    const write=Storage.prototype.setItem;
    Storage.prototype.setItem=function(k,v){
      if(k==='caw.journal.reload.1'){
        const m=JSON.parse(v);
        const safe=this===sessionStorage&&Object.keys(m).sort().join(',')==='at,check,end,salt'&&
          /^[a-f0-9]{64}$/.test(m.check)&&/^[a-f0-9-]{36}$/.test(m.salt)&&/^(|[a-f0-9-]{36})$/.test(m.end)&&
          Number.isSafeInteger(m.at);
        write.call(sessionStorage,'example-shape',safe?'limited':'unsafe');
      }
      return write.apply(this,arguments);
    };
  });
  let personal=0;
  p.on('request',r=>{if(r.url().startsWith(origin+'/api/flock?')&&r.headers()['x-caw-view']!=='public')personal++});
  try{
    await first(p,origin,'#journal',lang);
    await status(p);
    assert.equal(await p.locator('.support-route a[rel~="noreferrer"]').count(),1);
    where('manual opt in');
    await join(state,'nightferry',true,async()=>{
      await room(p);
      await snap(p,'confirm-'+w);
    });
    assert.equal(await p.evaluate(()=>sessionStorage.getItem('caw.journal.reload.1')),null);
    where('separate browser');
    await first(other.p,origin,'#journal',lang);
    await status(other.p);
    assert.equal(await other.p.locator(begin).count(),0);
    await expectSafe(other);
    const initial=personal;
    where('same tab reload');
    await reload(p);
    await p.locator(begin).waitFor();
    assert.equal(personal,initial,'No automatic member read on refresh');
    assert.equal(await p.evaluate(()=>sessionStorage.getItem('example-shape')),'limited');
    await p.evaluate(()=>document.querySelector('[data-recheck]').click());
    assert.equal(await p.locator(finish).count(),0);
    await p.click(begin);
    await p.locator(finish).waitFor();
    assert.equal(personal,initial);
    await room(p);
    await snap(p,'recheck-'+w);
    await p.click(finish);
    await p.locator(member).waitFor();
    assert((await p.locator(member).textContent()).includes('@nightferry'));
    assert(personal>initial);
    await settle(p);
    where('changed account');
    await reload(p);
    await p.locator(begin).waitFor();
    await ctx.addCookies([{name:'loopback_only',value:'paperlantern',url:origin+'/',httpOnly:true,sameSite:'Lax'}]);
    await accept(p);
    await p.locator('[data-recheck-slot] [data-msg="visit.failed"]').waitFor();
    await status(p);
    await reload(p);
    assert.equal(await p.locator(begin).count(),0);
    await status(other.p);
    assert.equal(other.writes(),0);
    assert.equal(state.writes(),0);
    await expectSafe(state);
    if(w===390)await responseSafety(state,origin,where);
  }finally{await other.ctx.close()}
}
// Only fabricated, non-sensitive text is used below. Unsupported
// browsers still get the full local phrasebook, and a selection fallback.
async function reading(config,state,where){
  const {origin,viewport:[w,h],choose,room,snap}=config;
  localOnly(origin);
  const {p}=state;
  if(await p.evaluate(()=>document.documentElement.lang!=='en'))await choose(p,'en');
  where('local writer');
  await join(state,'nightferry');
  await p.evaluate(()=>{
    Object.defineProperty(window,'Translator',{value:undefined,configurable:true});
    Object.defineProperty(window,'LanguageDetector',{value:undefined,configurable:true});
  });
  const publish=async(text,id)=>{
    await p.locator('.lf-expand-desk').first().click();
    await p.fill('#ink',text);
    await p.locator('[data-act=publish]').click();
    await p.locator(note(id)).waitFor();
  };
  const body=id=>p.locator(note(id)+' .note-copy');
  const expression='ログインについて\n\n認証後、ログアウトされます。\n\n皆さんも同じですか？';
  where('read offline');
  await publish(expression,14);
  await p.locator(note(14)+' .r-prose').waitFor();
  const literal=async()=>assert.equal(await body(14).textContent(),expression);
  const translated=async()=>assert.equal(await body(14).textContent(),'About signing in\n\nAfter authentication, I get signed out.\n\nIs everyone else having the same experience?');
  await translated();
  await body(14).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  await snap(p,'english-'+w);
  await p.locator(note(14)+' [data-msg="r.original"]').click();
  await literal();
  await p.locator(note(14)+' [data-msg="r.translated"]').click();
  await translated();
  where('back to Japanese');
  await choose(p,'ja');
  await literal();
  await choose(p,'en');
  await translated();
  const toggle=async value=>{
    await p.locator('#gate .choose-language').first().click();
    await p.locator('#language-sheet .room-check input').setChecked(value);
    await p.keyboard.press('Escape');
    await p.locator('#language-sheet').waitFor({state:'hidden'});
  };
  where('translate on demand');
  await toggle(false);
  await literal();
  await p.locator(note(14)+' .public-reader button[data-msg="r.translateNow"]').click();
  await translated();
  assert.equal(await p.evaluate(()=>localStorage.getItem('caw.translate.v1')),'off');
  await toggle(true);
  const unknown='青い空の下、小さな船が川を上ってきます。';
  const url='https://example.invalid/harbor';
  const whole=unknown+' '+url+' #River @paperlantern';
  where('no model selection');
  await publish(whole,15);
  const part=note(15)+' .public-reader ';
  await p.locator(part+'summary').click();
  await p.locator(part+'[data-msg="visit.select"]').click();
  assert((await p.evaluate(()=>String(window.getSelection()))).includes('青い空'));
  assert.equal(await p.locator(part+'[data-fetch-pack]').count(),0);
  await room(p);
  await p.evaluate(()=>getSelection().removeAllRanges());
  where('download denied then retried');
  await p.evaluate(()=>{
    window.steps=[];
    const fake={
      availability:async({sourceLanguage,targetLanguage})=>sourceLanguage==='ja'&&targetLanguage==='en'?'downloadable':'unavailable',
      create:async({sourceLanguage,targetLanguage,monitor})=>{
        window.steps.push([sourceLanguage,targetLanguage,!!window.clicked]);
        if(!window.retry)throw new DOMException('fixture','NotAllowedError');
        const progress=new EventTarget();
        monitor(progress);
        const event=new Event('downloadprogress');
        Object.defineProperty(event,'loaded',{value:0.5});
        progress.dispatchEvent(event);
        await new Promise(resolve=>{window.releaseModel=resolve});
        return {translate:async s=>{window.lastLine=s;return 'A boat on the river. <img src=x>'},destroy(){}};
      }
    };
    Object.defineProperty(window,'Translator',{value:fake,configurable:true});
    document.addEventListener('click',e=>{
      if(!e.isTrusted||!e.target.closest('[data-fetch-pack]'))return;
      window.clicked=true;
      setTimeout(()=>{window.clicked=false},0);
    },true);
    document.dispatchEvent(new CustomEvent('caw:language'));
  });
  const download=p.locator(part+'button[data-fetch-pack]');
  await download.waitFor();
  await room(p);
  assert.deepEqual(await p.evaluate(()=>window.steps),[]);
  await download.click();
  await p.locator(part+'.r-limits[data-msg="r.notReady"]').waitFor();
  assert.equal(await body(15).textContent(),whole);
  await p.evaluate(()=>{window.retry=true});
  await download.click();
  await p.locator(part+'progress').waitFor();
  assert.equal(await p.locator(part+'progress').getAttribute('value'),'0.5');
  await p.evaluate(()=>window.releaseModel());
  await p.locator(note(15)+' .r-prose').waitFor();
  assert.equal(await p.evaluate(()=>window.lastLine),unknown);
  assert.deepEqual(await p.evaluate(()=>window.steps),[['ja','en',true],['ja','en',true]]);
  assert.equal(await body(15).locator('img').count(),0);
  assert.equal(await body(15).locator('.folio-url').getAttribute('href'),url);
  assert((await body(15).textContent()).includes('<img src=x>'));
  await p.locator(part+'[data-msg="r.original"]').click();
  assert.equal(await body(15).textContent(),whole);
  await room(p);
  assert.equal(state.writes(),2);
}
export async function visitReading(config){
  const {origin,viewport:[w,h,lang],visit,result,record}=config;
  localOnly(origin);
  let at='open';
  const where=step=>{at=step};
  const state=await visit(origin,w,h,lang,true);
  try{
    await returning(config,state,where);
    assert.equal(state.writes(),0);
    await expectSafe(state);
    await reading(config,state,where);
    const row={w,h,lang,guestOnReload:true,consent:true,sameProvider:true,changedProviderRejected:true,otherBrowserGuest:true,
      ...(w===390?{defaultOff:true,expired:true,oldServer:true,interruption:true,cancellation:true,explicitExit:true,oldOfferRejected:true,freshNavigationIsGuest:true}:{}),
      limitedStorageShape:true,translation:true,model:'local simulation',writes:state.writes()};
    await expectSafe(state);
    result.rows.push(row);record();
    console.log('Local visit',w,lang,'OK');
  }catch(error){
    console.error('Local step',w,lang,at);
    throw error;
  }finally{await state.ctx.close()}
}
