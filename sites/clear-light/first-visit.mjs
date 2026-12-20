// Read the actual guest landing with the ordinary HTTP cache enabled.
// No routing, storage import, login actions, account data collection or user profiles.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
const {chromium}=createRequire(import.meta.url)('playwright');
const [root,out]=process.argv.slice(2);
const {revision,edition,stamp}=JSON.parse(readFileSync(join(root,'release.json')));
assert(['Reading 16 · In Clear Light','Reading 16.1 · In Clear Light','Reading 16.2 · In Clear Light','Reading 16.3 · In Clear Light'].includes(edition));
assert(/^[0-9a-f]{40}$/.test(revision)&&stamp===edition+' · '+revision.slice(0,10)+' · '+(/^Reading 16\.[23] /.test(edition)?'2026-12-20':'2026-12-18'));
mkdirSync(out);
const site='https://cawmmunity.tech';
const entry=site+'/#journal/profile';
const who='.profile-editor,#ink,[data-act=export],[data-act=remove],a[href^="/signout-with-chatgpt"],a[data-msg="profile.edit"],[data-local-continue]';
const stats={source:revision,time:new Date().toISOString(),scope:'Live empty, temporary regular browser profiles. Normal HTTP cache. Read only. No provider login.',runs:[],complete:false};
const save=()=>writeFileSync(join(out,'checks.json'),JSON.stringify(stats,null,2)+'\n');
const seen=new Set();
async function check(channel){
  const ctx=await chromium.launchPersistentContext('',{channel,headless:true,viewport:{width:1280,height:800},
    reducedMotion:'reduce',acceptDownloads:false,locale:'en-US'});
  const data={channel,emptyStart:false,errors:0,unexpected:0,pages:[],passed:false};
  stats.runs.push(data);
  try{
    assert.equal((await ctx.cookies([site])).length,0);
    data.emptyStart=true;
    ctx.on('request',r=>{
      const u=new URL(r.url());
      if(u.origin===site&&(r.method()!=='GET'||/^\/(?:signin|signout|auth)/.test(u.pathname))) data.unexpected++;
    });
    const p=ctx.pages()[0]||await ctx.newPage();
    p.on('pageerror',()=>data.errors++);
    p.setDefaultTimeout(70000);
    for(const step of ['direct','reload','www']){
      const pending=p.waitForResponse(r=>{
        const u=new URL(r.url());
        return u.origin===site&&u.pathname==='/api/flock'&&r.request().method()==='GET';
      });
      const action=step==='reload'?p.reload({waitUntil:'domcontentloaded'}):
        p.goto(step==='www'?entry.replace('https://','https://www.'):entry,{waitUntil:'domcontentloaded'});
      const [resp,doc]=await Promise.all([pending,action]);
      assert([200,304].includes(doc.status()));
      assert.equal(p.url(),entry);
      assert.equal(await p.locator('meta[name=caw-version]').getAttribute('content'),stamp);
      const h=resp.headers(),asked=resp.request().headers(),cc=h['cache-control']||'';
      const nonce=h['x-caw-request'];
      const {signedIn,me}=await resp.json();
      const row={step,status:resp.status(),signInInvitation:false,personalControlsAbsent:false,
        visitor:signedIn===false&&me==null,publicOnly:asked['x-caw-view']==='public'&&!asked['x-caw-context']&&!h['x-caw-context'],
        fresh:!!nonce&&nonce===asked['x-caw-request']&&!seen.has(nonce),
        privateNoStore:cc.includes('private')&&cc.includes('no-store')};
      data.pages.push(row);save();
      assert(row.status===200&&row.visitor&&row.publicOnly&&row.fresh&&row.privateNoStore);
      seen.add(nonce);
      await p.locator('.commons .guest a[href^="/signin-with-chatgpt"]').first().waitFor({state:'visible'});
      await p.waitForTimeout(480);
      row.signInInvitation=await p.locator('.commons .guest a[href^="/signin-with-chatgpt"]').first().isVisible();
      row.personalControlsAbsent=await p.locator(who).count()===0;
      assert(row.signInInvitation&&row.personalControlsAbsent);
      assert.equal(data.unexpected+data.errors,0);
      if(step==='direct'&&await p.locator('.commons .note').count()===0)
        await p.screenshot({path:join(out,channel+'-guest.jpg'),quality:86,animations:'disabled'});
      save();
    }
    data.passed=true;
  }catch(e){
    data.failure=e.name;
    data.line=e.stack?.match(/first-visit[.]mjs:(\d+)/)?.[1]||'launch';
  }finally{
    save();await ctx.close();
    console.log(channel,data.passed,data.pages.length,data.failure||'',data.line||'');
  }
}
for(const channel of ['chrome','msedge'])await check(channel);
stats.complete=stats.runs.length===2&&seen.size===6&&stats.runs.every(d=>d.passed);
save();assert(stats.complete);
