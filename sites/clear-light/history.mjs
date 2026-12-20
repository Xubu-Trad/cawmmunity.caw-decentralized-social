// Real Back/Forward navigations and ordinary HTTP caches. No request
// routing, clock changes, cookie transfer or production identity access.
import {createRequire} from 'node:module';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [root,out]=process.argv.slice(2);
assert(root&&out);
mkdirSync(out,{recursive:false});
const stamp=JSON.parse(readFileSync(join(root,'release.json'))).stamp;
const fixture=fork(fileURLToPath(new URL('./preview.mjs',import.meta.url)),[resolve(root),'0','tech'],
  {silent:true,windowsHide:true});
fixture.stderr.on('data',b=>process.stderr.write(b));
const pages=[],errors=[];
const result={stamp,local:true,scope:'Fictional people. Two disposable desktop browser profiles, one machine. Browser request routing off.',browsers:[],checks:[],ok:false};
function check(test,condition){
  assert(condition,test);
  result.checks.push(test);
}
try{
  const host=await Promise.race([
    once(fixture.stdout,'data').then(([b])=>b.toString().trim()),
    once(fixture,'exit').then(()=>{throw Error('Local fixture stopped')})
  ]);
  assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(host));
  const profile=host+'/?theme=xubu#journal/profile';
  const outLink='a[href^="/signout-with-chatgpt"]',inLink='.commons a[href^="/signin-with-chatgpt"]';
  const protectedControls=outLink+', .profile-editor, #pen-name, #ink, [data-act=export], [data-act=delete], [data-act=erase], a[data-msg="profile.edit"]';
  async function open(channel,width,height){
    const ctx=await chromium.launchPersistentContext('',{
      channel,headless:true,locale:'en-US',viewport:{width,height},reducedMotion:'reduce',
      serviceWorkers:'block',acceptDownloads:false,
      ignoreDefaultArgs:['--disable-back-forward-cache'],
      args:['--disable-background-networking','--no-proxy-server','--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1']
    });
    pages.push(ctx);
    const row={channel,version:ctx.browser().version(),width,height,entry:0,guest:0,member:0,replies:0,privateNoStore:0,restored:0,reloaded:0};
    result.browsers.push(row);
    ctx.setDefaultTimeout(45000);
    ctx.on('weberror',()=>errors.push('runtime'));
    ctx.on('request',req=>{
      const url=new URL(req.url());
      if(!/^https?:$/.test(url.protocol))return;
      if(url.origin!==host){errors.push('external');return}
      if(url.pathname!=='/api/flock')return;
      if(req.method()!=='GET')errors.push('write');
      const view=req.headers()['x-caw-view'];
      row[view==='public'?'guest':view==='enter'?'entry':'member']++;
    });
    ctx.on('response',response=>{
      if(new URL(response.url()).pathname!=='/api/flock')return;
      row.replies++;
      const hdr=response.headers()['cache-control']||'';
      if(/\bprivate\b/i.test(hdr)&&/\bno-store\b/i.test(hdr))row.privateNoStore++;
      if(response.status()!==200)errors.push('status');
    });
    await ctx.addInitScript(()=>{
      window.wasRestored=false;
      addEventListener('pageshow',e=>{window.wasRestored=e.persisted});
    });
    const page=ctx.pages()[0]||await ctx.newPage();
    return {page,row,ctx};
  }
  async function guest(p){
    await p.locator(inLink).first().waitFor({state:'attached'});
    assert.equal(await p.locator(protectedControls+', [data-local-continue], [data-sign-in-retry]').count(),0);
    assert.equal(await p.locator('body').getByText('Draft held only in the other window',{exact:true}).count(),0);
  }
  async function author(p,who){
    await p.bringToFront();
    await p.waitForFunction(()=>!document.hidden&&!document.documentElement.hasAttribute('data-caw-check'));
    await p.locator('#pen-name').waitFor();
    assert.equal(await p.locator('#pen-name').inputValue(),who);
    assert.ok(await p.locator(outLink).count());
  }
  async function sign({page:p,row},who){
    await p.bringToFront();
    await guest(p);
    const before=row.entry;
    await p.locator(inLink).first().click();
    await p.getByText(who,{exact:true}).click();
    await p.locator('[data-local-continue]').waitFor();
    assert.equal(row.entry,before);
    assert.equal(await p.locator(protectedControls).count(),0);
    await p.locator('[data-local-continue]').click();
    await author(p,who);
    assert.equal(row.entry,before+1);
    const hasFixture=(await p.context().cookies(host)).some(c=>c.name==='loopback_only'&&c.httpOnly);
    assert(hasFixture);
  }
  async function history(reader){
    const {page:p,row}=reader;
    await p.bringToFront();
    await p.locator('#bio').fill('Draft held only in the other window');
    await p.evaluate((selectors)=>{
      // Observe the real departure after the reader's own handlers. Only
      // flags cross the navigation, never input values or account details.
      sessionStorage.removeItem('departure-check');
      addEventListener('pagehide',e=>{
        const flags={trusted:e.isTrusted,retentionAttempt:e.persisted,
          controls:Boolean(document.querySelector(selectors)),
          draft:[...document.querySelectorAll('textarea,input')].some(x=>x.value==='Draft held only in the other window')};
        sessionStorage.setItem('departure-check',JSON.stringify(flags));
      },{once:true});
    },protectedControls+', [data-local-continue], [data-sign-in-retry]');
    await p.goto(host+'/?theme=vale');
    await p.waitForURL(host+'/?theme=vale');
    row.leaving=await p.evaluate(()=>{
      const value=sessionStorage.getItem('departure-check');
      sessionStorage.removeItem('departure-check');
      return value===null?null:JSON.parse(value);
    });
    check(row.channel+' clears account fields before the browser leaves',
      row.leaving?.trusted===true && !row.leaving.controls && !row.leaving.draft);
    const entries=row.entry,personal=row.member;
    await p.goBack({waitUntil:'commit'});
    await p.waitForURL(profile,{waitUntil:'commit'});
    await guest(p);
    row[await p.evaluate(()=>window.wasRestored===true)?'restored':'reloaded']++;
    assert.equal(row.entry,entries);
    assert.equal(row.member,personal);
    check(row.channel+' Back closes editors and makes no new account read',true);
    await p.goForward({waitUntil:'commit'});
    await p.waitForURL(host+'/?theme=vale',{waitUntil:'commit'});
    await p.goBack({waitUntil:'commit'});
    await p.waitForURL(profile,{waitUntil:'commit'});
    await guest(p);
    row[await p.evaluate(()=>window.wasRestored===true)?'restored':'reloaded']++;
    assert.equal(row.entry,entries);
    assert.equal(row.member,personal);
    check(row.channel+' repeated Back stays public with the provider still present',
      (await p.context().cookies(host)).some(c=>c.name==='loopback_only'));
  }
  async function closeAccount({page:p,ctx}){
    await p.bringToFront();
    await p.locator(outLink).first().click();
    await p.waitForURL(host+'/');
    assert(!(await ctx.cookies(host)).some(c=>c.name==='loopback_only'));
    await p.goto(profile);
    await guest(p);
  }
  const a=await open('chrome',390,844);
  await a.page.goto(profile);
  await sign(a,'nightferry');
  const b=await open('msedge',1366,900);
  await b.page.goto(a.page.url());
  await guest(b.page);
  check('Fresh second browser reads only the public view',b.row.guest>0&&b.row.entry+b.row.member===0);
  await sign(b,'willowink');
  await author(a.page,'nightferry');
  await author(b.page,'willowink');
  check('Two unrelated people can use the same public address with their own accounts',a.page.url()===b.page.url());
  await history(b);
  await author(a.page,'nightferry');
  await sign(b,'nightferry');
  await a.page.reload();
  await guest(a.page);
  await author(b.page,'nightferry');
  check('Reloading the first window does not automatically enter the second account',a.row.entry===1&&b.row.entry===2);
  await sign(a,'nightferry');
  await history(a);
  await sign(a,'nightferry');
  await closeAccount(b);
  await author(a.page,'nightferry');
  check('Signing out in the second browser leaves the separately confirmed first window intact',true);
  await closeAccount(a);
  for(const {row,page:p} of [a,b]){
    check(row.channel+' has no draft in form values after sign-out',
      await p.evaluate(()=>[...document.querySelectorAll('textarea,input')].every(el=>el.value!=='Draft held only in the other window')));
    check(row.channel+' received only private no-store API responses',row.replies>0&&row.replies===row.privateNoStore);
  }
  check('No external requests, writes or page errors',errors.length===0);
  result.ok=true;
  console.log('Real history PASS',result.checks.length,result.browsers.map(r=>[r.channel,r.restored,r.reloaded,r.replies]));
}finally{
  for(const ctx of pages.reverse()) await ctx.close().catch(()=>{});
  if(fixture.exitCode===null)fixture.kill();
  writeFileSync(join(out,'history.json'),JSON.stringify(result,null,2)+'\n');
}
