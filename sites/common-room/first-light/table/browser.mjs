// Public mode has no member path, no upload and no POST. Member tests work
// only against the loopback Worker with fictional profiles and in-memory DB.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
const [pair,folder,mode,engine='chromium',partner,scenario,...extra]=process.argv.slice(2);
const local=mode!=='public';
assert(['local','public','members','looks','langs','small'].includes(mode));
const supported=['chromium','firefox','webkit'];
assert(supported.includes(engine));
if(partner)assert(mode==='members'&&supported.includes(partner)&&partner!==engine,
  'second engine only for fictional members on loopback');
assert.equal(extra.length,0);
if(scenario!==undefined)assert(mode==='members'&&partner&&['exit-desktop','exit-phone'].includes(scenario));
const build=JSON.parse(readFileSync(join(pair,'build.json')));
const lib=createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright');
const browser=await lib[engine].launch({headless:true,executablePath:process.env.CAW_BROWSER||undefined,
  ...(engine==='chromium'?{args:['--no-first-run','--disable-background-networking']}:{})});
mkdirSync(folder,{recursive:true});
const run={mode,engine,browser:browser.version(),label:build.after,revision:build.revision,rows:[],writes:0};
const save=()=>writeFileSync(join(folder,'result.json'),JSON.stringify(run,null,2)+'\n');
const desk='#lantern-game',id=n=>'[data-lt="'+n+'"]';
const act=(p,name)=>p.locator(desk+' '+id(name)).click();
const path=f=>fileURLToPath(new URL(f,import.meta.url));
const mark=(p,file)=>p.screenshot({path:join(folder,file+'.png'),animations:'disabled',caret:'hide'});
let server,origin,second;
async function start(site){
  if(!local){origin='https://cawmmunity.'+site;return}
  server=spawn(process.execPath,['--import',new URL('../local-reader/fixture-files.mjs',import.meta.url).href,
      path('../../../clear-light/preview.mjs'),resolve(pair),'0',site],
    {windowsHide:true,stdio:['ignore','pipe','inherit'],env:{...process.env,CAW_PACK_CDN:'0'}});
  const [chunk]=await Promise.race([once(server.stdout,'data'),once(server,'exit').then(()=>{throw Error('Local server failed')})]);
  origin=String(chunk).trim();assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin));
}
async function stop(){
  if(server&&server.exitCode===null&&!server.signalCode){const stopped=once(server,'exit');server.kill();await stopped}
  server=null;
}
async function load(w,h,lang='en',theme='vale',member='',where='#journal'){
  assert(!member||(mode==='members'&&origin.startsWith('http://127.0.0.1:')));
  const other=!!second&&member==='willowink';
  const ctx=await (other?second:browser).newContext({viewport:{width:w,height:h},locale:lang,hasTouch:w<1000,
    serviceWorkers:'block',isMobile:w<1000&&(other?partner:engine)!=='firefox',deviceScaleFactor:1,acceptDownloads:false,reducedMotion:'reduce'});
  assert.equal((await ctx.cookies()).length,0);
  const p=await ctx.newPage();p.setDefaultTimeout(local?12000:34000);
  const bad=[];
  p.on('pageerror',e=>{bad.push(e.name);if(local)console.log('script',e.message.slice(0,120),e.stack?.split('\n').slice(1,3).map(x=>x.slice(0,125)))});
  await ctx.route('**/*',async r=>{
    const req=r.request(),url=new URL(req.url());
    if(['data:','blob:'].includes(url.protocol))return r.continue();
    if(url.origin!==origin)return r.abort();
    if(!member&&(/^\/(sign|auth)/.test(url.pathname)||!['GET','HEAD'].includes(req.method()))){
      bad.push('unexpected login or write');return r.abort();
    }
    if(req.method()==='POST'){
      assert(local&&member&&url.pathname==='/api/flock');
      assert.equal(req.postDataJSON().action,'lantern');run.writes++;
    }
    return r.continue();
  });
  const home=await p.goto(origin+'/'+(theme==='vale'?'':'?theme='+theme)+where,{waitUntil:'domcontentloaded',timeout:50000});
  assert.equal(home.status(),200);assert.equal(await p.locator('meta[name=caw-version]').getAttribute('content'),build.after);
  await p.selectOption('#preferred',lang);
  await p.click('#first-language .coin-primary');
  await p.locator('#first-language').waitFor({state:'hidden'});
  await p.waitForFunction(v=>document.documentElement.lang===v,lang);
  if(where==='#journal'){
    await p.locator('.door-bar[data-member=guest]').waitFor();
    if(member){
      await p.locator('.door-bar a[href^="/signin-with-chatgpt"]').click();
      await p.getByText(member,{exact:true}).click();
      await p.click('[data-local-continue]');
      await p.locator('.door-bar[data-member=member]').waitFor();
    }
  }
  return {p,bad,done:async()=>{await ctx.close();assert.deepEqual(bad,[])}};
}
async function open(p){
  const item=p.locator('.reader-tabs a[data-caw-table-launch]').first();
  await item.click();
  await p.locator(desk+'[data-screen=welcome]').waitFor();
}
async function fit(p,step){
  const m=await p.locator(desk).evaluate(d=>{
    const inside=[...d.querySelectorAll('.lt-card,.lt-back,.lt-seat-info,.lt-pot,.lt-stake,.lt-space')].filter(x=>x.getBoundingClientRect().width);
    const box=e=>e.getBoundingClientRect();
    let collisions=0;
    for(const a of inside)for(const b of inside){
      if(a===b||a.parentElement===b.parentElement||a.closest('.lt-fan')||b.closest('.lt-fan'))continue;
      const x=box(a),y=box(b);
      if(Math.min(x.right,y.right)-Math.max(x.left,y.left)>3&&Math.min(x.bottom,y.bottom)-Math.max(x.top,y.top)>3)collisions++;
    }
    return {overflow:d.scrollWidth-d.clientWidth,page:document.documentElement.scrollWidth-innerWidth,
      outside:box(d).right>innerWidth+1||box(d).left<0,collisions,
      art:!!d.querySelector('.lt-banner[src]')?.naturalWidth,plain:document.documentElement.dataset.reading||'',
      theme:document.documentElement.dataset.theme||'',lang:document.documentElement.lang};
  });
  if(m.overflow>1||m.page>1||m.outside||m.collisions)console.log(step,JSON.stringify(m));
  assert.equal(m.collisions,0,step+' overlap');
  assert.ok(m.overflow<=1&&m.page<=1&&!m.outside,step+' width');return m;
}
async function guest(w,h,lang,theme,tag=''){
  const target=await load(w,h,lang,theme);
  const p=target.p,key=tag||theme+'-'+w+'-'+lang;
  try{
    await open(p);
    await p.locator(desk+' .lt-banner[src]').evaluate(i=>i.decode());
    const entry=await fit(p,'lobby');
    assert.equal(entry.theme,theme);assert(entry.art);
    await mark(p,key+'-entry');
    await act(p,'solo');
    await p.locator(id('call')).waitFor();
    const t=await fit(p,'play');await mark(p,key+'-play');
    await act(p,'raise');await act(p,'cancel');
    await act(p,'call');
    for(let i=0;i<10;i++){
      await p.waitForFunction(()=>document.querySelector('.lt-board .lt-card,[data-lt=call]'));
      if(await p.locator('.lt-board .lt-card').count())break;
      await act(p,'call');
    }
    await p.locator('.lt-board .lt-card').first().waitFor();
    const flop=await fit(p,'flop');
    if(!await p.locator('.lt-chat').isVisible())await act(p,'chat');
    await p.locator('.lt-input').fill('Hello 🃏');
    await act(p,'send');
    await p.locator('.lt-log bdi').first().waitFor();
    await mark(p,key+'-chat');
    await act(p,'mute');assert.equal(await p.locator('.lt-log bdi').count(),0);
    await act(p,'mute');await act(p,'hide');
    await p.keyboard.press('Escape');await p.locator(desk).waitFor({state:'detached'});
    assert.ok(await p.locator('.reader-tabs a[data-caw-table-launch]').first().evaluate(e=>e===document.activeElement));
    await p.locator('#seal > summary').click();
    await p.locator('#seal a[data-caw-table-launch]').click();await p.locator(desk+'[open]').waitFor();
    await act(p,'together');
    assert.equal(await p.locator(desk+' [href^="/signin-with-chatgpt"]').count(),1);
    await act(p,'close');
    run.rows.push({w,h,lang,theme,entry,play:t,flop,access:['journal','seal'],member:false});save();
    console.log('guest',key,'ok');
  }finally{await target.done()}
}
async function members(){
  assert(local&&mode==='members');
  const a=await load(1380,940,'en','vale','nightferry'),b=await load(390,844,'ja','king','willowink');
  const x=a.p,y=b.p;
  try{
    await open(x);await act(x,'together');await act(x,'create');
    const code=await x.locator('.lt-token').innerText();
    await open(y);await act(y,'together');await y.locator('.lt-code').fill(code);await act(y,'join');
    for(const p of [x,y]){await p.locator(desk+'[data-screen=live]').waitFor();assert.equal(await p.locator('.lt-back').count(),2)}
    if(!await y.locator('.lt-chat').isVisible())await act(y,'chat');
    await y.locator('.lt-input').fill('よろしくお願いします');await act(y,'send');
    await x.locator('.lt-other .lt-text').first().waitFor();
    assert.equal(await x.locator('.lt-other .lt-text').first().textContent(),'よろしくお願いします');
    await act(x,'wave');await y.locator('.lt-other .lt-text').first().waitFor();
    assert.equal(await y.locator('.lt-other .lt-text').first().textContent(),'こんにちは');
    assert.equal((await fit(x,'English table with chat')).theme,'vale');
    assert.equal((await fit(y,'Japanese table with chat')).theme,'king');
    // Each client learns two cards about itself. Neither sees the other
    // pair, even after chat has carried messages each way.
    for(const p of [x,y]){
      assert.equal(await p.locator('.lt-back').count(),2);
      assert.equal(await p.locator('.lt-card').count(),2);
    }
    await mark(y,'paired-chat-mobile');await mark(x,'paired-chat-wide');
    await act(y,'mute');assert.equal(await y.locator('.lt-log bdi').count(),0);
    await act(y,'mute');
    await act(y,'hide');assert.equal(await y.locator('.lt-log bdi').count(),0);
    await act(y,'close');await y.locator(desk).waitFor({state:'detached'});
    await y.locator('.reader-tabs a[data-caw-table-launch]').click();
    await y.locator(desk+'[data-screen=live]').waitFor();
    assert.equal(await y.locator('.lt-back').count(),2);
    const steps=[];
    for(let i=0;i<8;i++){
      const p=await Promise.race([x,y].map(p=>p.locator(id('call')).waitFor().then(()=>p)));
      const previous=await p.locator('.lt-table').getAttribute('data-step');
      await act(p,'call');
      await p.waitForFunction(step=>!document.querySelector('[data-lt=call]')||
        document.querySelector('.lt-table')?.dataset.step!==step,previous);
      // The UI key for the fourth community card avoids the separate
      // 'your turn' label. Compare the actual poker streets.
      steps.push(previous==='fourth'?'turn':previous);
    }
    for(const p of [x,y]){
      await p.locator(id('next')).waitFor();
      assert.equal(await p.locator('.lt-card').count(),9);
      assert.equal(await p.locator('.lt-back').count(),0);
      await fit(p,'showdown');
    }
    assert.deepEqual(steps,['preflop','preflop','flop','flop','turn','turn','river','river']);
    const board=p=>p.locator('.lt-board .lt-card').allTextContents();
    const hands=p=>p.locator('.lt-card').allTextContents().then(cards=>cards.sort());
    assert.equal((await board(x)).length,5);
    assert.deepEqual(await board(x),await board(y));
    assert.deepEqual(await hands(x),await hands(y));
    await mark(y,'paired-showdown-mobile');await mark(x,'paired-showdown-wide');
    await act(x,'next');
    await y.waitForTimeout(4700);
    await act(y,'next');
    await x.locator('.lt-back').first().waitFor();
    await act(x,'leave');await act(x,'end');
    await y.locator(desk+'[data-screen=join]').waitFor();
    // Match without a code as well. No chat, role identifiers or scores may cross tables.
    await act(y,'find');await y.locator(desk+'[data-screen=waiting]').waitFor();
    await act(x,'together');await act(x,'find');
    for(const p of [x,y]){
      await p.locator(desk+'[data-screen=live]').waitFor();
      assert.equal(await p.locator('.lt-log bdi').count(),0);
      assert.equal(await p.locator('.lt-back').count(),2);
    }
    await act(x,'nice');
    await y.locator('.lt-badge',{hasText:'1'}).waitFor();
    await act(y,'chat');
    assert.equal(await y.locator('.lt-other .lt-text').first().textContent(),labels.ja.nice);
    await act(y,'hide');
    await act(y,'leave');await act(y,'end');
    await x.locator(desk+'[data-screen=join]').waitFor();
    run.rows.push({members:2,fictional:true,chatBothDirections:true,steps,showdown:true,secondHand:true,
      leave:true,reopen:true,separateChat:true,quickMatch:true,unread:true});save();
  }finally{await a.done();await b.done()}
}

async function sessionExit(phone){
  assert(local&&mode==='members'&&origin.startsWith('http://127.0.0.1:'));
  const a=await load(1380,940,'en','vale','nightferry'),b=await load(390,844,'ja','king','willowink');
  const [x,y]=phone?[b.p,a.p]:[a.p,b.p];
  const spoken='Evening by the fire 012',draft='Unsent at this seat 731';
  let publicOnly=false,afterLogout=0;
  x.on('request',r=>{if(publicOnly&&r.method()==='POST')afterLogout++});
  const expectGuest=async p=>{
    assert.ok(p.url().includes('#journal'),'Back must return to Journal');
    assert.equal(new URL(p.url()).origin,origin);
    await p.locator('.door-bar[data-member=guest]').waitFor();
    assert.equal(await p.locator(desk).count(),0);
    assert.equal(await p.locator('.door-bar[data-member=member]').count(),0);
    await open(p);
    await act(p,'together');
    await p.locator(desk+'[data-screen="join"] a[href^="/signin-with-chatgpt"]').first().waitFor();
    assert.equal(await p.locator('.lt-token,.lt-card,.lt-input,.lt-log,.lt-back').count(),0);
    assert.equal(await p.evaluate(([a,b])=>{
      const exposed=JSON.stringify([localStorage,sessionStorage,document.body.textContent]);
      return exposed.includes(a)||exposed.includes(b);
    },[spoken,draft]),false);
    await act(p,'close');await p.locator(desk).waitFor({state:'detached'});
  };
  try{
    await open(x);await act(x,'together');await act(x,'find');
    await x.locator(desk+'[data-screen=waiting]').waitFor();
    await open(y);await act(y,'together');await act(y,'find');
    for(const p of [x,y])await p.locator(desk+'[data-screen=live]').waitFor();
    await act(b.p,'chat');
    await x.locator('.lt-input').fill(spoken);await act(x,'send');
    await y.locator('.lt-other .lt-text').first().waitFor();
    assert.equal(await y.locator('.lt-other .lt-text').first().textContent(),spoken);
    await x.locator('.lt-input').fill(draft);
    assert.equal(await x.locator('.lt-input').inputValue(),draft);
    await act(x,'close');await x.locator(desk).waitFor({state:'detached'});
    await x.locator('.door-bar a[href^="/signout-with-chatgpt"]').first().click();
    await x.waitForURL(origin+'/');
    publicOnly=true;
    await x.goBack({waitUntil:'domcontentloaded'});
    await expectGuest(x);
    await x.reload({waitUntil:'domcontentloaded'});
    await expectGuest(x);
    assert.equal(afterLogout,0);
    assert.equal(await y.locator(desk+'[data-screen=live]').count(),1);
    await act(y,'close');await y.locator(desk).waitFor({state:'detached'});
    await y.locator('.reader-tabs a[data-caw-table-launch]').first().click();
    await y.locator(desk+'[data-screen=live]').waitFor();
    if(!phone)await act(y,'chat');
    assert.equal(await y.locator('.lt-other .lt-text').first().textContent(),spoken);
    assert.equal(await y.locator('.lt-input').inputValue(),'');
    await act(y,'leave');await act(y,'end');
    await y.locator(desk+'[data-screen=welcome]').waitFor();
    assert.equal(await y.locator('.lt-log,.lt-input,.lt-token').count(),0);
    run.rows.push({fictional:true,signedOut:phone?'phone':'desktop',backGuest:true,reloadGuest:true,chatDraftCleared:true,noMessageOnGuest:true,
      postsAfterExit:afterLogout,otherSeatReopened:true});save();
  }finally{await a.done();await b.done()}
}
const illustrated=["vale","xubu","shiba","eileen","ryoshi","cipher","gilgamesh","king","enkidu","dream","hunter","punk","herring","arcade","rail","orbit","tide","roseglass","northlight"];
const labels=JSON.parse(readFileSync(new URL('lang.json',import.meta.url)));
async function visual(w,h,lang,theme,plain=''){
  const r=await load(w,h,lang,theme);
  const {p}=r,where=[lang,theme,plain,w].filter(Boolean).join('-');
  try{
    if(plain){
      await p.selectOption('#reading-mode',plain,{force:true});
      await p.waitForFunction(v=>document.documentElement.dataset.reading===v,plain);
    }
    await open(p);
    assert.equal(await p.locator(desk+' h2').textContent(),labels[lang].title);
    assert.equal(await p.locator(desk+' .lt-foot').textContent(),labels[lang].note);
    if(!plain)await p.locator(desk+' .lt-banner[src]').evaluate(i=>i.decode());
    const lobby=await fit(p,where+' lobby');
    assert.equal(lobby.theme,theme);assert.equal(lobby.plain,plain);assert.equal(lobby.art,!plain);
    await act(p,'solo');
    await p.locator(id('call')).waitFor();
    const deal=await fit(p,where+' play');
    await act(p,'raise');await fit(p,where+' raise');await act(p,'cancel');
    if(!await p.locator('.lt-chat').isVisible())await act(p,'chat');
    await act(p,'wave');
    assert.equal(await p.locator('.lt-own .lt-text').textContent(),labels[lang].wave);
    assert.equal(await p.locator('.lt-other .lt-text').textContent(),labels[lang].cheers);
    const chat=await fit(p,where+' chat');
    await act(p,'hide');
    assert.equal(await p.locator('.lt-log bdi').count(),0);
    const dir=await p.locator(desk).evaluate(d=>getComputedStyle(d).direction);
    assert.equal(dir,['fa','he','ar','ur'].includes(lang)?'rtl':'ltr');
    await act(p,'raise');await act(p,'max');await act(p,'commit');
    await p.locator(id('next')).waitFor();
    const done=await fit(p,where+' result');
    if(plain||['ar','de','hi','th','fr','ko'].includes(lang)||mode==='small')await mark(p,where+'-finish');
    if(w<600&&mode==='small'){
      await p.setViewportSize({width:h,height:w});
      await fit(p,where+' landscape');
    }
    await act(p,'leave');await act(p,'stay');await act(p,'leave');await act(p,'end');
    await p.locator(desk+'[data-screen=welcome]').waitFor();
    run.rows.push({w,h,lang,theme,plain,dir,lobby,deal,chat,result:done});save();
    console.log('fit',where,'ok');
  }catch(e){await mark(p,where+'-failure');console.log('layout error',where);throw e}
  finally{await r.done()}
}
async function homepage(w,h,lang,theme){
  const r=await load(w,h,lang,theme,'','');
  const {p}=r;
  try{
    await p.locator('#seal > summary').click();
    await p.locator('#seal a[data-caw-table-launch]').click();
    await p.locator(desk+'[data-screen=welcome]').waitFor();
    await p.locator(desk+' .lt-banner[src]').evaluate(i=>i.decode());
    const entry=await fit(p,'homepage');
    assert.equal(await p.locator(desk+' h2').textContent(),labels[lang].title);
    assert.equal(entry.theme,theme);assert(entry.art);
    await mark(p,'home-'+w+'-'+lang);
    await act(p,'close');
    await p.locator(desk).waitFor({state:'detached'});
    assert.ok(await p.locator('#seal summary').first().evaluate(e=>e===document.activeElement));
    run.rows.push({site:'tech',section:'home',w,h,lang,entry});save();
  }finally{await r.done()}
}
async function matrix(){
  assert(local);
  if(mode==='looks'){
    for(const [i,theme]of illustrated.entries()){
      const [w,h]=[[390,844],[1400,780],[820,1180]][i%3];
      await visual(w,h,'en',theme);
    }
    for(const plain of ['light','dark'])for(const [w,h] of [[390,844],[1280,800]])await visual(w,h,'en','king',plain);
  }else if(mode==='langs'){
    for(const [i,k]of Object.keys(labels).entries())await visual(360,780,k,illustrated[i%illustrated.length]);
  }else{
    for(const [w,h,lang] of [[320,640,'en'],[320,568,'de'],[360,640,'fa'],[390,844,'ja'],[414,896,'el'],[768,1024,'ar'],[1024,768,'zh-Hant']])
      await visual(w,h,lang,'herring');
  }
}
try{
  await start('tech');
  if(mode==='members'){
    if(partner){
      second=await lib[partner].launch({headless:true,executablePath:process.env.CAW_SECOND_BROWSER||undefined,
        ...(partner==='chromium'?{args:['--no-first-run','--disable-background-networking']}:{})});
      run.partner=partner;run.partnerBrowser=second.version();
    }
    if(scenario)await sessionExit(scenario==='exit-phone');
    else await members();
  }
  else if(['looks','langs','small'].includes(mode))await matrix();
  else{
    for(const row of [[1366,900,'en','vale'],[390,844,'ja','king'],[820,1180,'fa','ryoshi'],[375,667,'es','punk']])await guest(...row);
    if(mode==='public'||mode==='local'){
      await homepage(390,844,'ja','xubu');
      await homepage(1366,900,'en','vale');
      await stop();await start('codes');
      for(const [w,h] of [[390,844],[1366,900]]){
        const r=await load(w,h,'en','vale','','#changes');
        await r.p.locator('[data-lantern-news]').waitFor({state:'attached'});
        assert.match(await r.p.locator('[data-lantern-news]').textContent(),/Table chat/);
        await r.p.locator('body').evaluate(()=>window.scrollTo(0,document.querySelector('#changes').offsetTop-95));
        await mark(r.p,'guide-'+w);await r.done();run.rows.push({site:'codes',w,h,label:build.after});save();
      }
    }
  }
  if(!local)assert.equal(run.writes,0);
}finally{save();await Promise.all([second?.close(),browser.close(),stop()])}
