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
async function verify(page,tag,row){
  await until(page,()=>document.querySelector('[data-scene-art]')?.naturalWidth>0);
  await page.evaluate(()=>document.fonts.ready);
  await page.waitForTimeout(350);
  const z=await page.evaluate(()=>{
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
  });
  row.positions.push({tag,...z});
  assert(z.edges.every(n=>n>=2.8&&n<=9)&&Math.max(...z.edges)-Math.min(...z.edges)<1.1&&z.overflow<2,tag+' frame');
  assert(z.position==='fixed'&&z.language===row.language&&z.theme===row.theme,tag+' preference');
  assert(z.sealToRight>=8&&z.sealToRight<=78&&z.sealToBottom>=8&&z.sealToBottom<=65,tag+' seal '+JSON.stringify(z));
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
    await verify(p,'opening',row);
    const name=channel+'-'+start+'-'+theme;
    await p.screenshot({path:join(out,name+'.png')});
    for(const [w,h] of [[820,1180],[1180,820],[844,390],[390,844],[size.width,size.height]]){
      await p.setViewportSize({width:w,height:h});
      await verify(p,w+'x'+h,row);
    }
    await p.locator('#seal summary').click();
    const selector=start==='codes'?'#seal a[data-msg="r.wallet"]':'#seal a[data-cross][href*="codes"]';
    const link=p.locator(selector);
    if(!await link.count())throw Error('Menu item not found for '+start+' '+await p.locator('#seal a').evaluateAll(list=>list.map(a=>[a.dataset.msg,a.href.split('?')[0].slice(0,88)])));
    await link.click();
    let opened;
    for(let i=0;i<100;i++){
      opened=ctx.pages().find(q=>q.url().startsWith(target));
      if(opened)break;
      await p.waitForTimeout(250);
    }
    assert(opened,'Cross-site navigation');
    await opened.waitForLoadState('domcontentloaded');
    if(start==='codes')await opened.locator('#trial[open]').waitFor();
    else await opened.locator('#main .mast .scene,#main .hero .scene').first().waitFor();
    assert.equal(await opened.locator('meta[name=caw-version]').getAttribute('content'),stamp);
    assert.equal(await opened.locator('html').getAttribute('lang'),language);
    assert.equal(await opened.locator('html').getAttribute('data-theme'),theme);
    assert.equal(await opened.locator('#first-language').count(),0);
    const u=new URL(opened.url());
    row.arrival=u.hash;
    if(start==='codes')assert.equal(row.arrival,'#wallet');else assert(['','#top','#main'].includes(row.arrival),row.arrival);
    assert.deepEqual(errors,[]);
    row.passed=true;
    console.log(channel,start,theme,language,row.arrival,row.positions.length);
  }finally{
    reports.push(row);
    writeFileSync(join(out,'native.json'),JSON.stringify({stamp,physical:false,reports},null,2)+'\n');
    await ctx.close();
  }
}
for(const channel of channels){
  const b=await chromium.launch({channel,headless:true});
  try{
    for(const start of ['codes','tech']){
      for(const [theme,language] of [['xubu','ja'],['vale','fa']])await trial(b,channel,start,theme,language);
    }
  }finally{await b.close()}
}
