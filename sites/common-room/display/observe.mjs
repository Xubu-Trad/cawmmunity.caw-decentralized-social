// Optional signed-out checks in installed browsers. Fresh profiles, no provider
// access, uploads, public posting, site permissions, accounts or signing.
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [out,stamp,...channels]=process.argv.slice(2);
assert(/^Reading 17\.2 · The Common Room · [a-f0-9]{10} · 2026-12-20$/.test(stamp));
const guide='https://cawmmunity.codes/',tech='https://cawmmunity.tech/';
assert(out&&channels.length&&channels.every(v=>v==='chrome'||v==='msedge'));
mkdirSync(out,{recursive:true});
const reports=[];
async function until(page,callback){
  for(let i=0;i<80;i++){
    if(await page.evaluate(callback))return;
    await page.waitForTimeout(250);
  }
  throw Error('Application did not reach expected state');
}
async function trial(b,channel,start,theme,language){
  const mobile=language==='fa';
  const size=mobile?{width:390,height:844}:{width:1536,height:864};
  const ctx=await b.newContext({viewport:size,acceptDownloads:false,serviceWorkers:'block',reducedMotion:'reduce',
    hasTouch:mobile,isMobile:mobile,deviceScaleFactor:1});
  assert.deepEqual(await ctx.cookies(),[]);
  const errors=[];
  ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.name)));
  await ctx.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(['blob:','data:'].includes(u.protocol))return r.continue();
    if(![guide,tech].includes(u.origin+'/')||req.method()!=='GET'||
      /^\/(auth|sign)/.test(u.pathname)||(u.pathname.startsWith('/api/')&&
        (u.pathname!=='/api/flock'||req.headers()['x-caw-view']!=='public'||'x-caw-context' in req.headers()))){
        errors.push('Blocked unexpected request');return r.abort();
    }
    return r.continue();
  });
  const row={channel,version:b.version(),theme,language,start,positions:[],passed:false};
  const base=start==='codes'?guide:tech,target=start==='codes'?tech:guide;
  const p=await ctx.newPage();
  try{
    const response=await p.goto(base+'?theme='+theme,{waitUntil:'domcontentloaded',timeout:55000});
    assert.equal(response.status(),200);
    assert.equal(await p.locator('meta[name=caw-version]').getAttribute('content'),stamp);
    await p.selectOption('#preferred',language);
    await p.click('#first-language .coin-primary');
    await until(p,()=>document.querySelector('[data-scene-art]')?.naturalWidth>0);
    await p.evaluate(()=>document.fonts.ready);
    await p.waitForTimeout(550);
    const results=[];
    for(const [width,height] of [[820,1180],[1180,820],[820,1180],[1180,820],[844,390],[390,844],[844,390],[390,844]]){
      await p.setViewportSize({width,height});
      const metrics=await p.evaluate(async()=>{
       const sample=()=>{
    const rect=sel=>{
      const v=document.querySelector(sel).getBoundingClientRect();
      return [v.x,v.y,v.right,v.bottom].map(n=>Math.round(n*100)/100);
    };
    const {width:w,height:h,offsetLeft:x,offsetTop:y}=visualViewport;
    const a=rect('#folio-frame'),b=rect('#main .hero .scene,#main .mast .scene'),s=rect('#seal summary');
    const root=document.documentElement;
    return {size:[w,h],edges:[a[0]-x,a[1]-y,w+x-a[2],h+y-a[3]],overflow:root.scrollWidth-root.clientWidth,
      sealToRight:b[2]-s[2],sealToBottom:b[3]-s[3],language:root.lang,theme:root.dataset.theme,
      position:getComputedStyle(document.querySelector('#folio-frame')).position};

       };
       const t=performance.now(),rows=[];
       const take=fn=>rows.push([fn,Math.round(performance.now()-t),sample()]);
       take('immediate');
       await new Promise(resolve=>requestAnimationFrame(()=>{take('f1');resolve()}));
       await new Promise(resolve=>requestAnimationFrame(()=>{take('f2');resolve()}));
       await new Promise(resolve=>setTimeout(resolve,Math.max(0,350-performance.now()+t)));
       take('after350');
       await new Promise(resolve=>setTimeout(resolve,450));
       take('after800');
       return rows;
      });
      for(const [tag,ms,m] of metrics){
        const ok=m.edges.every(n=>n>2.8&&n<4.1)&&m.sealToRight>=8&&m.sealToRight<=78&&m.sealToBottom>=8&&m.sealToBottom<=65;
        results.push({width,height,tag,ms,ok,...m});
      }
    }
    assert.deepEqual(errors,[]);
    writeFileSync(join(out,channel+'-'+start+'.json'),JSON.stringify({stamp,channel,start,theme,language,results},null,2)+'\n');
    console.log(start,results.filter(m=>!m.ok).map(m=>[m.width,m.tag,m.ms,m.edges,m.sealToRight]));
  }finally{await ctx.close()}
}
for(const channel of channels){
  const b=await chromium.launch({channel,headless:true});
  try{for(const start of ['codes','tech'])await trial(b,channel,start,'xubu','ja')}
  finally{await b.close()}
}
