// Compare three interruptions in the existing fictional Journal fixture.
// Run beside journey.mjs with: node sign-in-return.mjs PAIR chromium [390|1440]
// Never target a real domain or supply credentials, cookies or a user profile.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';

const [root, engine, only] = process.argv.slice(2);
assert(only===undefined || ['390','1440'].includes(only));
assert(root && !root.includes('://') && ['chromium','firefox','webkit'].includes(engine));
const pair = resolve(root);
const built = JSON.parse(readFileSync(join(pair, 'build.json')));
const worker = readFileSync(join(pair,'cawmmunity.tech/dist/server/index.js'));
assert.equal(createHash('sha256').update(worker).digest('hex'), built.builds.tech.worker);
const base = import.meta.dirname;
const server = spawn(process.execPath,[
  '--import', new URL('./local-reader/fixture-files.mjs', import.meta.url).href,
  join(base,'../../clear-light/preview.mjs'),pair,'0','tech'
],{windowsHide:true,stdio:['ignore','pipe','inherit'],env:{...process.env,CAW_PACK_CDN:'0'}});
let browser;
let stage = 'fixture';
const tests = [];
try {
  const [chunk] = await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('fixture unavailable')})]);
  const origin = String(chunk).trim();
  assert(/^http:\/\/127\.0\.0\.1:[1-9]\d+$/.test(origin));
  const api = createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT || 'playwright');
  browser = await api[engine].launch({
    headless:true,executablePath:process.env.CAW_BROWSER || undefined,
    ...(engine==='chromium'?{args:['--disable-background-networking','--no-first-run']}:{}),
  });
  for(const [width,height,lang] of [[1440,900,'ja'],[390,844,'en']]){
    if(only && Number(only)!==width)continue;
    for(const returning of [false,true]) for (const mode of ['before-choice','after-choice','lost-return']){
      const ctx = await browser.newContext({
        viewport:{width,height},locale:lang,serviceWorkers:'block',acceptDownloads:false,
        isMobile:width===390 && engine!=='firefox',hasTouch:width===390,reducedMotion:'reduce'
      });
      try{
        assert.equal((await ctx.cookies()).length,0);
        const page = await ctx.newPage();
        page.setDefaultTimeout(22000);
        let warmup=returning;
        let errors=0, blocked=0, personalReads=0, approvals=0, simulated=0, entries=0, writes=0;
        page.on('pageerror',()=>{errors++});
        const failure = {status:503,contentType:'text/html; charset=utf-8',
          headers:{'Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'"},
          body:'<!doctype html><h1>Simulated interruption</h1>'};
        await ctx.route('**/*', async route=>{
          const req=route.request(), u=new URL(req.url());
          if(['blob:','data:'].includes(u.protocol))return route.continue();
          if(u.origin!==origin){blocked++;return route.abort()}
          if(req.method()!=='GET'){writes++;return route.abort()}
          if(u.pathname==='/api/flock' && req.headers()['x-caw-view']!=='public'){
            personalReads++;
            if(!approvals){blocked++;return route.abort()}
          }
          if(warmup)return route.continue();
          if(req.isNavigationRequest() && u.pathname==='/signin-with-chatgpt'){
            const choice=u.searchParams.has('fixture');
            if(!choice)entries++;
            if(!simulated && ((!choice && mode==='before-choice') || (choice && mode==='after-choice'))){
              simulated++;
              return route.fulfill(failure);
            }
          }
          if(req.isNavigationRequest() && mode==='lost-return' && !simulated &&
            u.pathname==='/signin-with-chatgpt' && u.searchParams.has('fixture')){
            // The local chooser issues a 303. Change the fictional destination
            // before it redirects. A redirected hop may not run a route again.
            const intended=new URL(u.searchParams.get('return_to'),origin);
            assert.equal(intended.origin,origin);
            assert(intended.searchParams.has('journal-entry'));
            intended.searchParams.delete('journal-entry');
            u.searchParams.set('return_to',intended.href);
            simulated++;
            return route.continue({url:u.href});
          }
          return route.continue();
        });
        const guest = page.locator('.door-bar[data-member="guest"]').first();
        const member = page.locator('.door-bar[data-member="member"]').first();
        const signIn = ()=>guest.locator('a[href^="/signin-with-chatgpt"]').click();
        const choose = ()=>page.getByText('nightferry',{exact:true}).click();
        const consent = page.locator('[data-local-continue]');
        const checkGuest = async()=>{
          if(stage.includes('fresh entry'))assert.equal(simulated,1,'Expected actual simulated interruption');
          await guest.waitFor();
          assert.equal(await member.count(),0);
          assert.equal(await consent.count(),0);
          assert.equal(await page.locator('a[href^="/signout-"],[data-act="erase"],[data-act="export"]').count(),0);
        };
        stage=mode+' open '+width;
        const first=await page.goto(origin+'/#journal',{waitUntil:'domcontentloaded'});
        assert.equal(first.status(),200);
        assert.equal(await page.locator('meta[name="caw-version"]').getAttribute('content'),built.after);
        await page.selectOption('#preferred',lang);
        await page.click('#first-language .coin-primary');
        await checkGuest();
        if(returning){
          // A previous session in this browser. Leave the optional tab
          // refresh off. The fixture cookie remains after a normal reload.
          stage=mode+' prior session '+width;
          await signIn();
          await page.getByText('paperlantern',{exact:true}).click();
          await consent.waitFor();
          assert.equal(await page.locator('.journal-refresh-choice input').isChecked(),false);
          assert.equal(personalReads,0);
          approvals++;
          await consent.click();
          await member.waitFor();
          assert((await member.textContent()).includes('@paperlantern'));
          assert(personalReads>0);
          approvals=0;
          personalReads=0;
          await page.reload({waitUntil:'domcontentloaded'});
          await checkGuest();
          assert.equal(personalReads,0);
          assert((await ctx.cookies()).some(c=>c.name==='loopback_only'));
          warmup=false;
        }
        stage=mode+' failed entry '+width;
        await signIn();
        if(mode!=='before-choice')await choose();
        if(mode!=='lost-return'){
          await page.getByText('Simulated interruption').waitFor();
          stage=mode+' browser back '+width;
          await page.goBack({waitUntil:'domcontentloaded'});
        }
        if(mode!=='after-choice'){
          stage=mode+' fresh entry '+width;
          await checkGuest();
          await signIn();
        }
        stage=mode+' fresh choice '+width;
        await choose();
        await consent.waitFor();
        assert.equal(simulated,1);
        assert.equal(await member.count(),0);
        assert.equal(personalReads,0);
        assert(!new URL(page.url()).searchParams.has('journal-entry'));
        approvals++;
        await consent.click();
        stage=mode+' confirmed tab '+width;
        await member.waitFor();
        assert((await member.textContent()).includes('@nightferry'));
        assert(personalReads>0);
        stage=mode+' sign out '+width;
        await member.locator('a[href^="/signout-"]').click();
        await page.waitForURL(origin+'/');
        await page.goto(origin+'/#journal',{waitUntil:'domcontentloaded'});
        await checkGuest();
        assert.equal(blocked+errors+writes,0);
        assert.equal(entries,2);
        tests.push({mode,returning,width,height,lang,entries,simulated,approvals,personalReadsBeforeApproval:0,memberAfterApproval:true,guestAfterSignOut:true,blocked,errors,writes});
      }finally{await ctx.close()}
    }
  }
  assert.equal(tests.length,only?6:12);
  console.log(JSON.stringify({scope:'Fictional local accounts only. No provider, no physical device.',revision:built.revision,worker:built.builds.tech.worker,engine,version:browser.version(),tests}));
}catch(e){
  // Do not print a user directory, profile or navigation parameters.
  const reason = /crash/i.test(e.message)?'process stopped':
    /Errno 28|no space|disk full/i.test(e.message)?'no space':
    /cancel|interrupted|aborted/i.test(e.message)?'navigation interrupted':
    /closed|disconnect/i.test(e.message)?'browser closed':
    /timed? ?out/i.test(e.message)?'timeout':
    /connect/i.test(e.message)?'connection error':e.name;
  console.error('Fixture stopped at',stage,reason,'completed',tests.length,
    e.stack?.match(/sign-in-return.mjs:\d+:\d+/)?.[0] || '');
  process.exitCode=1;
}finally{
  if(browser)await browser.close();
  if(server.exitCode===null && !server.signalCode){
    const stopped=once(server,'exit');server.kill();await stopped;
  }
}
