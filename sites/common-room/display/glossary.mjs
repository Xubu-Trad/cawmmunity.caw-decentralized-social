// Read-only browser model check. Does not open a real thread, request a
// download, upload text or write anything to a site. Use fresh contexts.
import {createRequire} from 'node:module';
import {writeFileSync,mkdirSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [dir,stamp,...channels]=process.argv.slice(2);
assert(/^Reading 17\.2 · The Common Room · [a-f0-9]{10} · 2026-12-20$/.test(stamp));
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
    assert.equal(version,stamp);
    await p.selectOption('#preferred','fa');
    await p.click('#first-language .coin-primary');
    await p.waitForLoadState('networkidle');
    const model=await p.evaluate(async()=>window.Translator?.availability?.({
      sourceLanguage:'en',targetLanguage:'fa'})||'no-api');
    const offline=[];
    await ctx.setOffline(true);
    await ctx.unrouteAll({behavior:'wait'});
    await ctx.route('**/*',r=>{offline.push('attempt');return r.abort()});
    const result=await p.evaluate(async()=>{
      const need=ok=>{if(!ok)throw Error('unexpected display')};
      need(!navigator.onLine&&document.documentElement.dir==='rtl'&&
        cawLanguage.language==='fa'&&localStorage.getItem('caw.language.v1')==='fa');
      const card=(message,parent=document.body)=>{
        const el=document.createElement('article');el.className='note';el.dataset.note='test';
        const para=document.createElement('p');para.className='note-copy';
        para.textContent=message;el.append(para);parent.append(el);
        cawPublicReading.register(para,message);
        return {el,para};
      };
      const post='The bird returned to the lighthouse where the old keeper had left the lantern.';
      const reply='I saw it from the first wooden step beside the canal last night.';
      const a=card(post),b=card(reply,a.el);
      for(let i=0;i<100&&![a,b].every(({el})=>el.querySelector(':scope > .public-reader .r-translator'));i++)
        await new Promise(r=>setTimeout(r,50));
      const fallback=[[a,post],[b,reply]].map(([{el,para},message])=>({
        originalVisible:!para.hidden&&para.textContent===message,
        sourceChoice:!!el.querySelector(':scope > .public-reader .r-translator select'),
        automaticReason:!!el.querySelector(':scope > .public-reader .r-translator .r-reason'),
        noClaim:!el.querySelector(':scope > .public-reader .r-output')
      }));
      for(const [idx,{el,para}] of [a,b].entries()){
        const choice=el.querySelector(':scope > .public-reader .r-translator');
        if(!choice)continue;
        choice.open=true;
        const list=choice.querySelector('select');
        if(list){
          list.value='en';need(list.value==='en');
          choice.querySelector('button').click();
        }
        const reason=()=>el.querySelector(':scope > .public-reader .r-reason');
        for(let i=0;i<100&&!reason();i++)await new Promise(r=>setTimeout(r,30));
        fallback[idx].manualReason=reason()?.textContent===cawLanguage.message('r.notReady');
        fallback[idx].manualOriginal=!para.hidden&&para.textContent===[post,reply][idx];
      }
      a.el.remove();
      const languages=cawLocales.map(a=>a[0]);
      need(languages.length===29&&languages.every(k=>cawPhrases[k].length===38));
      let translated=0,retained=0,reversed=0;
      const details=[];
      for(const to of languages){
        cawLanguage.switchTo(to);
        await Promise.resolve();
        need(cawLanguage.language===to);
        const sources=languages.filter(l=>l!==to);
        for(const from of sources){
          const row={from,to,total:0,exact:0,unchanged:0,sharedGreeting:0,sharedThanks:0,other:[]};
          // These two word pairs share an identical source spelling in
          // some catalogs. No other substitution is expected.
          const norm=s=>s.normalize('NFC').trim().toLowerCase().replace(/’/g,"'");
          const variant=(i,display)=>{
            const j=i===3?0:i===10?1:-1;
            if(j<0||norm(cawPhrases[from][i])!==norm(cawPhrases[from][j])||
              norm(display)!==norm(cawPhrases[to][j]))return false;
            if(j)row.sharedThanks++;
            else row.sharedGreeting++;
            return true;
          };
          for(let i=0;i<38;i++){
            const original=cawPhrases[from][i],expected=cawPhrases[to][i];
            const {el,para}=card(original);
            // The reader registers the source and renders in a microtask.
            await Promise.resolve();
            const output=el.querySelector('.r-output');
            row.total++;
            if(output){
              need(output.lang===to&&para.hidden&&!output.hidden);
              if(output.textContent===expected)row.exact++;
              else if(!variant(i,output.textContent))row.other.push([i,cawPhrases[to].indexOf(output.textContent)]);
              translated++;
              const btn=el.querySelector('.public-reader button');
              btn.click();need(output.hidden&&!para.hidden&&para.textContent===original);
              btn.click();need(!output.hidden&&para.hidden);reversed++;
            }else{
              need(!para.hidden&&para.textContent===original);
              if(norm(original)===norm(expected))row.unchanged++;
              else if(!variant(i,original))row.other.push([i,'preserved']);
              retained++;
            }
            el.remove();
          }
          details.push(row);
          if(details.length%16===0)await new Promise(r=>setTimeout(r,0));
        }
      }
      return {languages:languages.length,translated,retained,reversed,fallback,details};
    });
    assert(result.translated>0&&result.details.every(row=>row.exact>0));
    assert.equal(result.translated,result.reversed);
    assert.equal(result.translated+result.retained,29*28*38);
    assert.deepEqual(errors,[]);assert.deepEqual(offline,[]);
    if(model==='unavailable')assert(result.fallback.every(r=>r.sourceChoice&&r.originalVisible&&r.noClaim&&r.manualReason&&r.manualOriginal));
    const {details,...summary}=result;
    assert.equal(new Set(details.map(d=>d.from+'/'+d.to)).size,29*28);
    const total=rows=>Object.fromEntries(['total','exact','unchanged','sharedGreeting','sharedThanks']
      .map(k=>[k,rows.reduce((n,row)=>n+row[k],0)]));
    const languages=Array.from(new Set(details.map(row=>row.to)));
    const unexpected=details.filter(x=>x.other.length);
    records.push({channel,version:b.version(),source:version,model,offlinePageRequests:offline.length,...summary,
      directions:details.length,all:total(details),toEnglish:total(details.filter(d=>d.to==='en')),
      fromEnglish:total(details.filter(d=>d.from==='en')),
      perTarget:languages.map(k=>({to:k,...total(details.filter(d=>d.to===k))})),unexpected});
    console.log(channel,JSON.stringify({...summary,...total(details),other:unexpected.length}));
    if(unexpected.length)process.exitCode=2;
    await ctx.close();
  }finally{await b.close()}
}
writeFileSync(join(dir,'glossary.json'),JSON.stringify(records,null,2)+'\n');
