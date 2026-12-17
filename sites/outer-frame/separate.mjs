// Two separate installations on a single machine. The default empty
// userDataDir of launchPersistentContext creates a disposable regular
// browser profile. Never attach to a person's browsing profile.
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
const result={source:'One local machine, separate empty Chrome and Edge profiles, loopback fictional users. No third-party account or physical device test.',checks:[],browsers:{},ok:false};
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
    const ctx=await chromium.launchPersistentContext('',{channel,headless:true,locale:'en-US',viewport:{width:1280,height:920},
      reducedMotion:'reduce',serviceWorkers:'block',acceptDownloads:false});
    contexts.push(ctx);
    result.browsers[channel]=ctx.browser().version();
    await ctx.route('**/*',r=>new URL(r.request().url()).origin===host?r.continue():r.abort());
    const page=ctx.pages()[0]||await ctx.newPage();
    ctx.setDefaultTimeout(40000);
    ctx.setDefaultNavigationTimeout(65000);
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
  await p.goto(profile);
  await choose(p,'nightferry');
  const q=await fresh('msedge');
  await q.goto(profile);
  await guest(q);
  check('An independently launched regular profile is a guest during a Chrome sign-in',true);
  await choose(q,'willowink');
  await p.bringToFront();
  await author(p,'nightferry');
  await p.reload();
  await guest(p);
  check('A fresh document in the first regular profile is a guest even with a valid host sign-in',true);
  await choose(p,'nightferry');
  check('Independent profiles still have their own editor after a fresh read',true);
  const privateBrowser=await q.context().browser().newContext({locale:'en-US',serviceWorkers:'block',reducedMotion:'reduce'});
  contexts.push(privateBrowser);
  await privateBrowser.route('**/*',r=>new URL(r.request().url()).origin===host?r.continue():r.abort());
  const third=await privateBrowser.newPage();
  await third.goto(profile);
  await guest(third);
  check('Simultaneous private browsing sees the guest controls',true);
  await off(p);
  await p.goBack();
  await p.waitForURL(profile);
  if(await p.locator('.guest-return').count()) await p.locator('.guest-return').first().click();
  await guest(p);
  check('Back after sign-out cannot restore a member editor',true);
  await q.bringToFront();
  await author(q,'willowink');
  check('Chrome sign-out leaves the separate Edge reader signed in',true);
  await choose(p,'willowink');
  await q.bringToFront();
  await author(q,'willowink');
  check('The same fictional reader can deliberately sign in twice',true);
  await off(q);
  await p.bringToFront();
  await author(p,'willowink');
  check('Signing out in Edge revokes only its local session, even for that same reader',true);
  await q.goto(profile);
  await guest(q);
  await third.reload();
  await guest(third);
  check('Both Edge windows stay guests through refresh',true);
  await off(p);
  await p.goto(profile);
  await guest(p);
  check('Both independent regular profiles end in guest mode',true);
  check('No page errors',errors.length===0);
  result.ok=true;
  console.log('Separate regular browsers',result.checks.length,'PASS');
}finally{
  for(const ctx of contexts.reverse()) await ctx.close().catch(()=>{});
  if(fixture.exitCode===null)fixture.kill();
  writeFileSync(join(out,'separate.json'),JSON.stringify(result,null,2)+'\n');
}
