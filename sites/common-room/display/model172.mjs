// Optional on-device QA. Uses a new temporary Chrome profile. A real
// language pack may be downloaded by Chrome for each requested pair. No login,
// actual discussion, wallet or publication. No text goes to a translation API
// on the network. After preparation this test disables page network access.
import {createRequire} from 'node:module';
import {writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [dir,flag,...languages]=process.argv.slice(2);
assert(dir&&flag==='--prepare-in-temporary-profiles'&&languages.length&&
  new Set(languages).size===languages.length&&languages.every(k=>['ja','es','fr','zh-Hans','fa'].includes(k)));
const origin='https://cawmmunity.tech';
mkdirSync(dir,{recursive:true});
for(const target of languages){
const ctx=await chromium.launchPersistentContext('',{
  channel:'chrome',headless:true,serviceWorkers:'block',locale:'en-US',
  ignoreDefaultArgs:['--disable-component-update','--disable-background-networking']
});
try{
    const p=await ctx.newPage();
    const errors=[];
    p.on('pageerror',()=>errors.push('page'));
    await ctx.route('**/*',route=>{
      const req=route.request(),u=new URL(req.url());
      if(u.origin!==origin||req.method()!=='GET'||/^\/(?:api|signin|signout|auth)(?:\/|$)/.test(u.pathname)){
        errors.push('unexpected route');return route.abort();
      }
      return route.continue();
    });
    const first=await p.goto(origin+'/',{waitUntil:'domcontentloaded',timeout:60000});
    assert.equal(first.status(),200);
    const version=await p.locator('meta[name=caw-version]').getAttribute('content');
    assert.equal(version,'Reading 17.2 · The Common Room · c8680c268f · 2026-12-20');
    await p.selectOption('#preferred',target);
    await p.click('#first-language .coin-primary');
    await p.waitForLoadState('networkidle');
    const availability=()=>p.evaluate(async lang=>window.Translator?.availability?.({sourceLanguage:'en',targetLanguage:lang})||'no-api',target);
    const result={source:version,target,browser:ctx.browser()?.version()||'chrome',before:await availability(),requested:false,after:null,
      arbitraryPosts:0,arbitraryReplies:0,originalsRestored:0,pageOffline:false,pageRequestsAfterOffline:0};
    await p.click('#gate .choose-language');
    if(['available','downloadable','downloading'].includes(result.before)){
      await p.locator('.language-tools summary').click();
      await p.selectOption('#source-default','en');
      const btn=p.locator('.language-tools button.request-pack');
      if(result.before==='downloadable'){
        await btn.click({timeout:10000});
        result.requested=true;
      }
      for(let i=0;i<90;i++){
        result.after=await availability();
        if(result.after==='available'||result.after==='unavailable')break;
        const failed=await p.evaluate(()=>document.querySelector('.pack-status')?.textContent===cawLanguage.message('r.notReady'));
        if(failed)break;
        await new Promise(r=>setTimeout(r,2000));
      }
    }
    result.after=await availability();
    if(result.after==='available'){
      await p.waitForFunction(()=>document.querySelector('.pack-status')?.textContent===cawLanguage.message('r.ready'));
      // Preparation and automatic reading are separate. Remove the fallback
      // before testing any messages. There is no language hint on the posts.
      await p.selectOption('#source-default','');
      assert.equal(await p.inputValue('#source-default'),'');
      assert.equal(await p.evaluate(lang=>localStorage.getItem('caw.fallback.'+lang+'.v1'),target),'');
      result.sourceSelection='Automatic';
      await p.keyboard.press('Escape');
      await ctx.setOffline(true);
      await ctx.unrouteAll({behavior:'wait'});
      await ctx.route('**/*',r=>{result.pageRequestsAfterOffline++;return r.abort()});
      result.pageOffline=await p.evaluate(()=>!navigator.onLine);
      assert(result.pageOffline);
      await p.evaluate(()=>{
        const make=(kind,str,parent)=>{
          const el=document.createElement('article');el.dataset.note=kind;el.className='note '+kind;
          const p=document.createElement('p');p.className='note-copy';p.textContent=str;
          el.append(p);parent.append(el);
          cawPublicReading.register(p,str);return el;
        };
        const parent=make('qa-post','Did you see the white bird flying above our old stone bridge during the storm?',document.body);
        make('qa-reply','Tomorrow I will bring my camera to the river so we can share a picture with everyone.',parent);
      });
      await p.waitForFunction(lang=>document.querySelectorAll('[data-note^="qa-"] > .public-reader > .r-output[lang="'+lang+'"]').length===2,target,{timeout:45000});
      for(const kind of ['qa-post','qa-reply']){
        const facts=await p.evaluate(([kind,target])=>{
          const el=document.querySelector('[data-note="'+kind+'"]');
          const original=el.querySelector(':scope > p.note-copy');
          const rendered=el.querySelector(':scope > .public-reader > .r-output');
          const button=el.querySelector(':scope > .public-reader button');
          const before=original.textContent;
          if(!before.includes(kind==='qa-post'?'white bird':'my camera') ||
            cawPhrases.en.some(v=>v===before))throw Error('fixture');
          const view=rendered.textContent;
          const languages={
            ja:/\p{Script=Han}/u.test(view)&&/\p{Script=Hiragana}/u.test(view),
            es:/\b(?:puente|p[aá]jaro|cámara|río|ave)\b/iu.test(view),
            fr:/\b(?:oiseau|pont|rivière|appareil|photo)\b/iu.test(view),
            'zh-Hans':/\p{Script=Han}/u.test(view),
            fa:/\p{Script=Arabic}/u.test(view)
          };
          const translated=original.hidden&&!rendered.hidden&&rendered.lang===target&&
            view.trim()!==before.trim()&&languages[target];
          button.click();
          const restored=rendered.hidden&&!original.hidden&&original.textContent===before;
          button.click();
          return {translated,restored,back:!rendered.hidden&&original.hidden};
        },[kind,target]);
        assert(facts.translated&&facts.restored&&facts.back);
        result[kind==='qa-post'?'arbitraryPosts':'arbitraryReplies']++;
        result.originalsRestored++;
      }
    }
    assert.deepEqual(errors,[]);
    assert.equal(result.pageRequestsAfterOffline,0);
    result.outcome=result.originalsRestored===2?'VERIFIED_OFFLINE_RENDERING':'INCOMPLETE';
    writeFileSync(join(dir,'model-'+target+'.json'),JSON.stringify(result,null,2)+'\n');
    console.log(JSON.stringify(result));
    if(result.outcome==='INCOMPLETE'&&result.before!=='unavailable')process.exitCode=2;
}finally{await ctx.close()}
}
