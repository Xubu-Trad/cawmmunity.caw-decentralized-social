// Run against the compiled Workers and a disposable loopback database.
// Browser software is supplied by the operator. Never launch user profiles.
import {createRequire} from 'node:module';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [root,out,...channels]=process.argv.slice(2);
assert(root&&out&&channels.length&&channels.every(s=>['chrome','msedge'].includes(s)));
mkdirSync(out);
const pictures='vale king dream hunter xubu eileen ryoshi punk cipher gilgamesh enkidu shiba'.split(' ');
const measure=async ({width,key,lang})=>{
    await document.fonts.ready;
    const $=s=>document.querySelector(s),r=n=>n.getBoundingClientRect(),d=document.documentElement;
    const scene=$('.hero .scene,.mast .scene'),engraving=$('#folio-frame');
    const pic=$('[data-scene-art]');
    await pic.decode().catch(()=>{});
    await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
    const a=r(scene),s=r($('#seal summary')),f=r(engraving),g=r($('#gate'));
    const margins=[f.left-a.left,f.top-a.top,a.right-f.right,a.bottom-f.bottom];
    const round=n=>Math.round(n*10)/10,issues=[];
    const src=(pic.currentSrc||pic.src).split('/').pop();
    if(d.lang!==lang || d.dataset.theme!==key) issues.push('selection');
    if(!pic.naturalWidth || !pic.naturalHeight || !pic.complete || !src.includes(key))issues.push('image');
    if(d.clientWidth!==width || d.scrollWidth>d.clientWidth+1) issues.push('width');
    if(engraving.parentNode!==scene || document.querySelectorAll('#folio-frame').length!==1
        ||f.width<=0||f.height<=0||margins.some(x=>x<1||x>9)
        ||Math.max(...margins)-Math.min(...margins)>1)issues.push('frame');
    if($('#seal').dataset.placeMode!=='art'||s.height<43||s.width<43||
       a.right-s.right<9||a.right-s.right>74||a.bottom-s.bottom<11||a.bottom-s.bottom>58||
       s.left<a.left||s.top<a.top||s.top<g.bottom-1)issues.push('seal');
    if(!$('#gate .choose-language')||!$('#theme-toggle')||!$('#plain-toggle'))issues.push('controls');
    return {issues,src,insets:margins.map(round),right:round(a.right-s.right),bottom:round(a.bottom-s.bottom)};
};
const report={scope:'Installed desktop browsers, local release pair, fresh empty contexts',engines:{},rows:[],complete:false};
const save=()=>writeFileSync(join(out,'installed.json'),JSON.stringify(report)+'\n');
for(const site of ['tech','codes']){
  const child=fork(fileURLToPath(new URL('./preview.mjs',import.meta.url)),[resolve(root),'0',site],
    {silent:true,windowsHide:true});
  child.stderr.on('data',v=>process.stderr.write(v));
  try{
    const url=await Promise.race([once(child.stdout,'data').then(([d])=>d.toString().trim()),
      once(child,'exit').then(()=>{throw Error('preview stopped')})]);
    assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(url));
    for(const channel of channels){
      const browser=await chromium.launch({channel,headless:true});
      report.engines[channel]=browser.version();
      try{
        const width=channel==='chrome'?1440:1366;
        const height=channel==='chrome'?900:768;
        const ctx=await browser.newContext({viewport:{width,height},locale:'en-US',reducedMotion:'reduce',serviceWorkers:'block'});
        const errors=[];
        await ctx.route('**/*',r=>{
          if(new URL(r.request().url()).origin===url&&r.request().method()==='GET')return r.continue();
          errors.push('nonlocal request');return r.abort();
        });
        const p=await ctx.newPage();
        p.on('pageerror',e=>errors.push(e.name));
        p.setDefaultTimeout(40000);
        await p.goto(url+'/',{waitUntil:'domcontentloaded'});
        await p.locator('#theme-toggle').waitFor();
        assert.equal(await p.locator('body').getAttribute('data-entrance'),site);
        for(const lang of ['en','ja']){
          if(lang==='ja'){
            await p.locator('#gate .choose-language').first().click();
            await p.locator('[data-pick="ja"]').first().click();
            await p.waitForFunction(()=>document.documentElement.lang==='ja');
          }
          for(const key of pictures){
            await p.locator('#theme-toggle').click();
            await p.locator('.visions [data-preset="'+key+'"]').first().click();
            await p.locator('.theme-picker[open]').waitFor({state:'detached'});
            await p.waitForFunction(t=>document.documentElement.dataset.theme===t,key);
            await p.evaluate(()=>scrollTo(0,0));
            const row=await p.evaluate(measure,{width,key,lang});
            assert.deepEqual(row.issues,[]);
            assert.deepEqual(errors,[]);
            report.rows.push({site,channel,width,height,language:lang,preset:key,...row});
          }
          save();
          console.log(site,channel,lang,report.rows.length);
        }
        await ctx.close();
      }finally{await browser.close();}
    }
  }finally{child.kill();}
}
assert.equal(report.rows.length,channels.length*48);
report.complete=true;
save();
