// Standalone browser reproduction. Only the published mode can leave loopback.
// The script neither signs in nor uses a real clipboard.
import assert from 'node:assert/strict';
import {exampleAmounts} from './insert.mjs';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';

const [pair,out,mode='local',engine='chromium',only]=process.argv.slice(2);
const local=mode!=='public';
assert(['public','local','languages','themes'].includes(mode));
assert(['webkit','firefox','chromium'].includes(engine));
assert(!only||['tech','codes'].includes(only));
const build=JSON.parse(readFileSync(join(pair,'build.json')));
const words=JSON.parse(readFileSync(new URL('words.json',import.meta.url)));
const amounts=exampleAmounts(words);
const library=createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright');
const browser=await library[engine].launch({headless:true,executablePath:process.env.CAW_BROWSER||undefined,
  ...(engine==='chromium'?{args:['--no-first-run','--disable-background-networking']}:{})});
mkdirSync(out,{recursive:true});
const record={engine,version:browser.version(),source:build.revision,mode,visits:[],entrances:[],writes:0};
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(record,null,2)+'\n');
const sample='Fictional draft 68417';
const q='#question-05';
async function visit(site,url,w,h,lang,theme,plain,full,firstVisit=false){
  const ctx=await browser.newContext({viewport:{width:w,height:h},reducedMotion:'reduce',
    acceptDownloads:false,deviceScaleFactor:1,locale:lang,serviceWorkers:'block',
    hasTouch:w<1024,isMobile:w<1024&&engine!=='firefox'});
  const p=await ctx.newPage();
  const errors=[];
  p.on('pageerror',e=>errors.push(e.name));
  if(local)await p.addInitScript(deny=>{
    Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{
      if(deny)throw Error('local refusal');
      window.fixtureCopy=text;
    }}});
  },w<600);
  p.setDefaultTimeout(local?15000:36000);
  await ctx.route('**/*',async r=>{
    const req=r.request(),v=new URL(req.url());
    if(['blob:','data:'].includes(v.protocol))return r.continue();
    if(!['GET','HEAD'].includes(req.method())){record.writes++;return r.abort()}
    if(v.origin!==url||/^\/(sign|auth)/.test(v.pathname))return r.abort();
    if(req.url().includes('68417')||JSON.stringify(req.headers()).includes('68417'))errors.push('text in request');
    return r.continue();
  });
  const tag=[site,w,lang,theme,plain].filter(Boolean).join('-');
  async function mark(label){
    await p.screenshot({path:join(out,tag+'-'+label+'.png'),animations:'disabled',caret:'hide'});
  }
  async function frame(label){
    const fit=await p.locator(q).evaluate(s=>{
      const r=s.getBoundingClientRect();
      const children=[...s.querySelectorAll('th,td,span,button,textarea,summary,h2,p,a,svg,label')];
      return {x:r.left,y:r.top,width:r.width,height:r.height,
        overflow:Math.max(s.scrollWidth-s.clientWidth,document.documentElement.scrollWidth-innerWidth),
        clipped:children.filter(x=>x.getBoundingClientRect().width>0).filter(x=>{
          const c=x.getBoundingClientRect();
          return c.left<r.left-2||c.right>r.right+2||(x.clientWidth>5&&x.scrollWidth>x.clientWidth+2&&x.tagName!=='TEXTAREA');
        }).map(x=>x.tagName+' '+x.className),
        dir:document.documentElement.dir,theme:document.documentElement.dataset.theme,
        plain:document.documentElement.dataset.reading||''};
    });
    if(fit.clipped.length||fit.overflow>1||fit.width<180)console.log(tag,label,fit);
    assert.equal(fit.clipped.length,0,tag);assert(fit.overflow<=1&&fit.width>=180,tag);
    return fit;
  }
  const focus=()=>p.locator(q).evaluate(s=>s.scrollIntoView({block:'center',behavior:'instant'}));
  const area=p.locator(q+' textarea'),copy=p.locator(q+' button'),summary=p.locator(q+' summary');

  const walk=p.locator('.fl-start');
  async function layout(){
    const info=await walk.evaluate((el,site)=>{
      const box=el.getBoundingClientRect(),heading=document.querySelector('#question-05');
      const first=site==='tech'?['.hero','#welcome','#project','#question-05','details.access-detail','#privacy']:
        ['.mast','#quickstart','#architecture','#evidence','#sources','#question-05','#words'];
      const rect=x=>x.getBoundingClientRect();
      const order=first.map(s=>document.querySelector('#main>'+s));
      const links=[...el.querySelectorAll('a')];
      const rows=[...el.querySelectorAll('.fl-choices>li')];
      const bounds=[...el.querySelectorAll('h2,h3,li,svg,p,a,button:not([hidden])')];
      const clipped=bounds.filter(x=>{
        const r=rect(x);return r.width&&(r.left<box.left-2||r.right>box.right+2||
          (x.clientWidth>5&&x.scrollWidth>x.clientWidth+2));
      }).map(x=>x.tagName+'.'+x.className);
      const behind=order.some((x,i)=>!x||!rect(x).width||i&&(
        !(order[i-1].compareDocumentPosition(x)&Node.DOCUMENT_POSITION_FOLLOWING)||
        rect(x).top<rect(order[i-1]).bottom-2));
      const narrow=links.filter(x=>rect(x).height<43||rect(x).width<22).map(x=>x.getAttribute('href'));
      const overlap=rows.some((x,i)=>rows.slice(i+1).some(y=>
        Math.min(rect(y).bottom,rect(x).bottom)>Math.max(rect(x).top,rect(y).top)+1&&
        Math.min(rect(y).right,rect(x).right)>Math.max(rect(x).left,rect(y).left)+1));
      return {behind,clipped,narrow,overlap,choices:rows.length,locale:document.documentElement.lang,
        mode:rows.length===3&&rect(rows[0]).top===rect(rows[1]).top?'across':'down',
        legend:!heading.closest('details')&&!!rect(heading).width,
        labels:[...el.querySelectorAll('[data-msg]')].every(x=>x.textContent.trim()),
        spacing:Math.round(rect(heading).top-box.top),targets:links.map(x=>new URL(x.href).hash)};
    },site);
    if(info.clipped.length||info.behind||info.narrow.length||info.overlap)console.log(tag,'home order',info);
    assert(!info.behind&&!info.overlap&&info.legend&&info.labels&&info.spacing>0,tag+' order');
    assert.equal(info.choices,3);assert.deepEqual(info.clipped,[]);assert.deepEqual(info.narrow,[]);
    assert(info.targets.includes(q));assert.equal(info.locale,lang);
    assert.equal(await walk.locator('[data-q5=title]').textContent(),words[lang].title);
    assert.equal(await p.locator(q+' [data-q5=context]').textContent(),words[lang].context);
    if(site==='tech')assert.equal(await walk.locator('[data-q5=practice]').textContent(),words[lang].practice);
    return info;
  }
  async function tryEntrance(info){
    // A fresh browser context starting at the ordinary home page.
    const seen=[];
    assert.equal(await p.evaluate(()=>location.hash),'');
    assert((await p.locator('.hero,.mast').first().boundingBox()).y<150);
    assert(await p.locator('#question-05').evaluate(e=>e.getBoundingClientRect().top>innerHeight*.6));
    assert.equal(await p.locator('dialog[open]').count(),0);
    await mark('home');
    const show=()=>walk.evaluate(el=>scrollBy({top:el.getBoundingClientRect().top-40,behavior:'instant'}));
    await show();await mark('start');
    const utility=p.locator('.availability');
    await utility.locator('summary').first().click();
    await utility.locator('.access-columns').waitFor();
    await utility.locator('summary').first().click();
    const tools=p.locator('#main > #shortcuts');
    await tools.locator('.trail button').first().waitFor();
    assert.equal(await tools.locator('button').count(),2);
    assert(await tools.evaluate(x=>x.scrollWidth<=x.clientWidth+1));
    await tools.locator('button').first().click();
    await p.locator('dialog.guide-sheet[open]').waitFor();
    await p.keyboard.press('Escape');await p.locator('dialog.guide-sheet').waitFor({state:'hidden'});
    assert(await p.locator('#reading-mode').evaluate(el=>getComputedStyle(el).appearance!=='none'));
    if(site==='tech'){
      const practice=walk.locator('a[href="#wallet"]');
      await practice.focus();await p.keyboard.press('Enter');
      await p.locator('#trial[open] #trial-title').waitFor();
      await p.keyboard.press('Escape');await p.locator('#trial').waitFor({state:'hidden'});
      await p.waitForFunction(()=>location.hash!=='#wallet');
      assert(await practice.evaluate(a=>a===document.activeElement));
      seen.push('wallet');
    }
    const choices=site==='tech'?['project','status','explore']:['architecture','verify','words','sources'];
    for(const id of choices){
      await walk.locator('a[href="#'+id+'"]').first().click();
      await p.waitForFunction(s=>location.hash==='#'+s&&document.getElementById(s).getBoundingClientRect().width>0,id);
      if(id==='words'||id==='explore')assert(await p.locator('#'+id).evaluate(x=>x.closest('details').open));
      seen.push(id);
    }
    if(local&&site==='tech'){
      for(const target of ['journal','boards','journal/general']){
        await walk.locator('a[href="#'+target+'"]').first().click();
        await p.locator('#main.reading #'+target.split('/')[0]+':visible h1').first().waitFor();
        await walk.waitFor({state:'hidden'});await p.locator(q).waitFor({state:'hidden'});
        assert.equal(await tools.count(),1);
        if(w===390&&target==='journal')assert(await tools.locator('a.door-wallet').isVisible());
        await p.goBack({waitUntil:'domcontentloaded'});await walk.waitFor();
        seen.push(target);
      }
    }
    const jump=walk.locator('a[href="#question-05"]');
    await jump.focus();await p.keyboard.press('Enter');
    await p.waitForFunction(()=>location.hash==='#question-05'&&document.getElementById('leaf-question').getBoundingClientRect().top>=0&&document.getElementById('leaf-question').getBoundingClientRect().bottom<innerHeight);
    assert.equal(await p.locator(q+' h2').textContent(),words[lang].title);
    await frame('jump');seen.push('question-05');
    if(local&&w===1366){
      // Reading mode changes must not pull someone back to an old fragment.
      const stayed=await p.evaluate(async()=>{
        window.scrollTo({top:0,behavior:'instant'});
        const select=document.getElementById('reading-mode');
        select.value='dark';select.dispatchEvent(new Event('change',{bubbles:true}));
        await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
        return scrollY<10;
      });
      assert(stayed,'keep the reader at the top');
    }
    assert.deepEqual(errors,[]);assert.equal(record.writes,0);
    record.entrances.push({tag,seen,mode:info.mode});save();console.log(tag,'first visit ok');
  }
  try{
    assert.equal((await ctx.cookies()).length,0);
    const res=await p.goto(url+(firstVisit&&theme==='vale'&&lang==='en'?'/':'/?theme='+theme+(firstVisit?'':'#question-05')),{waitUntil:'domcontentloaded',timeout:65000});
    assert.equal(res.status(),200);assert.equal(await p.locator('meta[name=caw-version]').getAttribute('content'),build.after);
    await p.selectOption('#preferred',lang);
    await p.click('#first-language .coin-primary');
    await p.locator('#first-language').waitFor({state:'hidden'});
    await p.waitForFunction(v=>document.documentElement.lang===v,lang);
    if(plain){
      await p.selectOption('#reading-mode',plain,{force:true});
      await p.waitForFunction(v=>document.documentElement.dataset.reading===v,plain);
    }
    await p.locator(q).waitFor();
    await p.evaluate(()=>document.fonts.ready.then(()=>true));
    // Several WebKit fonts can finish after the first layout.
    if(full)await p.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done(true)))));
    const start=await layout();
    if(firstVisit)return await tryEntrance(start);
    assert.equal(await p.locator(q+' h2').textContent(),words[lang].title);
    assert.equal(await summary.locator('[data-q5]').textContent(),words[lang].draft);
    assert.equal(await p.locator('[data-q5-news] a').getAttribute('href'),q);
    assert.deepEqual(await p.locator(q+' caption bdi,'+q+' td bdi').allTextContents(),amounts[lang]);
    assert((await p.locator(q+' [data-q5=ask]').textContent()).includes(amounts[lang][1]));
    assert.equal(await p.locator(q+' form').count(),0);
    if(full)await p.waitForFunction(()=>{
      const r=document.querySelector('#leaf-question').getBoundingClientRect();
      return r.top>0&&r.bottom<innerHeight;
    },null,{timeout:4500});
    const arrival=await p.locator(q+' h2').evaluate(el=>{const r=el.getBoundingClientRect();return r.top>0&&r.bottom<innerHeight});
    if(full)assert(arrival,'shared question should land on its heading');
    await focus();
    const view=await frame('layout');
    assert.equal(view.plain,plain);assert.equal(view.theme,theme);
    if(['ar','fa','ur','he'].includes(lang))assert.equal(view.dir,'rtl');
    if(full)await mark('card');
    await summary.focus();await p.keyboard.press('Enter');
    await area.waitFor();await area.fill('   ');assert(await copy.isDisabled());
    await area.fill(sample);assert(await copy.isEnabled());
    await frame('writing');
    assert.equal(await p.evaluate(t=>JSON.stringify([sessionStorage,localStorage]).includes(t),sample),false);
    await summary.click();await area.waitFor({state:'hidden'});
    await summary.click();assert.equal(await area.inputValue(),sample);
    if(full){
      await area.fill('');await p.locator(q+' details').evaluate(x=>x.scrollIntoView({block:'center',behavior:'instant'}));
      await mark('draft');await area.fill(sample);
    }
    if(local&&full){
      await copy.click();
      if(w<600){
        await p.getByText(words[lang].selected,{exact:true}).waitFor();
        assert.equal(await area.evaluate(e=>e.value.slice(e.selectionStart,e.selectionEnd)),sample);
      }else{
        await p.getByText(words[lang].copied,{exact:true}).waitFor();
        assert.equal(await p.evaluate(()=>window.fixtureCopy),sample);
      }
      const next=lang==='ja'?'en':'ja';
      await p.locator('#gate .language-holder button').first().click();
      await p.locator('#language-options [data-pick="'+next+'"]').click();
      await p.waitForFunction(s=>document.documentElement.lang===s,next);
      assert.equal(await p.locator(q+' h2').textContent(),words[next].title);
      assert.deepEqual(await p.locator(q+' caption bdi,'+q+' td bdi').allTextContents(),amounts[next]);
      assert.equal(await area.inputValue(),sample);
      await p.goto(url+'/decisions.html#q05',{waitUntil:'domcontentloaded'});
      await p.locator('#q05').waitFor();
      await p.goBack({waitUntil:'domcontentloaded'});
      const expectCleared=async()=>{
        await p.locator(q).waitFor();
        assert.equal(await area.count(),0);
        await summary.click();await area.waitFor();
        assert.equal(await area.inputValue(),'');assert(await copy.isDisabled());
        assert.equal(await p.evaluate(t=>JSON.stringify([sessionStorage,localStorage]).includes(t),sample),false);
      };
      await expectCleared();
      await area.fill(sample);
      await p.reload({waitUntil:'domcontentloaded'});
      await expectCleared();
      if(site==='tech'){
        await area.fill(sample);
        await p.locator('.hero a[href="#journal"]').first().click();
        await p.locator('.reader-tabs a[data-caw-table-launch]').first().waitFor();
        await p.goBack({waitUntil:'domcontentloaded'});
        await expectCleared();
      }
    }
    if(!local)await area.fill('');
    assert.deepEqual(errors,[]);assert.equal(record.writes,0);
    record.visits.push({tag,lang,view,full,arrival,start,copyFixture:local&&full,backTested:local&&full});save();
    console.log(tag,'ok');
  }catch(e){await mark('error').catch(()=>{});console.log(tag,'error',errors);throw e}
  finally{await ctx.close()}
}
const screens=[[1366,900,'en','vale',''],[390,844,'ja','king',''],[820,1180,'fa','ryoshi',''],[375,730,'es','punk','light']];
const themes=['vale','xubu','shiba','eileen','ryoshi','cipher','gilgamesh','king','enkidu','dream','hunter','punk','herring','arcade','rail','orbit','tide','roseglass','northlight'];
async function check(site){
  let worker;
  try{
    let url='https://cawmmunity.'+site;
    if(local){
      worker=spawn(process.execPath,['--import',new URL('../local-reader/fixture-files.mjs',import.meta.url).href,
        fileURLToPath(new URL('../../../clear-light/preview.mjs',import.meta.url)),resolve(pair),'0',site],
        {windowsHide:true,stdio:['ignore','pipe','inherit'],env:{...process.env,CAW_PACK_CDN:'0'}});
      const [s]=await Promise.race([once(worker.stdout,'data'),once(worker,'exit').then(()=>{throw Error('preview stopped')})]);
      url=String(s).trim();assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(url));
    }
    if(mode==='languages')for(const k of Object.keys(words))await visit(site,url,320,690,k,'herring','',false);
    else if(mode==='themes'){
      for(const [i,t] of themes.entries())await visit(site,url,i%2?1024:430,i%2?768:820,'en',t,'',false);
      for(const plain of ['light','dark'])await visit(site,url,667,375,'ar','vale',plain,false);
    }else for(const row of screens){
      await visit(site,url,...row,true);
      await visit(site,url,...row,true,true);
    }
  }finally{if(worker&&worker.exitCode===null&&!worker.signalCode){const done=once(worker,'exit');worker.kill();await done}}
}
try{for(const z of (only?[only]:['tech','codes']))await check(z)}
finally{save();await browser.close()}
