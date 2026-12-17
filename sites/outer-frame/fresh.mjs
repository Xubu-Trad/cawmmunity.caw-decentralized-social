// A local regression for ordinary browser navigation. No visitor contents.
import {createRequire} from 'node:module';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdirSync,writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [root,out]=process.argv.slice(2);
assert(root&&out);
mkdirSync(out,{recursive:true});
const fixture=fork(fileURLToPath(new URL('./preview.mjs',import.meta.url)),[resolve(root),'0','tech'],{silent:true,windowsHide:true});
fixture.stderr.on('data',b=>process.stderr.write(b));
const contexts=[];
let browser;
const result={source:'One local machine, disposable browser contexts, loopback fictional users. No third-party account or physical device test.',checks:[],browsers:{},ok:false};
const errors=[];
const check=(note,condition)=>{assert(condition,note);result.checks.push(note);};
try{
  const host=await Promise.race([
    once(fixture.stdout,'data').then(([b])=>b.toString().trim()),
    once(fixture,'exit').then(()=>{throw Error('Local fixture stopped')})
  ]);
  assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(host));
  const profile=host+'/#journal/profile';
  const signout='a[href^="/signout-with-chatgpt"]', signin='.commons .guest a[href^="/signin-with-chatgpt"]';
  async function fresh(channel){
    browser=await chromium.launch({channel,headless:true,timeout:120000});
    const ctx=await browser.newContext({locale:'en-US',viewport:{width:1280,height:920},
      reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:false});
    contexts.push(ctx);
    result.browsers[channel]=ctx.browser().version();
    await ctx.route('**/*',r=>new URL(r.request().url()).origin===host?r.continue():r.abort());
    const page=ctx.pages()[0]||await ctx.newPage();
    ctx.setDefaultTimeout(90000);
    ctx.setDefaultNavigationTimeout(120000);
    ctx.on('weberror',e=>errors.push(e.error().name));
    return page;
  }
  async function guest(p){
    await p.locator(signin).first().waitFor();
    assert.equal(await p.locator(signout+', .profile-editor, #ink, [data-act=export], [data-act=delete], a[data-msg="profile.edit"]').count(),0);
  }
  async function author(p,name){
    await p.locator('#pen-name').waitFor();
    assert.equal(await p.locator('#pen-name').inputValue(),name);
    assert.ok(await p.locator(signout).count());
    assert.equal(await p.locator('html[data-caw-check]').count(),0);
  }
  async function choose(p,name) {
    await p.bringToFront();
    await guest(p);
    await p.locator(signin).first().click();
    await p.getByText(name,{exact:true}).click();
    await p.locator('[data-local-continue]').click();
    await author(p,name);
  }
  async function off(p){
    await p.bringToFront();
    await p.locator(signout).first().click();
    await p.waitForURL(host+'/');
  }
  const p=await fresh('chrome');
  const sibling=async c=>{
    const q=await c.newPage();
    await q.goto(profile);await guest(q);return q;
  };
  await p.goto(profile);
  await choose(p,'nightferry');
  const launch=p.context().waitForEvent('page');
  await p.evaluate(()=>{window.open(location.href,'_blank');});
  const copy=await launch;
  await copy.waitForURL(profile);
  await guest(copy);
  check('A child tab with an opener is a guest',await copy.evaluate(()=>!!window.opener));
  await copy.close();
  const second=await sibling(p.context());await second.close();
  check('Ordinary new tab is a guest',true);
  const independent=await browser.newContext({reducedMotion:'reduce',serviceWorkers:'block',viewport:{width:390,height:844},isMobile:true});
  contexts.push(independent);
  independent.setDefaultTimeout(90000);
  await independent.route('**/*',r=>new URL(r.request().url()).origin===host?r.continue():r.abort());
  const third=await sibling(independent);await third.close();
  check('Independent mobile context is a guest',true);
  await p.bringToFront();
  await p.reload();await guest(p);
  check('Reload is a guest',true);
  await choose(p,'nightferry');
  await off(p);await p.goto(profile);await guest(p);
  check('Deliberate sign-in and sign-out still work',true);
  check('No page errors',!errors.length);
  result.ok=true;console.log('Return checks PASS',result.checks.length);
}finally{
  for(const ctx of contexts.reverse()) await ctx.close().catch(()=>{});
  if(browser)await browser.close().catch(()=>{});
  if(fixture.exitCode===null)fixture.kill();
  writeFileSync(join(out,'fresh.json'),JSON.stringify(result,null,2)+'\n');
}
