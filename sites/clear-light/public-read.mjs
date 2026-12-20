// Read-only HTTPS observations. Empty browser contexts, no sign-in or write routes.
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const pw=createRequire(import.meta.url)('playwright');
const [root,out,...names]=process.argv.slice(2);
const guideOnly=names[0]==='--guide-only';
if(guideOnly)names.shift();
const domains=guideOnly?['codes']:['tech','codes'];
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
const record={revision,runs:[],complete:false,time:new Date().toISOString(),scope:'Empty browser contexts, GET only. Phone and tablet are viewport emulations.'};
mkdirSync(out);
const save=()=>writeFileSync(join(out,'checks.json'),JSON.stringify(record,null,2)+'\n');
const options={chrome:['chromium',1440,900],msedge:['chromium',1280,900],firefox:['firefox',1280,800],phone:['webkit',390,844],tablet:['webkit',820,1180],android:['chromium',412,915],ipadSize:['chromium',820,1180],iphoneSize:['chromium',390,844]};
async function test(browser,spec,n){
  const [engine,w,h]=options[spec],prefix=n+'-'+spec+'-'+w;
  const origin='https://cawmmunity.'+n+'/';
  const ctx=await browser.newContext({viewport:{width:w,height:h},locale:'en-US',hasTouch:w<1200,isMobile:w<1200,reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:false});
  assert.equal((await ctx.cookies()).length,0);
  const row={site:n,spec,engine,version:browser.version(),viewport:[w,h],url:origin,emptyStart:true,stages:[],frames:[],publicReads:[],errors:0,blockedWrites:0,passed:false};
  record.runs.push(row);
  const page=await ctx.newPage();
  page.setDefaultTimeout(65000);page.setDefaultNavigationTimeout(90000);
  page.on('pageerror',()=>row.errors++);
  await ctx.route('**/*',r=>{
    const req=r.request();
    if(req.method()==='GET'&&req.url().startsWith(origin)&&!/^\/(?:sign|auth)/.test(new URL(req.url()).pathname))return r.continue();
    if(req.method()!=='GET')row.blockedWrites++;
    return r.abort();
  });
  const stage=(id)=>{row.stages.push(id);save()};
  const click=sel=>{const t=page.locator(sel).first();return w<1200?t.tap():t.click()};
  const personal='.profile-editor,#ink,[data-act=export],[data-act=remove],a[href^="/signout-with-chatgpt"],a[data-msg="profile.edit"],[data-local-continue]';
  const shot=async id=>{
    await page.waitForTimeout(430);
    assert.equal(await page.locator('.commons .note,'+personal).count(),0);
    await page.screenshot({path:join(out,prefix+'-'+id+'.jpg'),quality:88,animations:'disabled',timeout:70000});
  };
  const inspect=async(key,lang)=>{
    await page.evaluate(()=>scrollTo(0,0));
    const view=await page.evaluate(measure,{width:w,key,lang});
    row.frames.push({theme:key,lang,...view});save();
    assert.deepEqual(view.issues,[]);
  };
  const edges=async()=>{
    const v=await page.evaluate(()=>{
      const d=document.documentElement,f=document.querySelector('#folio-frame'),b=f.getBoundingClientRect(),vv=visualViewport;
      return {scroll:Math.round(scrollY),offsets:[b.left-vv.offsetLeft,b.top-vv.offsetTop,vv.width+vv.offsetLeft-b.right,vv.height+vv.offsetTop-b.bottom].map(Math.round),
        fixed:f.parentElement===document.body&&getComputedStyle(f).position==='fixed'&&getComputedStyle(f).pointerEvents==='none',inBounds:d.scrollWidth<=d.clientWidth+1}
    });
    assert(v.fixed&&v.inBounds&&Math.min(...v.offsets)>=1&&Math.max(...v.offsets)<=9&&Math.max(...v.offsets)-Math.min(...v.offsets)<=1);
    return v;
  };
  const setLanguage=async k=>{
    await click('#gate .choose-language');await click('[data-pick="'+k+'"]');
    await page.waitForFunction(x=>document.documentElement.lang===x,k);
  };
  try{
    const response=await page.goto(origin,{waitUntil:'domcontentloaded'});
    row.http=response.status();
    assert.equal(row.http,200);assert.equal(page.url(),origin);
    row.stamp=await page.locator('meta[name=caw-version]').getAttribute('content');
    assert.equal(row.stamp,stamp);
    await page.locator('#gate[data-ready=true]').waitFor();
    await page.locator('#caw-intro').waitFor({state:'hidden'});
    await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(480);
    stage(edition);await inspect('vale','en');await shot('home');
    if(n==='tech'){
      for(const path of ['#journal/profile','#journal','#boards/feed']){
        const event=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/flock'&&r.request().method()==='GET',{timeout:70000});
        await page.evaluate(x=>location.hash=x,path);
        const rr=await event,cc=rr.headers()['cache-control']||'';
        const {signedIn,me}=await rr.json();
        const request=rr.request().headers(),response=rr.headers();
        const publicOnly=request['x-caw-view']==='public' && !request['x-caw-context'] && !response['x-caw-context'];
        const fresh=!!request['x-caw-request'] && request['x-caw-request']===response['x-caw-request'];
        assert(publicOnly&&fresh);
        const observation={page:path,status:rr.status(),publicOnly,fresh,signedOut:signedIn===false,noSelf:me==null,private:cc.includes('private')&&cc.includes('no-store'),display:[]};
        row.publicReads.push(observation);save();
        assert(observation.status===200&&observation.signedOut&&observation.noSelf&&observation.private);
        await page.locator('.commons .guest').first().waitFor({state:'attached'});
        await page.waitForTimeout(330);
        assert.equal(await page.locator(personal).count(),0);
        assert(await page.locator('.commons [href^="/signin-with-chatgpt"]').count()>0);
        if(path==='#journal/profile'&&!(await page.locator('.commons .note').count()))await shot('guest');
        observation.display.push(await edges());
        await page.evaluate(()=>scrollTo({top:440,behavior:'instant'}));
        await page.waitForTimeout(260);observation.display.push(await edges());stage(path);
      }
      await page.goto(origin,{waitUntil:'domcontentloaded'});
      await page.locator('#gate[data-ready=true]').waitFor();
      await page.locator('#caw-intro').waitFor({state:'hidden'});
      await page.evaluate(()=>document.fonts.ready);await page.waitForTimeout(480);
    }
    await click('#seal summary');await page.waitForFunction(()=>document.querySelector('#seal').open);
    await shot('explore');await page.keyboard.press('Escape');
    if(await page.locator('#seal[open]').count())await click('#seal summary');
    stage('Explore');
    for(const key of ['hunter','king','ryoshi']){
      await click('#theme-toggle');assert.equal(await page.locator('.visions [data-preset]').count(),12);
      await click('.visions [data-preset="'+key+'"]');
      await page.locator('.theme-picker[open]').waitFor({state:'detached'});
      await page.waitForFunction(id=>document.documentElement.dataset.theme===id,key);
      await inspect(key,'en');if(key!=='hunter')await shot(key);stage(key);
    }
    await setLanguage('ja');await inspect('ryoshi','ja');
    assert(await page.evaluate(()=>/[\u3040-\u30ff\u4e00-\u9fff]/.test(document.querySelector('#gate').innerText)));
    await shot('ja');stage('Japanese');
    assert(!row.errors&&!row.blockedWrites);
    row.passed=true;
  }catch(e){
    row.failure=e.name;row.at=e.stack?.match(/public-read.mjs:(\d+)/)?.[1];
    if(!row.at) row.at='launch';
  }finally{save();console.log(prefix,row.passed,row.stages.at(-1),row.publicReads.length,row.failure||'',row.at||'');await ctx.close()}
}
for(const spec of names){
  assert(Object.hasOwn(options,spec));
  const browser=await pw[options[spec][0]].launch({headless:true,timeout:90000,...(options[spec][0]==='chromium'?{channel:['chrome','msedge'].includes(spec)?spec:'chrome'}:{})});
  try{for(const n of domains)await test(browser,spec,n)}
  finally{await browser.close()}
}
record.complete=record.runs.length===domains.length*names.length&&record.runs.every(r=>r.passed);save();
assert(record.complete)
