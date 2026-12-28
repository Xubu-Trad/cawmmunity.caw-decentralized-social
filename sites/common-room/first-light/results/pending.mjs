// Reproduce the early assertion against a held, local GET. No account or external requests.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {journalRoutes} from '../wayfinding.mjs';

const [pair,engine='chromium']=process.argv.slice(2);
assert(pair&&['chromium','firefox','webkit'].includes(engine));
const build=JSON.parse(readFileSync(resolve(pair,'build.json')));
const worker=readFileSync(resolve(pair,'cawmmunity.tech/dist/server/index.js'));
assert.equal(createHash('sha256').update(worker).digest('hex'),build.builds.tech.worker);
const PW=createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright');
const help=JSON.parse(readFileSync(new URL('../picker-help.json',import.meta.url)));
const preview=resolve(import.meta.dirname,'../../../clear-light/preview.mjs');
const serve=spawn(process.execPath,[preview,resolve(pair),'0','tech'],{
  stdio:['ignore','pipe','inherit'],windowsHide:true
});
const stop=once(serve,'exit');
let browser;
const summary=[];
try{
  const [chunk]=await Promise.race([once(serve.stdout,'data'),stop.then(()=>{throw Error('server stopped')})]);
  const origin=String(chunk).trim();
  assert(/^http:\/\/127\.0\.0\.1:[1-9]\d+$/.test(origin));
  browser=await PW[engine].launch({headless:true,executablePath:process.env.CAW_BROWSER||undefined,
    ...(engine==='chromium'?{args:['--no-first-run','--disable-background-networking']}:{})});
  for(const [width,height,locale] of [[390,844,'en'],[820,1180,'ja'],[1440,900,'en']]){
    const ctx=await browser.newContext({viewport:{width,height},locale,serviceWorkers:'block'});
    const p=await ctx.newPage();
    p.setDefaultTimeout(15000);
    const guest=p.locator('.door-bar[data-member="guest"] a[href^="/signin-with-chatgpt"]');
    const privateControls=p.locator('[data-act=publish],[data-act=erase],a[href^="/signout-"]');
    let outside=0,writes=0,held=false,fail=false;
    const pending=Promise.withResolvers(),release=Promise.withResolvers();
    await ctx.route('**/*',async route=>{
      const req=route.request(),url=new URL(req.url());
      if(['data:','blob:'].includes(url.protocol))return route.continue();
      if(url.origin!==origin||/^\/(auth|sign)/.test(url.pathname)){outside++;return route.abort()}
      if(req.method()!=='GET'){writes++;return route.abort()}
      if(url.pathname==='/api/flock'){
        if(fail)return route.fulfill({status:503,contentType:'text/plain',body:'Unavailable'});
        if(held){held=false;pending.resolve();await release.promise}
      }
      return route.continue();
    });
    try{
      await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
      assert.equal(await p.locator('meta[name=caw-version]').getAttribute('content'),build.after);
      await p.locator('#preferred').selectOption(locale);
      await p.click('#first-language .coin-primary');
      await p.locator('#first-language').waitFor({state:'hidden'});
      if(await p.locator('#caw-intro[open]').count())await p.click('#skip-intro');
      await p.evaluate(()=>{location.hash='#journal'});
      await guest.waitFor();
      const checks={},run=()=>journalRoutes({p,room:async()=>{},name:'probe-'+width,local:false,checks,help:help[locale]});
      held=true;
      const navigating=run();
      try{
        await Promise.race([pending.promise,navigating.then(()=>{throw Error('no delayed GET')})]);
        const rail='.reader-tabs[data-access="nav.journal"] a[aria-current="page"][href="#journal/general"]';
        await p.locator(rail).waitFor();
        await p.locator('[role=status][data-msg="feed.loading"]').waitFor();
        await p.evaluate(async()=>{await document.fonts.ready;await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});
        assert.equal(await guest.count(),0);
        assert.equal(await privateControls.count(),0);
      }finally{release.resolve()}
      await navigating;
      assert.equal(checks.tabs.visits,7);
      assert.equal(await guest.count(),1);
      assert.equal(await privateControls.count(),0);
      // An actual offline response must fail the test. A completed render
      // missing the public sign-in link must fail independently of timing.
      fail=true;
      await assert.rejects(run(),e=>e.code==='ERR_ASSERTION'&&e.actual===0&&e.expected===1);
      await p.locator('.reader-note[role=alert]').waitFor();
      fail=false;
      await p.evaluate(()=>{location.hash='#journal'});
      await guest.waitFor();
      await guest.evaluate(el=>el.remove());
      await assert.rejects(run(),e=>e.code==='ERR_ASSERTION'&&e.actual===0&&e.expected===1);
      assert.deepEqual([outside,writes],[0,0]);
      summary.push({width,height,locale,heldGet:true,linksAtFirstPaint:0,linksAfterCompletion:1,
        routes:checks.tabs.visits,offlineRejected:true,missingLinkRejected:true,writes,outside});
    }finally{release.resolve();await ctx.close()}
  }
}finally{
  await browser?.close();
  if(serve.exitCode===null&&serve.signalCode===null)serve.kill();
  await stop;
}
console.log(JSON.stringify({revision:build.revision,engine,version:browser.version(),cases:summary}));
