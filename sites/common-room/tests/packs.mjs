// Read-only browser model check. Does not open a real thread, request a
// download, upload text or write anything to a site. Use fresh contexts.
import {createRequire} from 'node:module';
import {writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [dir,...channels]=process.argv.slice(2);
assert(dir&&channels.length&&channels.every(c=>['chrome','msedge'].includes(c)));
const records=[],origin='https://cawmmunity.tech';
mkdirSync(dir,{recursive:true});
for(const channel of channels){
  const b=await chromium.launch({channel,headless:true});
  try{
    const ctx=await b.newContext({serviceWorkers:'block',locale:'en-US'});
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
    assert.equal(version,'Reading 17 · The Common Room · 033a9d4811 · 2026-12-20');
    await p.selectOption('#preferred','ja');
    await p.click('#first-language .coin-primary');
    await p.waitForLoadState('networkidle');
    const facts=await p.evaluate(async()=>{
      async function available(api,opt){
        if(typeof api?.availability!=='function')return 'no-api';
        try{return await api.availability(opt)}catch(e){return e.name}
      }
      const detector=await available(window.LanguageDetector);
      const samples={};
      for(const targetLanguage of ['ja','fa','es','fr','zh-Hans']){
        samples[targetLanguage]=await available(window.Translator,{sourceLanguage:'en',targetLanguage});
      }
      const box=document.createElement('article');box.className='note';box.dataset.note='local-example';
      const para=document.createElement('p');para.className='note-copy';
      para.textContent='Hello! Thank you.';
      box.append(para);document.body.append(box);
      cawPublicReading.register(para,para.textContent);
      await Promise.resolve();
      const line=box.querySelector('.r-output');
      const exact=line?.lang==='ja'&&line.textContent===cawPhrases.ja[0]+'! '+cawPhrases.ja[1]+'.'&&para.hidden;
      box.querySelector('.public-reader button')?.click();
      const original=!para.hidden&&para.textContent==='Hello! Thank you.';
      box.remove();
      return {detector,samples,exact,original};
    });
    assert(facts.exact&&facts.original);
    assert.deepEqual(errors,[]);
    records.push({channel,version:b.version(),source:version,...facts});
    console.log(channel,JSON.stringify(facts));
    await ctx.close();
  }finally{await b.close()}
}
writeFileSync(join(dir,'packs.json'),JSON.stringify(records,null,2)+'\n');
