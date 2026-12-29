// Opt-in on a published thread only. No identities, login flow, posts,
// translated text, cookies or profile URLs are stored with the evidence.
import assert from 'node:assert/strict';
import {catalog} from './local-reader/assemble.mjs';


// A production intermediary can append one blocked inline script. Keep the
// browser's report and check for the same markers as public-files.mjs. This
// cannot attest who inserted it. Never relax the page's script policy.
export async function delivery(page) {
  const {extra,known,policies}=await page.evaluate(()=>{
    const markers=['__CF$cv$params','/cdn-cgi/challenge-platform/','/scripts/jsd/main.js'];
    const inline=[...document.querySelectorAll('script:not([src])')];
    return {extra:inline.length,known:inline.filter(s=>markers.every(m=>s.textContent.includes(m))).length,
      policies:window.__testPolicy};
  });
  assert(extra<=1&&extra===known,'Unrecognized inline script');
  for(const event of policies)assert.deepEqual(event,['script-src-elem','inline']);
  assert(!policies.length||known===1,'Unexplained inline report');
  return {marked:known,blocked:policies.length};
}

export async function readReply({visit,first,room,result,record,viewport,parent,reply}){
  assert.equal(result.mode,'tech');
  assert([parent,reply].every(n=>Number.isSafeInteger(n)&&n>0)&&reply>parent);
  const [w,h]=viewport;
  const origin='https://cawmmunity.tech';
  const state=await visit(origin,w,h,'en');
  const {ctx,p}=state;
  const pair=[catalog.engine[2],...catalog.packs['ja/en'][1].map(r=>r[3])];
  const expected=new Set(pair.map(h=>'/language-files/'+h));
  const seen=[],blocked=[];
  let chosen=false;
  await ctx.route(origin+'/language-files/**',async r=>{
    const q=r.request(),u=new URL(q.url()),headers=await q.allHeaders();
    if(!chosen||!expected.has(u.pathname)||u.search||q.method()!=='GET'||q.postData()||
      headers.referer||headers.cookie||headers.authorization||headers['x-caw-context']||
      headers['x-caw-request']!=='language-file-v1'){
      blocked.push(true);return r.abort();
    }
    seen.push(u.pathname);return r.continue();
  });
  const status=[];
  p.on('response',r=>{if(expected.has(new URL(r.url()).pathname))status.push(r.status())});
  try{
    const dest='#journal/post/'+parent;
    await first(p,origin,dest,'en');
    const row=p.locator('.note[data-note="'+reply+'"]'),prose=row.locator('.note-copy');
    await p.locator('.door-bar[data-member="guest"]').waitFor();
    await row.waitFor();
    assert.equal(await row.getAttribute('data-parent'),String(parent));
    assert.equal(await row.locator('.thread-origin a').getAttribute('href'),dest);
    assert.equal(await row.locator('.post-room').count(),1);
    assert.equal(await p.locator('[data-member-exit],[href="#journal/activity"],a[href^="/signout-"]').count(),0);
    const local=row.locator('[data-local-pair]'),translated=row.locator('.r-prose[lang=en]');
    const ready=row.locator('[data-fetch-pack]:visible,.r-prose[lang=en]:visible,[data-local-pair]:visible').first();
    await ready.waitFor({timeout:40000});
    const before=await delivery(p);
    const native=await translated.count()>0;
    const original=await prose.textContent();
    if(!native){
      assert(/[ぁ-んァ-ヴ]/u.test(original));
      if(!await local.isVisible())await row.locator('.r-translator summary').click();
      await local.waitFor();
      assert.equal(seen.length,0);
      console.log('Checking Japanese to English on demand');
      chosen=true;
      await local.click();
      await Promise.race([translated.waitFor({timeout:150000}),
        row.locator('.r-reason:not([hidden])').waitFor({timeout:150000}).then(()=>{throw Error('Language file rejected')})]);
      chosen=false;
      assert.deepEqual(seen.map(x=>expected.has(x)),pair.map(()=>true));
      assert.equal(new Set(seen).size,pair.length);
      assert.equal(await prose.textContent()===original,false);
    }
    assert(/\b[a-z]{4,}\b/i.test(await prose.textContent()));
    await room(p);
    await row.locator('[data-msg="r.original"]').click();
    assert(/[ぁ-んァ-ヴ]/u.test(await prose.textContent()));
    if(!native)assert.equal(await prose.textContent()===original,true);
    await row.locator('[data-msg="r.translated"]').click();
    await translated.waitFor();
    const rendered=await prose.textContent();
    // The reported example contains the letters GPT and a name even in
    // Japanese. A bare match for Latin text is not enough evidence.
    const content=await translated.first().innerText();
    const anchorCheck=parent===13&&reply===14;
    if(anchorCheck){
      assert(/\b(?:log[ -]?(?:ging[ -]?)?in|sign[ -]?(?:ing[ -]?)?in|logged in|signed in)\b/i.test(content),'sign-in concept');
      assert(/\baccounts?\b/i.test(content),'account concept');
      assert(/\b(?:errors?|fail\w*|problem\w*)\b/i.test(content),'error concept');
      assert((content.match(/[ぁ-ゖ]/gu)||[]).length<9,'check for unchanged text');
    }
    const opened=await delivery(p);
    assert.equal(opened.blocked,before.blocked);
    await p.reload({waitUntil:'domcontentloaded'});
    await p.locator('.door-bar[data-member="guest"]').waitFor();
    await translated.waitFor({timeout:80000});
    await room(p);
    assert.equal(seen.length,native?0:pair.length);
    assert.equal(blocked.length,0);
    assert.equal(state.failures.length+state.writes(),0);
    const reloaded=await delivery(p);
    if(!native) {
      assert.deepEqual(status,pair.map(()=>200));
      assert.equal(await prose.textContent()===rendered,true,'Changed translation after reload');
    }
    result.rows.push({w,h,opened,reloaded,source:native?'already available':'site language files',status,guest:true,anchorCheck,
      context:true,translated:true,restored:true,reload:true,writes:0});
    record();
  }catch(e){
    console.log('Language requests',seen.length,'status',status,'blocked',blocked.length);
    throw e;
  }finally{await ctx.close()}
}
