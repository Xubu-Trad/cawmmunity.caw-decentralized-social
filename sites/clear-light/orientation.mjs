// Read-only HTTPS observations. Empty browser contexts, no sign-in or write routes.
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const pw=createRequire(import.meta.url)('playwright');
const [root,out,...names]=process.argv.slice(2);
assert(root&&out&&names.length);
const {stamp,revision,edition}=JSON.parse(readFileSync(join(root,'release.json')));
assert(['Reading 16 · In Clear Light','Reading 16.1 · In Clear Light','Reading 16.2 · In Clear Light','Reading 16.3 · In Clear Light'].includes(edition) && /^[a-f0-9]{40}$/.test(revision));
assert(stamp===edition+' · '+revision.slice(0,10)+' · '+(/^Reading 16\.[23] /.test(edition)?'2026-12-20':'2026-12-18'));
const measure=async ({width,key,lang})=>{
    await document.fonts.ready;
    const $=s=>document.querySelector(s),r=n=>n.getBoundingClientRect(),d=document.documentElement;
    const scene=$('.hero .scene,.mast .scene'),engraving=$('#folio-frame');
    const pic=$('[data-scene-art]');
    await pic.decode().catch(()=>{});
    await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
    const a=r(scene),s=r($('#seal summary')),f=r(engraving),g=r($('#gate'));
    const edge=window.visualViewport;
    const x=edge?.offsetLeft||0,y=edge?.offsetTop||0;
    const margins=[f.left-x,f.top-y,x+(edge?.width||d.clientWidth)-f.right,
                        y+(edge?.height||d.clientHeight)-f.bottom];
    const round=n=>Math.round(n*10)/10,issues=[];
    const src=(pic.currentSrc||pic.src).split('/').pop();
    if(d.lang!==lang || d.dataset.theme!==key) issues.push('selection');
    if(!pic.naturalWidth || !pic.naturalHeight || !pic.complete || !src.includes(key))issues.push('image');
    if(d.clientWidth!==width || d.scrollWidth>d.clientWidth+1) issues.push('width');
    if(engraving.parentNode!==document.body || getComputedStyle(engraving).position!=='fixed'
        || getComputedStyle(engraving).pointerEvents!=='none' || engraving.querySelectorAll('svg.plate').length!==4
        || document.querySelectorAll('#folio-frame').length!==1
        ||f.width<=0||f.height<=0||margins.some(x=>x<1||x>9)
        ||Math.max(...margins)-Math.min(...margins)>1)issues.push('frame');
    if($('#seal').dataset.placeMode!=='art'||s.height<43||s.width<43||
       a.right-s.right<9||a.right-s.right>74||a.bottom-s.bottom<11||a.bottom-s.bottom>58||
       s.left<a.left||s.top<a.top||s.top<g.bottom-1)issues.push('seal');
    if(!$('#gate .choose-language')||!$('#theme-toggle')||!$('#plain-toggle'))issues.push('controls');
    return {issues,src,insets:margins.map(round),right:round(a.right-s.right),bottom:round(a.bottom-s.bottom)};
};
// Measure the same open document through rotations and scrolls.
const sizes=[[390,844],[844,390],[820,1180],[1180,820],[1024,1366],[1366,1024],[1440,900],[820,1180]];
mkdirSync(out,{recursive:true});
const data={stamp,timeUTC:new Date().toISOString(),observations:[],complete:false};
const save=()=>writeFileSync(join(out,'results.json'),JSON.stringify(data,null,2)+'\n');
const b=await pw.chromium.launch({channel:'chrome',headless:true});
try{
for(const site of ['tech','codes'])for(const key of names){
 assert(['xubu','vale'].includes(key));
 const origin='https://cawmmunity.'+site+'/';
 const ctx=await b.newContext({viewport:{width:390,height:844},hasTouch:true,isMobile:true,deviceScaleFactor:1,locale:'en-US',serviceWorkers:'block',reducedMotion:'reduce'});
 try{
  assert.deepEqual(await ctx.cookies(),[]);
  const page=await ctx.newPage();let errors=0,other=0;
  page.on('pageerror',()=>errors++);
  await ctx.route('**/*',r=>{
   const req=r.request();
   if(req.method()==='GET'&&req.url().startsWith(origin)&&!/^\/(?:sign|auth|api\/)/.test(new URL(req.url()).pathname))return r.continue();
   other++;return r.abort();
  });
  const first=await page.goto(origin+'?theme='+key,{waitUntil:'domcontentloaded',timeout:65000});
  assert.equal(first.status(),200);
  assert.equal(await page.locator('meta[name=caw-version]').getAttribute('content'),stamp);
  await page.locator('#gate[data-ready=true]').waitFor();await page.locator('#caw-intro').waitFor({state:'hidden'});
  await page.waitForFunction(k=>document.documentElement.dataset.theme===k,key);
  if(site==='codes'){await page.locator('#gate .choose-language').click();await page.locator('[data-pick="ja"]').click();await page.waitForFunction(()=>document.documentElement.lang==='ja');}
  for(const [i,[width,height]] of sizes.entries()){
   await page.setViewportSize({width,height});await page.evaluate(()=>scrollTo(0,0));await page.waitForTimeout(435);
   const head=await page.evaluate(measure,{width,key,lang:site==='tech'?'en':'ja'});
   if(key==='xubu'&&[0,2,3,6].includes(i)){
    assert.equal(await page.locator('#ink,.profile-editor,.commons .note,[data-act=export]').count(),0);
    await page.screenshot({path:join(out,site+'-'+width+'.jpg'),quality:85,animations:'disabled'});
   }
   await page.evaluate(()=>scrollTo(0,Math.min(document.documentElement.scrollHeight-innerHeight,innerHeight*.78)));
   await page.waitForTimeout(225);
   const after=await page.evaluate(()=>{
    const f=document.querySelector('#folio-frame'),rect=f.getBoundingClientRect(),v=visualViewport;
    return {y:Math.round(scrollY),fixed:getComputedStyle(f).position==='fixed',margins:[rect.left-v.offsetLeft,rect.top-v.offsetTop,v.width+v.offsetLeft-rect.right,v.height+v.offsetTop-rect.bottom].map(n=>+n.toFixed(1))};
   });
   data.observations.push({site,key,width,height,head,after,errors,other});save();
  }
 }finally{await ctx.close()}
}
}finally{await b.close()}
data.complete=true;save();
const bad=data.observations.filter(x=>x.head.issues.length||!x.after.fixed||x.after.margins.some(z=>z<1||z>9)||x.after.y<1||x.errors||x.other);
console.log(data.observations.length,'open-page resizes',bad.map(x=>[x.site,x.width,x.head.issues,x.after.y,x.errors,x.other]));
assert.equal(bad.length,0);
