// Verify only public reading. Never enter a name or sign in.
// Local mode uses disposable Workers bound to loopback. In public mode
// all requests other than GET/HEAD to the selected domain are blocked.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {version} from './build.mjs';
const [dir,out,mode='local',engine='chromium',only]=process.argv.slice(2);
assert(['local','languages','public','quick'].includes(mode));
assert(!only||['tech','codes'].includes(only));
assert(['chromium','firefox','webkit'].includes(engine));
const here=s=>fileURLToPath(new URL(s,import.meta.url));
const catalog=JSON.parse(readFileSync(here('tours.json')));
const siteVersion=mode==='public'&&/^[0-9a-f]{40}$/.test(dir)?version(dir):JSON.parse(readFileSync(join(dir,'build.json'))).after;
assert.match(siteVersion,/^Reading 17\.4\.20 · First Light · [a-f0-9]{10} · 2027-01-02$/);
const lib=createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright');
const b=await lib[engine].launch({headless:true,executablePath:process.env.CAW_BROWSER||undefined,
  ...(engine==='chromium'?{args:['--disable-background-networking','--no-first-run']}:{} )});
const screens=[[390,844,'en'],[1366,885,'en'],[820,1180,'ja'],[360,780,'ar']];
const local=mode!=='public';
const report={priority1:'Independent recovery on hold',siteVersion,engine,version:b.version(),mode,results:[]};
mkdirSync(out,{recursive:true});
const note=()=>writeFileSync(join(out,(only||'both')+'-'+mode+'-'+engine+'.json'),JSON.stringify(report,null,2)+'\n');
async function visit(key,url,[width,height,lang]){
  const tag=[key,width,lang].join('-');
  const row={key,width,height,lang,checks:[],writes:0,errors:[],pass:false};
  report.results.push(row);
  const touch=width<900;
  const ctx=await b.newContext({viewport:{width,height},acceptDownloads:false,
    hasTouch:touch,isMobile:touch&&engine!=='firefox',serviceWorkers:'block',reducedMotion:'reduce',locale:'en'});
  try{
    const p=await ctx.newPage();
    p.setDefaultTimeout(local?13000:30000);
    p.on('pageerror',e=>row.errors.push(e.name));
    const requests=[];
    await ctx.route('**/*',r=>{
      const q=r.request(),u=new URL(q.url());
      if(['data:','blob:'].includes(u.protocol))return r.continue();
      if(!['GET','HEAD'].includes(q.method())){row.writes++;return r.abort()}
      if(u.origin!==url||/^\/(auth|sign|callback)/i.test(u.pathname))return r.abort();
      requests.push(u.pathname);
      return r.continue();
    });
    const mark=async (name,target)=>{
      await p.evaluate(async()=>{await document.fonts.ready;await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))});
      if(target)await p.locator(target).evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
      if(mode!=='languages')await p.screenshot({path:join(out,tag+'-'+name+'.png'),animations:'disabled',caret:'hide'});
      const result=await p.evaluate(()=>[document.documentElement.scrollWidth-innerWidth,
        document.querySelector('meta[name=caw-version]')?.content]);
      assert.equal(result[0],0,tag+' overflow '+name);
      assert.equal(result[1],siteVersion);
      row.checks.push(name);
    };
    const go=async path=>{
      const arrival=await p.goto(url+path,{waitUntil:'domcontentloaded',timeout:60000});
      assert.equal(arrival.status(),200);
      assert.equal(new URL(p.url()).origin,url);
    };
    await go('/');
    await p.selectOption('#preferred',lang);
    await p.click('#first-language .coin-primary');
    await p.locator('#first-language').waitFor({state:'hidden'});
    await p.waitForFunction(l=>document.documentElement.lang===l,lang);
    const dev=key==='codes',expected=dev?[11,6,7]:[2,3,4];
    const panel=p.locator('#first-steps'),toggle=panel.locator('summary');
    const checkText=async l=>{
      await p.waitForFunction(([selector,expected])=>document.querySelector(selector)?.textContent===expected,
        ['#first-steps summary span',catalog[l][dev?1:0]]);
      assert.deepEqual(await panel.locator('li p').allTextContents(),expected.map(i=>catalog[l][i]));
      assert.equal(await panel.locator('.trail-limit').textContent(),catalog[l][8]);
    };
    await checkText(lang);
    assert.equal(await panel.getAttribute('open'),null);
    if(!touch){await toggle.focus();await p.keyboard.press('Enter')}else await toggle.tap();
    await panel.locator('li').first().waitFor({state:'visible'});
    await mark('steps','#first-steps');
    const checks=await panel.evaluate(el=>{
      const links=[...el.querySelectorAll('li a')];
      const split=[...el.querySelectorAll('li>bdi')].some(x=>{
        const range=document.createRange();range.selectNodeContents(x);
        const lines=[...range.getClientRects()].map(r=>Math.round(r.y));
        return new Set(lines).size!==1;
      });
      return {split,anchors:links.map(a=>a.getAttribute('href')),bounds:[...links,el.querySelector('summary')].every(a=>{
        const r=a.getBoundingClientRect();return r.width>=32&&r.height>=43&&r.left>=-1&&r.right<=innerWidth+1;
      }),clipped:[...el.querySelectorAll('li,p,summary')].filter(x=>x.scrollWidth>x.clientWidth+2).length};
    });
    assert.deepEqual(checks.anchors,dev?['technical.html#quickstart','technical.html#one-name','technical.html#verify']:
      ['#journal','#boards','#wallet']);
    assert(checks.bounds&&!checks.clipped&&!checks.split,JSON.stringify(checks));
    if(mode!=='languages'){
      if(dev){
        assert.equal(await p.locator('a[href="technical.html#quickstart"]').count(),5);
        assert.equal(await p.locator('a[data-msg="guide.start"].primary').getAttribute('href'),'technical.html#quickstart');
        assert.equal(await p.locator('.leaf-audit').first().getAttribute('href'),'technical.html#one-name');
        assert.equal(await p.locator('[data-sigil="journal"]').first().getAttribute('href'),'https://cawmmunity.tech/#journal');
      }
      const next=lang==='en'?'ja':'en';
      await p.locator('#gate .language-holder button').first().click();
      await p.locator('#language-options [data-pick="'+next+'"]').click();
      await checkText(next);
      await p.locator('#gate .language-holder button').first().click();
      await p.locator('#language-options [data-pick="'+lang+'"]').click();
      await checkText(lang);
      assert(await panel.evaluate(e=>e.open));
      row.checks.push('switch-back');
      if(dev){
        await panel.locator('li a').first().click();
        await p.waitForURL(url+'/technical.html#quickstart');
        await p.locator('.trail-lab').waitFor();
        await mark('start','#quickstart');
        assert((await p.locator('#quickstart').innerText()).includes('5,000 CAW'));
        assert((await p.locator('#quickstart').innerText()).includes('node server.mjs'));
        await p.locator('#quickstart a[href="#one-name"]').click();
        await mark('example','#one-name');
        assert((await p.locator('#one-name').innerText()).includes('END / FICTIONAL CHECK ONLY / ON HOLD'));
        assert((await p.locator('#one-name').innerText()).includes('45,900'));
        assert((await p.locator('#one-name').innerText()).includes('60d2b10dd7'));
        await p.locator('#quickstart a[href="#verify"]').click();
        await mark('sample','#verify');
        assert.equal(await p.locator('#packet').count(),1);
        const file=process.env.CAW_EXAMPLE_FILE;
        if(file&&local&&lang==='en'){
          const buffer=readFileSync(file);
          assert.equal(createHash('sha256').update(buffer).digest('hex'),'15410c7fa41b6e127c92ef4562f47ef1483f6670cdc63d9016fb78e78dc20ea0');
          const result=p.locator('#checker [role="status"],#checker output').first();
          const upload=async bytes=>p.locator('#packet').setInputFiles({name:'located.json',mimeType:'application/json',buffer:bytes});
          const was=await result.innerText();
          await upload(buffer);
          await p.waitForFunction(s=>document.querySelector('#checker [role=status],#checker output')?.innerText!==s,was);
          row.match=await result.innerText();
          await upload(Buffer.from('{}'));
          await p.waitForFunction(s=>document.querySelector('#checker [role=status],#checker output')?.innerText!==s,row.match);
          row.other=await result.innerText();
          assert.match(row.match,/^Match\. /);
          assert.match(row.other,/^Different file\. /);
        }
      }else{
        await panel.locator('li a').last().click();
        await p.waitForFunction(()=>location.hash==='#wallet'&&!!document.querySelector('dialog#trial[open]'));
        await p.locator('#trial-title').waitFor({state:'visible'});
        await p.keyboard.press('Escape');
        await p.waitForFunction(()=>location.hash!=='#wallet');
        row.checks.push('practice-open-close');
        await panel.locator('li a').nth(1).click();
        await p.waitForFunction(()=>location.hash==='#boards');
        await p.locator('#board-search').waitFor({state:'visible'});
        row.checks.push('boards');
        await p.goBack();
        await p.waitForFunction(()=>location.hash!=='#boards');
        if(!(await panel.evaluate(e=>e.open)))await toggle.click();
        await panel.locator('li a').first().click();
        await p.waitForFunction(()=>location.hash==='#journal');
        await p.locator('.commons .reading-column').first().waitFor({state:'visible'});
        row.checks.push('journal');
        await go('/reference.html');
        await mark('reader','#status');
        assert((await p.locator('main').innerText()).includes('Independent recovery is on hold'));
      }
    }
    if(mode!=='languages'){
      await go('/#first-steps');
      await p.waitForFunction(()=>document.getElementById('first-steps')?.open===true);
      await mark('direct','#first-steps');
      if(!dev){
        const launch=p.locator('a[data-caw-table-launch][href="#lantern"]').first();
        assert.equal(await launch.count(),1);
        // Inspect the existing control only. Never enter a game or post.
      }
    }
    assert(requests.includes('/tours.js')&&requests.includes('/tours.css'));
    assert.equal(row.writes,0);
    assert.deepEqual(row.errors,[]);
    row.pass=true;
    console.log(tag,row.checks.length,'ok');
  }catch(e){
    row.error=e.message.split('\n')[0].slice(0,175);
    const page=ctx.pages().at(-1);
    if(page)await page.screenshot({path:join(out,tag+'-failed.png')}).catch(()=>{});
    throw e;
  }finally{await ctx.close();note()}
}

async function check(key){
  let proc;
  try{
    let url='https://cawmmunity.'+key;
    if(local){
      proc=spawn(process.execPath,[here('../../../clear-light/preview.mjs'),resolve(dir),'0',key],{
        windowsHide:true,stdio:['ignore','pipe','inherit'],env:{...process.env,CAW_PACK_CDN:'0'}});
      const [addr]=await Promise.race([once(proc.stdout,'data'),once(proc,'exit').then(()=>{throw Error('preview stopped')})]);
      url=String(addr).trim();assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(url));
    }
    const run=mode==='languages'?Object.keys(catalog).map(k=>[320,740,k]):mode==='quick'?screens.slice(0,1):screens;
    for(const screen of run)await visit(key,url,screen);
  }finally{
    if(proc&&proc.exitCode===null&&!proc.signalCode){const done=once(proc,'exit');proc.kill();await done}
  }
}
try{for(const key of only?[only]:['codes','tech'])await check(key)}
finally{note();await b.close()}
