// Public edition only. Fresh signed-out contexts, approved origins, GET only.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [bundle,out,...channels]=process.argv.slice(2);
const {stamp,revision,edition}=JSON.parse(readFileSync(join(bundle,'release.json')));
assert(/^[a-f0-9]{40}$/.test(revision)&&['Reading 16.1 · In Clear Light','Reading 16.2 · In Clear Light','Reading 16.3 · In Clear Light'].includes(edition)&&stamp===edition+' · '+revision.slice(0,10)+' · '+(/^Reading 16\.[23] /.test(edition)?'2026-12-20':'2026-12-18'));
assert(channels.length);
const result={stamp,scope:'Read-only illustrated links. Empty local profiles, no provider sign-in or physical device.',checks:[],complete:false};
const save=()=>writeFileSync(out,JSON.stringify(result,null,2)+'\n');
writeFileSync(out,JSON.stringify(result)+'\n',{flag:'wx'});
const hosts=['https://cawmmunity.tech','https://cawmmunity.codes'];
const exposed=section => {
  const node = section.matches('h1,h2,h3,h4,[role=heading]') ? section :
               section.querySelector('h1,h2,h3,h4,[role=heading]') || section
  const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT)
  for(let t;t=walker.nextNode();){
    if(!t.data.trim())continue
    const el=t.parentElement,cs=getComputedStyle(el)
    if(cs.visibility!=='visible'||cs.color==='transparent'||
        /rgba\([^)]+, 0\)/.test(cs.color)||cs.webkitTextFillColor==='rgba(0, 0, 0, 0)')continue
    let alpha=1
    for(let n=el;n;n=n.parentElement)alpha*=Number(getComputedStyle(n).opacity)
    if(alpha<0.1)continue
    const range=document.createRange()
    range.selectNodeContents(t)
    for(const r of range.getClientRects()){
      const l=Math.max(0,r.left),h=Math.max(0,r.top)
      const w=Math.min(innerWidth,r.right)-l,b=Math.min(innerHeight,r.bottom)-h
      if(w<4||b<4)continue
      for (const f of [.5,.25,.75]){
        const top=document.elementFromPoint(l+w*f,h+b/2)
        if(top && (top===el || el.contains(top)))return true
      }
    }
  }
  return false
};
for(const channel of channels){
 assert(['chrome','msedge'].includes(channel));
 const browser=await chromium.launch({channel,headless:true});
 try{
 for(const width of [390,1440]){
  for(const goal of ['journal','boards','account-proof']){
   const dest=Number(goal==='account-proof'),lang=width===390?'ja':'fa';
   const row={channel,width,goal,lang,errors:0,unexpected:0,guest:null,ok:false};
   result.checks.push(row);
   const ctx=await browser.newContext({viewport:{width,height:width===390?844:900},reducedMotion:'reduce',
     isMobile:width===390,hasTouch:width===390,acceptDownloads:false,serviceWorkers:'block'});
   const p=await ctx.newPage();
   p.setDefaultTimeout(31000);
   p.on('pageerror',()=>row.errors++);
   await ctx.route('**/*',r=>{
     const req=r.request(),u=new URL(req.url()),h=req.headers();
     if(!hosts.includes(u.origin)||req.method()!=='GET'||/^\/(?:sign|auth)/.test(u.pathname)||
         (u.pathname==='/api/flock'&&(h['x-caw-view']!=='public'||'x-caw-context' in h))){
       row.unexpected++;return r.abort()
     }
     return r.continue()
   });
   const waitPage=async()=>{
     await p.locator('#gate[data-ready=true]').waitFor();
     await p.locator('#caw-intro').waitFor({state:'hidden'});
     assert.equal(await p.locator('meta[name=caw-version]').getAttribute('content'),stamp)
   }
   try{
    row.stage='opening';
    assert.equal((await p.goto(hosts[1-dest]+'/',{waitUntil:'domcontentloaded'})).status(),200);
    await waitPage();
    row.stage='preferences';
    await p.locator('#theme-toggle').click();
    await p.locator('.visions [data-preset=dream]').first().click();
    await p.waitForFunction(()=>document.documentElement.dataset.theme==='dream');
    await p.locator('#gate .choose-language').first().click();
    await p.locator('[data-pick="'+lang+'"]').first().click();
    await p.waitForFunction(l=>document.documentElement.lang===l,lang);
    row.stage='link';
    const sel='a[data-cross][href$="#'+goal+'"]',link=p.locator(dest?sel:'#seal '+sel).first();
    if(!dest)await p.locator('#seal summary').click();
    else for(let n=0;n<3&&!await link.isVisible();n++){
      const group=p.locator('details:not([open])').filter({has:p.locator(sel)}).first();
      if(!await group.count())break;
      await group.locator('summary').first().click();
    }
    await link.waitFor({state:'visible'});
    const guest=goal!=='journal'?null:p.waitForResponse(r=>new URL(r.url()).pathname==='/api/flock').catch(()=>null);
    const arrive=p.waitForURL(u=>u.origin===hosts[dest],{waitUntil:'domcontentloaded'});
    await link.click();
    await arrive;
    row.stage='landing';
    await waitPage();
    const url=new URL(p.url());
    row.theme=url.searchParams.get('theme')==='dream';
    row.language=await p.locator('html').getAttribute('lang')===lang;
    row.fragment=url.hash.startsWith('#'+goal);
    row.art=await p.locator('html').getAttribute('data-theme')==='dream';
    if(goal==='boards'){
       await p.locator('#boards #board-search').waitFor({state:'visible'});
       assert(await p.locator('#boards a[href^="#boards/"]').count()>2);
       assert.equal(await p.locator('#boards .commons').count(),0);
    }
    if(goal==='journal'){
       const response=await guest;assert(response);
       const body=await response.json(),h=response.headers();
       row.guest=body.signedIn===false&&body.me===null&&response.status()===200&&
         h['cache-control']?.includes('no-store')&&h['cache-control']?.includes('private')&&
         !!h['x-caw-request']&&h['x-caw-request']===response.request().headers()['x-caw-request']&&
         !('x-caw-context' in h);
       await p.locator('.commons .guest').first().waitFor({state:'attached'});
       assert.equal(await p.locator('.profile-editor,#ink,[data-act=export],[data-act=remove],a[href^="/signout-with-chatgpt"],[data-local-continue]').count(),0);
       assert.equal(row.guest,true);
    }
    row.stage='destination visible';
    await p.evaluate(()=>document.fonts.ready);
    const area=p.locator('#'+goal);
    await area.waitFor({state:'visible'});
    await p.waitForTimeout(730);
    row.visible=await area.evaluate(exposed);
    if(!dest){
      row.top=await p.evaluate(()=>({scroll:scrollY,menu:Math.round(document.querySelector('#gate').getBoundingClientRect().top)}));
      assert(row.top.scroll<=2&&row.top.menu>=-1);
    }
    if(!row.visible)row.diagnostic=await area.evaluate(n=>{
      const h=n.querySelector('h1,h2,h3,h4,[role=heading]')||n;
      const r=h.getBoundingClientRect(),top=document.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      return [h.localName,r.x,r.y,r.width,r.height,innerHeight,scrollY,top?.localName,top?.id,
       getComputedStyle(h).pointerEvents, getComputedStyle(h).opacity,getComputedStyle(h).color,
       getComputedStyle(h).webkitTextFillColor,h.querySelector('span')?.getAttribute('data-msg')]
    });
    assert(row.theme&&row.art&&row.fragment&&row.language&&row.visible);
    row.stage='back';
    await p.goBack({waitUntil:'domcontentloaded'});
    await waitPage();
    row.back=new URL(p.url()).origin===hosts[1-dest]&&await p.locator('html').getAttribute('lang')===lang;
    assert(row.back&&row.errors===0&&row.unexpected===0);
    row.stage='done';row.ok=true
   }catch(e){
     row.failure=e.name;
   }finally{
     await ctx.close();save();console.log(JSON.stringify(row))
   }
  }
 }
 }finally{await browser.close()}
}
result.complete=true;save();assert(result.checks.length>0&&result.checks.every(r=>r.ok));
