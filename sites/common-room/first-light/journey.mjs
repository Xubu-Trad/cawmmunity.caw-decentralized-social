// Public mode is GET-only and never enters a provider. Local mode uses a
// loopback-only server, an in-memory SQLite database and fictional visitors.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';

const [version,pair,out,engine='chromium']=process.argv.slice(2);
assert(['local','codes','tech'].includes(version)&&pair&&out&&['chromium','firefox','webkit'].includes(engine));
const local=version==='local';
const here=import.meta.dirname;
const built=JSON.parse(readFileSync(join(pair,'build.json'),'utf8'));
const api=createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright');
const browser=await api[engine].launch({
  headless:true,executablePath:process.env.CAW_BROWSER || undefined,
  ...(engine==='chromium'?{args:['--no-first-run','--disable-background-networking']}:{})
});
const device=browser.version();
const result={mode:version,engine,device,stamp:built.after,revision:built.revision,rows:[]};
const sha=b=>createHash('sha256').update(b).digest('hex');
const captions=JSON.parse(readFileSync(join(here,'boards.json')));
const actions=JSON.parse(readFileSync(join(here,'labels.json')));
const all=Object.keys(captions);
const note=JSON.parse(readFileSync(join(here,'december27.json')));
const dims=[[390,844,'en'],[1440,900,'en'],[820,1180,'ja'],[360,780,'fa']];
const record=()=>writeFileSync(join(out,'browser.json'),JSON.stringify(result,null,2)+'\n');
const snap=async(page,name)=>{
  await page.evaluate(()=>document.fonts.ready);
  await page.screenshot({path:join(out,name+'.png'),animations:'disabled',timeout:25000});
};
const locate=async(page,selector)=>{
  const item=page.locator(selector).first();
  await item.waitFor({state:'visible'});
  await item.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
  await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done))));
};
async function launched(site,run){
  if(!local)return run('https://cawmmunity.'+site);
  const server=spawn(process.execPath,[join(here,'../../clear-light/preview.mjs'),resolve(pair),'0',site],
    {stdio:['ignore','pipe','inherit'],windowsHide:true});
  try{
    const [chunk]=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Preview stopped')})]);
    const url=String(chunk).trim();
    assert(/^http:\/\/127\.0\.0\.1:[1-9]\d+$/.test(url));
    return await run(url);
  }finally{
    if(server.exitCode===null && !server.signalCode){
      const stopped=once(server,'exit');
      server.kill();
      await stopped;
    }
  }
}
async function visit(origin,w,h,lang,allowLogin=false){
  assert(!allowLogin||local);
  const mobile=w<1024;
  const ctx=await browser.newContext({viewport:{width:w,height:h},deviceScaleFactor:1,locale:lang,
    isMobile:mobile&&engine!=='firefox',hasTouch:mobile,serviceWorkers:'block',reducedMotion:'reduce',acceptDownloads:false});
  assert.equal((await ctx.cookies()).length,0);
  const p=await ctx.newPage();
  p.setDefaultTimeout(local?12000:22000);
  p.setDefaultNavigationTimeout(42000);
  const failures=[],languages=[];
  let writes=0;
  p.on('pageerror',err=>failures.push('script '+err.name));
  await ctx.route('**/*',async r=>{
    const q=r.request(),url=new URL(q.url());
    if(['data:','blob:'].includes(url.protocol))return r.continue();
    if(url.origin!==origin || (!allowLogin && (/^\/(sign|auth)/.test(url.pathname)||q.method()!=='GET')) ||
       !['GET','POST'].includes(q.method())){
      failures.push('unexpected '+q.method());
      return r.abort();
    }
    if(q.method()==='POST')writes++;
    if(url.pathname.startsWith('/words-')){
      const h=await q.allHeaders();
      if(h.cookie||h.authorization||h.referer||url.search||url.hash) failures.push('choice privacy');
    }
    return r.continue();
  });
  p.on('response',r=>{
    const u=new URL(r.url());
    if(u.pathname.startsWith('/words-'))languages.push([u.pathname.slice(1),r.status()]);
  });
  await p.addInitScript(()=>{
    window.__testPolicy=[];
    document.addEventListener('securitypolicyviolation',e=>window.__testPolicy.push([e.effectiveDirective,e.blockedURI==='inline'?'inline':'source']));
  });
  return {p,ctx,failures,languages,writes:()=>writes};
}
async function choose(p,id){
  await p.locator('#gate .choose-language').first().click();
  await p.locator('#language-options [data-pick="'+id+'"]').click();
  await p.locator('#language-sheet').waitFor({state:'hidden'});
  await p.waitForFunction(id=>document.documentElement.lang===id,id);
  assert.equal(await p.evaluate(()=>localStorage.getItem('caw.language.v1')),id);
}
async function first(p,origin,hash,id){
  const res=await p.goto(origin+'/'+hash,{waitUntil:'domcontentloaded'});
  assert.equal(res.status(),200);
  assert.equal(await p.locator('meta[name="caw-version"]').getAttribute('content'),built.after);
  await p.locator('#preferred').waitFor();
  assert.equal(await p.locator('#preferred option').count(),29);
  await p.selectOption('#preferred',id);
  await p.click('#first-language .coin-primary');
  await p.locator('#first-language').waitFor({state:'hidden'});
  await p.waitForFunction(l=>document.documentElement.lang===l,id);
  assert.equal(await p.evaluate(()=>localStorage.getItem('caw.language.v1')),id);
  await p.locator('#folio-frame').waitFor({state:'attached'});
}
async function room(p){
  const over=await p.evaluate(()=>Math.max(0,document.documentElement.scrollWidth-innerWidth));
  assert(over<=1,'Page exceeded its viewport by '+over);
}

async function readOnly(site,origin,w,h,lang){
  const {ctx,p,failures,languages,writes}=await visit(origin,w,h,lang);
  const name=site+'-'+w+'-'+lang;
  const policy=[];
  const checks={site,w,h,lang};
  try{
    await first(p,origin,'',lang);
    if(await p.locator('#caw-intro[open]').count())await p.click('#skip-intro');
    await p.evaluate(()=>document.fonts.ready);
    await room(p);
    assert.equal(await p.locator('#quick-mode').count(),0);
    assert.equal(await p.locator('#reading-mode').count(),1);
    const a=p.locator('#shortcuts .door-wallet');
    await a.waitFor();
    assert.equal(await a.textContent(),await p.evaluate(()=>cawLanguage.message('r.sim')));
    assert.equal(await p.locator('#shortcuts .door-practice small').textContent(),await p.evaluate(()=>cawLanguage.message('r.fake')));
    const link=new URL(await a.evaluate(n=>n.href));
    assert.equal(link.hash,site==='tech'?'#wallet':'#explore');
    if(site==='codes')assert.equal(link.searchParams.get('practice'),'1');
    const entries=await p.evaluate(()=>performance.getEntriesByType('resource')
      .filter(e=>e.name.includes('/i18n.js')||e.name.includes('/words-')).map(e=>e.decodedBodySize));
    checks.languageFilesAtEntry=languages.length;
    checks.decodedAssets=entries;
    assert.equal(languages.length,lang==='en'?0:1);
    assert(languages.every(([file,code])=>code===200&&Object.hasOwn(built.builds[site].files,file)));
    if(lang!=='en')assert(await p.locator('#gate .translation-flag').first().isVisible());
    const links=await p.locator('.door-paths a').evaluateAll(rows=>rows.map(a=>a.getAttribute('href')));
    assert.deepEqual(links,['decisions.html#q01','https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/36013d476b06f4034c89247b177dc887d4b6a246/release/sepolia/review/acceptance.md#public-checklist']);
    assert.equal(await p.locator('#changes [data-msg="gate.recovery27"]').textContent(),note[lang][0]);
    assert.equal(await p.locator('#changes [data-msg="door.news"]').textContent(),actions[lang][11]);
    await locate(p,'#shortcuts');
    await snap(p,name+'-practice');
    await locate(p,'.door-paths');
    await snap(p,name+'-status');
    await p.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
    await choose(p,lang==='ja'?'en':'ja');
    await choose(p,lang);
    checks.picker=true;
    if(local&&w===390){
      for(const id of all){
        const ok=await p.evaluate(async id=>{
          const ui=window.cawLanguage;
          const changed=await ui.switchTo(id,true);
          const first=document.querySelector('[data-msg="door.news"]');
          return [changed,ui.language,document.documentElement.lang,document.documentElement.dir,
            first.textContent,ui.message('door.topic.feed'),
            document.documentElement.scrollWidth-innerWidth];
        },id);
        assert.deepEqual(ok.slice(0,6),[true,id,id,['ar','fa','ur','he'].includes(id)?'rtl':'ltr',actions[id][11],captions[id][0]]);
        assert(ok[6]<=1,id+' overflow');
      }
      checks.allLanguages=all.length;
      assert(await p.evaluate(id=>window.cawLanguage.switchTo(id,true),lang));
    }
    policy.push(...await p.evaluate(()=>window.__testPolicy));
    await p.reload({waitUntil:'domcontentloaded'});
    await p.waitForFunction(lang=>document.documentElement.lang===lang,lang);
    assert.equal(await p.locator('#preferred').count(),0);
    checks.reloaded=true;
    if(site==='tech'){
      await p.evaluate(()=>location.hash='#boards');
      await p.locator('#board-search').waitFor();
      await locate(p,'a[data-topic=feed]');
      await room(p);
      const links=p.locator('.reader-chapter a[data-topic]');
      assert.deepEqual(await links.locator('.door-topic small').allTextContents(),captions[lang]);
      assert.equal(await links.count(),29);
      await snap(p,name+'-boards');
      await p.fill('#board-search',captions[lang][0]);
      assert.equal(await p.locator('.reader-chapter a[data-topic]:visible').count(),1);
      await p.fill('#board-search','');
      checks.boards=29;
      await p.evaluate(()=>location.hash='#journal');
      await locate(p,'.door-bar[data-member="guest"]');
      await room(p);
      assert.equal(await p.locator('.door-bar a[href^="/signout-"], .commons [data-act=erase], .commons [data-act=publish]').count(),0);
      assert.equal(await p.locator('.door-bar a[href^="/signin-with-chatgpt"]').count(),1);
      assert.equal(await p.locator('.door-bar').first().getAttribute('data-member'),'guest');
      // Only fixture content may appear in saved captures of the Journal.
      if(local)await snap(p,name+'-account');
      const buttons=p.locator('.commons .door-react');
      if(await buttons.count()){
        await buttons.first().click();
        const panel=p.locator('.door-next:not([hidden])');
        await panel.waitFor();
        assert.equal(await panel.locator('a').count(),1);
        assert.equal(await panel.locator('div').textContent(),actions[lang][2]);
        if(local)await snap(p,name+'-react');
        await p.keyboard.press('Escape');
        assert.equal(await panel.count(),0);
        assert(await buttons.first().evaluate(el=>el===document.activeElement));
        checks.invite=true;
      }else if(local)assert.fail('Expected fixture posts');
      checks.guest=true;
    }
    policy.push(...await p.evaluate(()=>window.__testPolicy));
    checks.providerInline=policy.filter(([k,v])=>k==='script-src-elem'&&v==='inline').length;
    const unknown=policy.filter(([k,v])=>local||k!=='script-src-elem'||v!=='inline');
    assert.deepEqual(unknown,[]);
    assert.deepEqual(failures,[]);
    assert.equal(writes(),0);
    checks.writes=0;
    result.rows.push(checks);
    record();
    console.log('read',name,checks.allLanguages||lang,'provider inline reports',checks.providerInline);
  }catch(e){
    console.error(name,failures,languages.slice(-4),await p.evaluate(()=>window.__testPolicy).catch(()=>[]));
    if(local)await snap(p,name+'-failed').catch(()=>{});
    throw e;
  }finally{await ctx.close()}
}

// No real sign-in in any browser. The loopback fixture dispatches only its
// own invented profiles. No test reads, writes or accepts a user's cookies.
async function conversations(origin,w,h,lang){
  assert(local&&origin.startsWith('http://127.0.0.1:'));
  const one=await visit(origin,w,h,lang,true);
  const {p,ctx}=one;
  const two=await visit(origin,w,h,lang,true);
  const prefix='loopback-'+w+'-'+lang;
  const who='.door-bar[data-member="member"]';
  const guest='.door-bar[data-member="guest"]';
  const reaction=(id,action)=>'article[data-note="'+id+'"] button[data-act="'+action+'"]';
  const enter=async(target,identity)=>{
    const page=target.p;
    await page.getByText(identity,{exact:true}).click();
    await page.locator('[data-local-continue]').waitFor();
    assert.equal(target.writes(),0);
    await page.click('[data-local-continue]');
    await page.locator(who).waitFor();
    assert((await page.locator(who).textContent()).includes('@'+identity));
    assert.equal(target.writes(),0,'Never replay a reaction during login');
  };
  try{
    await first(p,origin,'#journal',lang);
    await p.locator(guest).waitFor();
    await p.locator('details.lf-sign summary').click();
    assert((await p.locator('.door-picker').textContent()).includes('chatgpt_account_missing'));
    await p.locator('details.lf-sign summary').click();
    await p.locator('[data-note="13"] .door-react').first().click();
    assert.equal(one.writes(),0);
    await p.locator('.door-next:not([hidden]) a').click();
    await enter(one,'nightferry');
    assert.equal(await p.locator(reaction(13,'like')).getAttribute('aria-pressed'),'false');
    assert.equal(await p.locator(reaction(4,'like')+','+reaction(4,'recaw')).count(),0);
    assert.equal(await p.locator('[data-note="4"] .ink-numbers').count(),1);
    const popup=await ctx.newPage();
    try{
      await popup.goto(origin+'/#journal',{waitUntil:'domcontentloaded'});
      await popup.locator(guest).waitFor();
      assert.equal(await popup.locator(who).count(),0,'New tab must not borrow the first one');
    }finally{await popup.close()}
    await p.bringToFront();
    await first(two.p,origin,'#journal/profile',lang);
    await two.p.locator(guest).waitFor();
    assert.equal(await two.p.locator('#pen-name,[data-act=export],[data-act=erase]').count(),0);
    assert.equal(await two.p.locator('.commons a[href^="/signin-"]').count(),1);
    await two.p.evaluate(()=>location.hash='#journal');
    await two.p.locator('[data-note="13"] .door-react').first().waitFor();
    await two.p.locator(guest).waitFor();
    assert.equal(await two.p.locator(who).count(),0);
    await two.p.locator('.door-bar a[href^="/signin-with-chatgpt"]').click();
    await enter(two,'paperlantern');
    await p.bringToFront();
    assert((await p.locator(who).textContent()).includes('@nightferry'));
    for(const action of ['like','recaw']){
      const control=reaction(13,action);
      for(const expected of ['true','false']){
        await p.locator(control).click();
        await p.locator(control+'[aria-pressed="'+expected+'"]').waitFor();
      }
    }
    assert.equal(one.writes(),4);
    assert.equal(two.writes(),0);
    await p.evaluate(()=>location.hash='#boards/workshop');
    await p.locator('article.note[data-note="8"]').waitFor();
    assert.equal(await p.locator('article.note[data-note="7"]').count(),0);
    const compose=async(body,media)=>{
      await p.locator('.lf-expand-desk').first().click();
      await p.locator('#ink').waitFor();
      await p.fill('#ink',body);
      assert.equal(await p.locator('.door-limit').textContent(),actions[lang][4]);
      const n=one.writes();
      if(media){
        const raw=await p.evaluate(()=>{
          const c=document.createElement('canvas');c.width=80;c.height=70;
          const f=c.getContext('2d');f.fillStyle='#283d52';f.fillRect(0,0,80,70);
          f.fillStyle='#bbefd5';f.fillRect(16,12,48,46);
          return c.toDataURL('image/png').split(',')[1];
        });
        await p.setInputFiles('#photo-files',{name:'two-colours.png',mimeType:'image/png',buffer:Buffer.from(raw,'base64')});
        await p.locator('.photo-draft img').first().waitFor();
        await p.locator('[data-caption]').first().fill('Mint on slate');
      }
      await p.keyboard.press('Escape');
      await p.locator('.lf-expand-desk').first().click();
      await p.locator('#ink').waitFor();
      assert.equal(await p.inputValue('#ink'),body);
      if(media)assert.equal(await p.locator('[data-caption]').first().inputValue(),'Mint on slate');
      assert.equal(one.writes(),n);
      await room(p);
      await snap(p,prefix+(media?'-compose':'-reply'));
      await p.locator('[data-act=publish]').click();
      const el=p.locator('article.note').filter({hasText:body}).first();
      await el.waitFor({state:'visible'});
      const id=await el.getAttribute('data-note');
      assert.equal(one.writes(),n+1);
      if(media)await el.locator('img[src^="/api/photo/"]').first().waitFor({state:'attached'});
      return id;
    };
    const posted=await compose('Field notes from the public Workshop '+w,true);
    await p.evaluate(id=>location.hash='#journal/post/'+id,posted);
    await p.locator('.live-heading [data-msg="feed.replies"],.live-heading [data-msg="lf.respond"]').first().waitFor({state:'attached'});
    const reply=await compose('A short reply in the same conversation '+w,false);
    assert.equal(await p.locator('article.note[data-note="'+reply+'"]').getAttribute('data-parent'),posted);
    await p.evaluate(()=>location.hash='#boards/messages');
    await p.locator('article.note[data-note="7"]').waitFor();
    assert.equal(await p.locator('article.note[data-note="'+posted+'"], article.note[data-note="'+reply+'"]').count(),0);
    await p.locator(who+' a[href^="/signout-"]').click();
    await p.waitForURL(origin+'/');
    await p.goto(origin+'/#journal',{waitUntil:'domcontentloaded'});
    await p.locator(guest).waitFor();
    await two.p.bringToFront();
    assert((await two.p.locator(who).textContent()).includes('@paperlantern'));
    await two.p.reload({waitUntil:'domcontentloaded'});
    await two.p.locator(guest).waitFor();
    assert.deepEqual([...one.failures,...two.failures],[]);
    const row={w,h,lang,profiles:2,extraTab:'guest',writes:one.writes(),loginReplay:0,ownReactions:0,
      draftKept:true,topicIsolation:true,photo:true,reply:true,otherBrowserUnchanged:true,refresh:'guest'};
    result.rows.push(row);record();console.log('two profiles',w,lang,'OK');
  }catch(e){
    console.error('Loopback interaction',w,lang,one.failures,two.failures,one.writes(),two.writes());
    await snap(p,prefix+'-failed').catch(()=>{});
    throw e;
  }finally{await ctx.close();await two.ctx.close()}
}

// Exercise actual browser integrity, cancellation and recovery on a local copy.
async function languageFailure(site,origin){
  assert(local&&origin.startsWith('http://127.0.0.1:'));
  const {ctx,p,failures,writes}=await visit(origin,390,844,'en');
  try{
    const pattern='**/words-ja-*.json';
    let count=0;
    await p.route(pattern,async route=>{
      count++;
      const real=await route.fetch();
      assert.equal(real.status(),200);
      // Valid JSON with the right length but the wrong digest must be refused.
      const bytes=Buffer.from(await real.body());
      const doc=JSON.parse(bytes);
      const pos=doc[1].findIndex(s=>s.includes('CAW'));
      assert(pos>=0);
      doc[1][pos]=doc[1][pos].replace('CAW','CAB');
      const changed=Buffer.from(JSON.stringify(doc)+'\n');
      assert.equal(changed.length,bytes.length);
      assert.notEqual(sha(changed),sha(bytes));
      return route.fulfill({response:real,body:changed});
    });
    await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
    await p.locator('#preferred').waitFor();
    await p.selectOption('#preferred','ja');
    await p.locator('#first-language .door-hint[role="alert"]').waitFor();
    assert.equal(await p.evaluate(()=>cawLanguage.language),'en');
    assert.equal(await p.evaluate(()=>localStorage.getItem('caw.language.v1')),null);
    await p.keyboard.press('Escape');
    await p.locator('#first-language').waitFor({state:'hidden'});
    assert.equal(count,1);
    assert.equal(await p.evaluate(()=>localStorage.getItem('caw.language.v1')),'en');
    await p.unroute(pattern);
    if(await p.locator('#caw-intro[open]').count())await p.click('#skip-intro');
    await choose(p,'ja');
    await p.route('**/words-fa-*.json',route=>route.abort('failed'));
    await p.locator('#gate .choose-language').first().click();
    await p.locator('[data-pick="fa"]').click();
    await p.locator('#language-sheet .door-hint[role="alert"]').waitFor();
    await p.keyboard.press('Escape');
    await p.locator('#language-sheet').waitFor({state:'hidden'});
    assert.equal(await p.evaluate(()=>cawLanguage.language),'ja');
    assert.equal(await p.evaluate(()=>localStorage.getItem('caw.language.v1')),'ja');
    assert.equal(writes(),0);
    assert.deepEqual(failures,[]);
    result.rows.push({site,refusedChangedTranslation:true,failedChoiceKeptLanguage:true,firstEscape:true,retry:true});
    record();
    console.log(site,'changed and missing translations refused, retry OK');
  }finally{await ctx.close()}
}
try{
  mkdirSync(out,{mode:0o700});
  for(const site of local?['codes','tech']:[version]){
    await launched(site,async origin=>{
      for(const [w,h,l] of dims)await readOnly(site,origin,w,h,l);
      if(local)await languageFailure(site,origin);
    });
  }
  if(local){
    for(const [w,h,lang] of [[390,844,'en'],[1440,900,'ja']]){
      await launched('tech',origin=>conversations(origin,w,h,lang));
    }
  }
}finally{
  await browser.close();
}
