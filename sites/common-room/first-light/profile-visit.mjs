// All write cases use the existing loopback fixture and invented profiles.
// Production mode is read-only. Do not log or photograph actual account data.
import assert from 'node:assert/strict';
import {readingCopy} from './folios.mjs';
const note=n=>'article.note[data-note="'+n+'"]';
const member='.door-bar[data-member="member"]';
const guest='.door-bar[data-member="guest"]';
const author=n=>note(n)+' .by a bdi';
const frame=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
const wait=async(p,selector)=>{
  const loc=p.locator(selector).first();
  await loc.waitFor();
  await loc.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}));
  await frame(p);
  return loc;
};
const jump=async(p,route,selector)=>{
  await p.evaluate(route=>location.hash=route,route);
  await wait(p,selector);
};
async function cardCheck(p,selector,number,photo){
  const root=p.locator(selector);
  const card=await wait(p,selector+' .folio-card');
  assert.equal(await root.locator('.folio-card').count(),1);
  assert.equal(await card.getAttribute('href'),'#journal/post/'+number);
  assert.equal(await root.locator('.folio-card .folio-card').count(),0);
  assert.equal(await card.locator('a,button,script,iframe,audio,video').count(),0);
  assert(!await card.evaluate(n=>n.scrollWidth>n.clientWidth+1),'Overflowing card');
  if(photo){
    const target=card.locator('img.folio-still');
    assert.equal(await target.count(),1);
    assert.equal(await target.getAttribute('src'),'/api/photo/'+number+'/0');
    await target.evaluate(img=>img.decode());
    assert(await target.evaluate(img=>img.naturalWidth>0&&img.naturalHeight>0));
  }else assert.equal(await card.locator('img').count(),0);
  return card;
}

// Deliberately avoid genuine browser AI downloads. In these cases only a
// local test double receives text. A browser is not expected to have a model.
function model(){
  const capture=[];
  window.testFragments=capture;
  const define=(name,api)=>Object.defineProperty(window,name,{value:api,configurable:true});
  define('LanguageDetector',{availability:async()=>'available',create:async()=>({
    detect:async text=>[{confidence:1,detectedLanguage:'en'}],destroy(){}
  })});
  define('Translator',{availability:async()=>'available',create:async()=>({
    async translate(text){
      capture.push(text);
      if(window.testUnavailable && text.includes('model markup'))return 'two\nlines';
      if(text.includes('model markup'))return '<img src=x onerror=alert(1)> https://made-up.invalid';
      return text==='One quoted line'?'Translated test line':text;
    },
    destroy(){}
  })});
}
export async function visitFolios({origin,viewport,visit,first,choose,room,snap,engine,record,result}){
  assert.match(origin,/^http:\/\/127\.0\.0\.1:[1-9][0-9]*$/);
  const [w,h,lang]=viewport;
  const state=await visit(origin,w,h,lang,true),{p,ctx}=state;
  const other=await visit(origin,w,h,lang),guestPage=other.p;
  const trail='folios-'+w+'-'+lang;
  let step='arrival';
  try{
    await ctx.addInitScript(model);
    await first(p,origin,'#journal',lang);
    await p.locator(guest+' a[href^="/signin-"]').first().click();
    await p.getByText('nightferry',{exact:true}).click();
    await p.locator('[data-local-continue]').click();
    await p.locator(member).waitFor();
    assert.equal(state.writes(),0);
    step='reCAW';
    await p.locator(note(13)+' [data-act="recaw"]').click();
    await p.locator(note(13)+' [data-act="recaw"][aria-pressed=true]').waitFor();
    assert.equal(state.writes(),1);
    await p.locator('.reader-tabs a[href="#journal/profile"]').click();
    await wait(p,note(4));
    assert.equal(await p.locator(note(4)+' [data-act=remove]').count(),1);
    assert.equal(await p.locator('.notes .note[data-parent],'+note(13)).count(),0);
    assert.equal(await p.locator('.by-author a[aria-current]').getAttribute('data-section'),'posts');
    await snap(p,trail+'-posts');
    await p.locator('.by-author [data-section=replies]').click();
    await wait(p,note(12));
    assert.equal(await p.locator('.notes .note:not([data-parent])').count(),0);
    await p.locator('.by-author [data-section=reposts]').click();
    const credit=await wait(p,note(13)+' .folio-reshare');
    assert((await credit.textContent()).includes('@nightferry'));
    assert((await credit.textContent()).includes('reCAW'));
    assert.equal(await p.locator(author(13)).textContent(),'@paperlantern');
    assert.equal(await p.locator(note(4)+' .folio-reshare').count(),0);
    assert.equal(await p.locator('.profile-editor,[data-act=erase],[data-act=export],#ink').count(),0);
    assert.equal(await p.locator(note(13)+' [data-act=remove]').count(),0);
    assert.equal(await p.locator(note(4)).count(),0);
    await room(p);
    await snap(p,trail+'-profile');
    await p.locator(note(13)+' .lf-open').click();
    await wait(p,'dialog[open] '+note(13)+' .folio-reshare');
    assert.equal(await p.locator('dialog[open] '+author(13)).textContent(),'@paperlantern');
    await p.keyboard.press('Escape');
    await p.locator('dialog[open]').waitFor({state:'detached'});
    step='visitor';
    await first(guestPage,origin,'#journal/u/nightferry',lang);
    await wait(guestPage,note(4));
    assert.equal(await guestPage.locator(note(13)).count(),0);
    await guestPage.locator('.by-author [data-section=reposts]').click();
    await wait(guestPage,note(13)+' .folio-reshare');
    assert.equal(await guestPage.locator(author(13)).textContent(),'@paperlantern');
    assert.equal(await guestPage.locator('.folio-edit,.profile-editor,[data-act=remove],'+member).count(),0);
    await jump(guestPage,'journal/profile/edit',guest);
    assert.equal(await guestPage.locator('#pen-name,.person,.note').count(),0);
    await p.bringToFront();
    step='edit';
    await p.locator('.folio-edit').click();
    await p.locator('.profile-editor').waitFor();
    assert.equal(await p.inputValue('#pen-name'),'nightferry');
    assert.equal(await p.locator('.note').count(),0);
    await p.locator('.profile-editor a[data-msg="profile.view"]').click();
    await wait(p,note(4));
    await p.locator('.by-author [data-section=reposts]').click();
    await wait(p,note(13)+' .folio-reshare');
    await p.locator(note(13)+' [data-act=recaw]').click();
    await p.locator(note(13)).waitFor({state:'detached'});
    await wait(p,'.by-author [data-section=reposts][aria-current]');
    await p.locator('.by-author [data-section=posts]').click();
    await wait(p,note(4));
    assert.equal(state.writes(),2);
    await jump(p,'journal',note(13));
    step='repeated quote and cancel in one view';
    const initial='> @paperlantern · #journal/post/13\n';
    assert.equal(await p.locator('.ink-seen,.note[data-new]').count(),0);
    for(const close of ['.lf-return','.lf-close','Escape']){
      await p.locator(note(13)+' [data-act=quote]').click();
      await wait(p,'dialog[open] #ink');
      assert.equal(await p.inputValue('#ink'),initial);
      await wait(p,'.quoted-draft .draft-origin .folio-words');
      assert.equal(await p.locator('.quoted-draft .draft-origin').count(),1);
      assert.equal(await p.locator('.draft-origin bdi').first().textContent(),'@paperlantern');
      if(close==='.lf-return')await snap(p,trail+'-one-citation');
      if(close==='Escape')await p.keyboard.press(close);
      else await p.locator('dialog[open] '+close).click();
      await p.locator('dialog[open]').waitFor({state:'detached'});
      assert.equal(await p.inputValue('#ink'),'');
    }
    assert.equal(state.writes(),2);
    step='direct reference';
    await p.locator(note(13)+' [data-act=quote]').click();
    await p.locator('#ink').waitFor();
    assert.equal(await p.inputValue('#ink'),initial);
    const words='Good evening';
    const middle=initial+'\n'+words;
    await p.fill('#ink',middle);
    await p.locator('dialog[open] .lf-return').click();
    await p.locator(note(13)+' [data-act=quote]').click();
    assert.equal(await p.inputValue('#ink'),middle);
    assert.equal(await p.locator('.quoted-draft .draft-origin').count(),1);
    await p.locator('.lf-review').click();
    await p.locator('.lf-preview').waitFor();
    assert.equal(await p.locator('.lf-preview a,.lf-preview img,.lf-preview script').count(),0);
    await p.locator('.lf-edit').click();
    // A small, original geometric test scene. No personal files or external requests.
    const raw=await p.evaluate(()=>{
      const c=document.createElement('canvas');c.width=400;c.height=300;
      const g=c.getContext('2d');
      const sky=g.createLinearGradient(0,0,0,300);
      sky.addColorStop(0,'#061526');sky.addColorStop(.55,'#408477');sky.addColorStop(1,'#092634');
      g.fillStyle=sky;g.fillRect(0,0,400,300);
      g.fillStyle='#fff2c1';g.beginPath();g.arc(261,104,52,0,Math.PI*2);g.fill();
      for(const [off,fill]of [[0,'#164147'],[49,'#08212d']]){
        g.beginPath();g.moveTo(0,245);
        for(let i=0;i<=400;i+=2)g.lineTo(i,125+off+Math.sin(i/28+off)*17+Math.cos(i/67)*30+Math.cos(i/5)*4);
        g.lineTo(400,245);g.fillStyle=fill;g.fill();
      }
      g.fillStyle='#173844';g.fillRect(0,209,400,91);
      for(let i=1;i<38;i++){
        g.fillStyle=i%2?'#437a79':'#e2bb7c';
        g.fillRect(244+Math.sin(i*4)*27,212+i*2,10+i%5*7,1);
      }
      return c.toDataURL('image/png').split(',')[1];
    });
    await p.setInputFiles('#photo-files',{name:'river.png',mimeType:'image/png',buffer:Buffer.from(raw,'base64')});
    await p.locator('.photo-draft img').first().waitFor();
    await p.locator('[data-caption]').first().fill('Moon above two ridges');
    await p.keyboard.press('Escape');
    await p.locator('.lf-expand-desk').first().click();
    assert.equal(await p.inputValue('#ink'),middle);
    await p.locator('[data-act=publish]').click();
    await cardCheck(p,note(14),13,false);
    const caption='> @nightferry · #journal/post/14\n';
    step='quote of quote';
    await p.locator(note(14)+' [data-act=quote]').click();
    await p.locator('#ink').waitFor();
    assert.equal(await p.inputValue('#ink'),caption);
    const url='https://example.test/lantern?ref=42';
    const text=caption+'> One quoted line\n\nMy comment '+url+'\n@willowink #Glass\nmodel markup';
    await p.fill('#ink',text);
    await p.locator('[data-act=publish]').click();
    const card=await cardCheck(p,note(15),14,true);
    const isOriginal=lang==='en';
    const body=p.locator(note(15)+' .note-copy');
    if(!isOriginal)await p.locator(note(15)+' .r-prose').waitFor();
    assert((await card.innerText()).includes(words));
    assert(!(await card.innerText()).includes('paperlantern'));
    assert.equal(await card.locator('img').getAttribute('alt'),'Moon above two ridges');
    assert.equal(await body.locator('.folio-url').getAttribute('href'),url);
    assert.equal(await body.locator('a').count(),3,'Translated text must not create an extra link');
    assert.equal(await body.locator('img').count(),1,'Only the original photo can load');
    assert.equal(await body.locator('.folio-tag').textContent(),'#Glass');
    assert.equal(await body.locator('.folio-mention').getAttribute('href'),'#journal/u/willowink');
    const split=async()=>body.evaluate(el=>[...el.textContent.matchAll(/\n/g)].length);
    assert.equal(await split(),5);
    if(!isOriginal){
      assert.equal(await body.locator('.folio-quote').textContent(),'Translated test line');
      assert((await body.textContent()).includes('<img src=x'));
      const fragments=await p.evaluate(()=>window.testFragments);
      assert(fragments.every(x=>!x.includes('https://')&&!x.includes('@willowink')&&!x.startsWith('> ')&&!x.includes('#Glass')&&!x.includes('\n')));
      await body.evaluate(el=>{window.referenceLink=el.querySelector('.folio-url')});
      await p.locator(note(15)+' .public-reader button[data-msg="r.original"]').click();
      assert.equal(await split(),5);
      assert.equal(await body.locator('.folio-quote').textContent(),'One quoted line');
      assert(!(await body.textContent()).includes('<img src=x'));
      assert.equal(await body.locator('.folio-url').getAttribute('href'),url);
      await p.locator(note(15)+' .public-reader button[data-msg="r.translated"]').click();
      assert(await body.evaluate(el=>el.querySelector('.folio-url')===window.referenceLink));
    }
    await room(p);
    step='focus';
    await p.locator(note(15)+' .lf-open').click();
    await wait(p,'dialog[open] '+note(15)+' .folio-card');
    await room(p);
    // Do not keep markup from the test double in the visual record.
    if(!isOriginal)await p.locator(note(15)+' .public-reader button[data-msg="r.original"]').click();
    await snap(p,trail+'-quotation');
    await p.keyboard.press('Escape');
    await p.locator('dialog[open]').waitFor({state:'detached'});
    // An unavailable thumbnail must leave a working text link in place.
    await card.locator('img').dispatchEvent('error');
    assert.equal(await card.locator('img').count(),0);
    assert.equal(await card.getAttribute('href'),'#journal/post/14');
    if(!isOriginal){
      step='interrupted translation';
      await p.evaluate(()=>{window.testUnavailable=true});
      await choose(p,'de');
      await p.locator(note(15)+' .r-translator').waitFor();
      assert.equal(await body.locator('.folio-quote').textContent(),'One quoted line');
      assert.equal(await body.locator('.folio-url').getAttribute('href'),url);
      assert.equal(await split(),5);
      assert(!(await body.textContent()).includes('<img src=x'));
      await p.evaluate(()=>{window.testUnavailable=false});
      await choose(p,lang);
      await p.locator(note(15)+' .r-prose').waitFor();
    }
    step='legacy citation';
    await p.locator('.lf-expand-desk').first().click();
    const old=readingCopy(middle);
    await p.fill('#ink',caption+old+'\n\nThank you');
    await p.locator('[data-act=publish]').click();
    const restored=await cardCheck(p,note(16),14,true);
    // The shipped phrase table works without a model or an online service.
    const source=p.locator(note(16)+' .note-copy');
    const [thanks,evening]=await p.evaluate(l=>[1,4].map(i=>window.cawPhrases[l][i]),lang);
    if(!isOriginal){
      await p.locator(note(16)+' .r-prose').waitFor();
      assert.notEqual(thanks,'Thank you');
      assert.notEqual(evening,words);
      assert.equal(await restored.locator('.folio-words').innerText(),evening);
      assert((await source.innerText()).includes(thanks));
      await p.locator(note(16)+' .public-reader button[data-msg="r.original"]').click();
      assert((await source.innerText()).includes('Thank you'));
      assert.equal(await restored.locator('.folio-words').innerText(),words);
      await p.locator(note(16)+' .public-reader button[data-msg="r.translated"]').click();
    }
    assert.equal(await restored.locator('.folio-words').innerText(),evening);
    assert((await source.innerText()).includes(thanks));
    const copy=p.locator(note(16)+' .folio-excerpt');
    assert.equal(await copy.isVisible(),false);
    await p.locator(note(16)+' .folio-show-source').click();
    assert.equal(await copy.innerText(),old);
    await p.locator(note(16)+' .folio-show-source').click();
    assert.equal(await copy.isVisible(),false);
    await wait(p,note(16)+' .folio-card');
    await p.locator(note(16)+' .lf-open').click();
    await wait(p,'dialog[open] '+note(16)+' .folio-card');
    await room(p);
    await snap(p,trail+'-source');
    await p.keyboard.press('Escape');
    await p.locator('dialog[open]').waitFor({state:'detached'});
    await restored.click();
    await p.locator('.conversation').first().waitFor({state:'attached'});
    assert.equal(await p.evaluate(()=>location.hash),'#journal/post/14');
    step='removal';
    p.once('dialog',d=>d.accept());
    await p.locator(note(14)+' [data-act=remove]').click();
    await p.locator(note(14)).waitFor({state:'detached'});
    await jump(p,'journal/post/15',note(15)+' .note-copy');
    assert.equal(await p.locator(note(15)+' .folio-card').count(),0);
    assert.equal(await p.locator(note(15)+' img.folio-still').count(),0);
    assert.equal(await p.locator(note(15)+' a[href="#journal/post/14"]').count(),1);
    step='reply count and target';
    await jump(p,'journal',note(13));
    const talk=p.locator(note(13)+' .reply-link');
    assert.equal(await talk.locator('[data-msg="feed.replies"]').count(),1);
    assert((await talk.locator('[data-msg="feed.replies"]').innerText()).trim());
    assert(await talk.locator('[data-msg="feed.replies"]').evaluate(el=>el.getBoundingClientRect().width<=1));
    await talk.click();
    await p.waitForURL('**/#journal/post/13');
    await p.locator(note(13)+' [data-act=quote]').first().click();
    await wait(p,'#ink-context .quoted-label');
    assert.equal(await p.inputValue('#ink'),initial);
    assert.equal(await p.locator('.quoted-draft .draft-origin').count(),0);
    await p.keyboard.press('Escape');
    await p.locator('dialog[open]').waitFor({state:'detached'});
    assert.equal(await p.inputValue('#ink'),'');
    await p.locator('.lf-expand-desk').first().click();
    const proposal=await wait(p,'#ink');
    const parent=await wait(p,'#ink-context .folio-words');
    const before=(await parent.textContent()).trim();
    assert(before);
    assert.equal(await p.locator('#ink-context bdi').first().textContent(),'@paperlantern');
    assert.equal(await proposal.getAttribute('data-hint'),'lf.respond');
    assert((await proposal.getAttribute('placeholder')).trim());
    assert((await proposal.getAttribute('aria-describedby')).split(' ').includes('ink-context'));
    const draft='ありがとう\n次の満月にまた会いましょう。';
    await proposal.fill(draft);
    await snap(p,trail+'-replying');
    await p.keyboard.press('Escape');
    await p.locator('.lf-expand-desk').first().click();
    assert.equal(await p.inputValue('#ink'),draft);
    assert.equal(await p.locator('#ink-context').count(),1);
    step='reply in thread and timeline';
    await p.locator('[data-act=publish]').click();
    await wait(p,note(17)+' .note-copy');
    assert.equal(await p.locator(note(17)).getAttribute('data-parent'),'13');
    assert.equal(await p.locator(note(17)+' .ink-title').count(),0);
    await jump(p,'journal','details[data-thread="13"] > summary');
    const fold=p.locator('details[data-thread="13"] > summary');
    assert.equal(await p.locator(note(17)).count(),0);
    await fold.click();
    await wait(p,note(17)+' .thread-origin');
    assert.equal(await p.locator('.notes > '+note(17)).count(),0);
    await fold.click();
    await p.locator(note(17)).waitFor({state:'hidden'});
    await fold.click();
    await wait(p,note(17)+' .thread-origin');
    assert.equal(await p.locator(note(17)).count(),1);
    assert.equal(await p.locator(note(17)+' .post-room').getAttribute('href'),'#journal');
    const originView=p.locator(note(17)+' .thread-origin');
    assert.equal(await originView.locator('a').getAttribute('href'),'#journal/post/13');
    assert.equal(await originView.locator('bdi').first().textContent(),'@paperlantern');
    assert.equal(await p.locator(author(17)).textContent(),'@nightferry');
    assert.equal(await p.locator(note(17)+' .note-copy .thread-origin').count(),0);
    await p.locator(note(17)+' .lf-open').click();
    await wait(p,'dialog[open] '+note(17)+' .thread-origin');
    await snap(p,trail+'-origin');
    await p.keyboard.press('Escape');
    await originView.locator('a').click();
    await wait(p,'.reading-column > '+note(13));
    await room(p);
    step='no account required to see the original while drafting';
    await guestPage.bringToFront();
    await jump(guestPage,'journal/post/13','.reading-column > '+note(13));
    await guestPage.locator('.lf-pen').first().click();
    const example=await wait(guestPage,'#lf-draft');
    await example.focus();
    const previewTarget=await wait(guestPage,'#lf-draft-context .folio-words');
    assert.equal((await previewTarget.textContent()).trim(),before);
    assert.equal(await example.getAttribute('data-hint'),'lf.respond');
    await example.fill('Not for delivery');
    assert.equal(await guestPage.locator('dialog[open] [data-act="publish"]').count(),0);
    await guestPage.keyboard.press('Escape');
    await guestPage.locator('.lf-pen').first().click();
    assert.equal(await guestPage.inputValue('#lf-draft'),'Not for delivery');
    await guestPage.keyboard.press('Escape');
    step='no context on a stand-alone draft or message preview';
    await jump(guestPage,'journal','.lf-pen');
    await guestPage.locator('.lf-pen').first().click();
    await wait(guestPage,'#lf-draft');
    assert.equal(await guestPage.locator('.thread-target').count(),0);
    assert.equal(await guestPage.inputValue('#lf-draft'),'');
    await guestPage.keyboard.press('Escape');
    assert.equal(state.writes(),7);
    assert.equal(other.writes(),0);
    assert.deepEqual(other.failures,[]);
    assert.deepEqual(state.failures,[]);
    assert.deepEqual(await p.evaluate(()=>window.__testPolicy),[]);
    result.rows.push({w,h,lang,profile:true,editor:true,share:true,guest:true,photo:true,draft:true,
      quote:true,legacy:true,lostPhoto:true,phrases:!isOriginal,interrupted:!isOriginal,model:isOriginal?'no translation':'test double',authenticLink:true,deleted:true,
      memberReply:true,guestReply:true,headingsExplicit:true,parentPreserved:true,
      repeatedQuoteCancel:3,preservedEditedQuote:true,noReadButtons:true,oneParentCard:true,
      writes:state.writes(),guestWrites:other.writes()});
    record();
  }catch(e){
    console.error(trail,step,e.message.slice(0,240));
    await snap(p,trail+'-failure').catch(()=>{});
    throw e;
  }finally{await other.ctx.close();await ctx.close()}
}
