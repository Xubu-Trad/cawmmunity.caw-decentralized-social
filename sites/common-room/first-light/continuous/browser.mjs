// Disposable local profiles only. Public mode blocks all writes and sign-in,
// and reviews a guest draft without sending the text to the website.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import assert from 'node:assert/strict';
import {version,tours} from './build.mjs';
const [input,out,mode='local',engine='chromium',only]=process.argv.slice(2);
assert(['local','quick','public','languages'].includes(mode));
assert(['chromium','firefox','webkit'].includes(engine));
assert(!only||['codes','tech'].includes(only));
const local=mode!=='public';
const expected=local?readFileSync(join(input,'cawmmunity.tech/public/index.html'),'utf8')
  .match(/<meta name="caw-version" content="([^"]+)"/)[1]:version(input);
assert.match(expected,/^Reading 17\.4\.21 · First Light · [a-f0-9]{10} · 2027-01-02$/);
const lib=createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright');
const b=await lib[engine].launch({headless:true,executablePath:process.env.CAW_BROWSER||undefined,
  ...(engine==='chromium'?{args:['--disable-background-networking','--no-first-run']}: {})});
const results=[],report={priority1:'Independent recovery on hold / not yet independently witnessed',version:expected,engine,
  browser:b.version(),mode,local,results};
mkdirSync(out,{recursive:true});
const labels=JSON.parse(readFileSync(new URL('words.json',import.meta.url)));
const screens=[[390,844,'en'],[1366,895,'en'],[820,1180,'ja'],[360,780,'ar']];
const routes=['#journal','#boards/workshop'];
const localScript=fileURLToPath(new URL('../../../clear-light/preview.mjs',import.meta.url));

async function visit(key,url,[width,height,lang]){
  const tag=[key,width,lang].join('-');
  const touch=width<900;
  const ctx=await b.newContext({viewport:{width,height},acceptDownloads:false,
    isMobile:touch&&engine!=='firefox',hasTouch:touch,serviceWorkers:'block',locale:'en',reducedMotion:'reduce'});
  const row={key,width,height,lang,errors:[],checks:[],posts:0,attempts:0,blocked:0,pass:false};
  results.push(row);
  const p=await ctx.newPage(),wire=[],dev=key==='codes';
  const one=s=>p.locator(s).first();
  const seen=(s)=>one(s).waitFor({state:'visible'});
  const hit=async loc=>touch?loc.tap():loc.click();
  const click=s=>hit(one(s));
  const check=s=>row.checks.push(s);
  let phase='first visit';
  p.setDefaultTimeout(local?14000:35000);
  p.on('pageerror',e=>row.errors.push(e.name));
  await ctx.route('**/*',async r=>{
    const req=r.request(),dest=new URL(req.url());
    if(['data:','blob:'].includes(dest.protocol))return r.continue();
    if(dest.origin!==url||(!local&&/^\/(auth|sign|callback)/i.test(dest.pathname)))return r.abort();
    if(!['GET','HEAD'].includes(req.method())){
      row.attempts++;
      if(!local||dest.hostname!=='127.0.0.1'||req.method()!=='POST'||dest.pathname!=='/api/flock'){
        row.blocked++;return r.abort();
      }
      const data=req.postDataJSON();
      if(data.action!=='publishThread'){row.blocked++;return r.abort()}
      wire.push(data);
    }
    return r.continue();
  });
  const snap=async(name,target,selector)=>{
    await p.evaluate(async()=>{await document.fonts.ready;await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)))});
    if(target)await one(target).evaluate(n=>n.scrollIntoView({behavior:'instant',block:'center'}));
    assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'page overflow '+name);
    assert.equal(await one('meta[name=caw-version]').getAttribute('content'),expected);
    if(mode!=='languages'){
      const path=join(out,tag+'-'+name+'.png');
      if(selector)await one(selector).screenshot({path,animations:'disabled',caret:'hide'});
      else await p.screenshot({path,animations:'disabled',caret:'hide'});
    }
    check(name);
  };
  const go=async path=>{
    const resp=await p.goto(url+path,{waitUntil:'domcontentloaded',timeout:60000});
    if(resp)assert.equal(resp.status(),200);
    assert.equal(new URL(p.url()).origin,url);
  };
  const checkFlow=async code=>{
    await p.waitForFunction(([selector,text])=>document.querySelector(selector)?.textContent===text,
      ['.fl-start .trail-purpose',tours[code][dev?13:12]]);
    const guide=p.locator('#first-steps');
    const texts=await guide.locator('li p').allTextContents(),r=tours[code];
    assert.deepEqual(texts,dev?[r[5]+' '+r[11],r[6],r[7]]:[r[2],r[3],r[10],r[4]]);
    assert.equal(await guide.locator('.trail-limit').textContent(),r[8]);
    assert.deepEqual(await guide.locator('li a').evaluateAll(items=>items.map(e=>e.getAttribute('href'))),
      dev?['technical.html#quickstart','technical.html#one-name','technical.html#verify']:['#journal','#boards','#wallet']);
    assert.equal(await guide.locator('li a').evaluateAll(links=>links.every(a=>{
      const rect=a.getBoundingClientRect();return rect.width>=32&&rect.height>=43&&rect.left>=-1&&rect.right<=innerWidth+1;
    })),true,'guide targets');
    assert.equal(await guide.evaluate(el=>[...el.querySelectorAll('li,p,summary')].every(e=>e.scrollWidth<=e.clientWidth+2)),true,'guide width');
  };
  const longText=(kind)=>{
    const intro=kind+' · '+width+'\n\n';
    const passage=lang==='ja'?'ここに書いた文章は、ひとつの投稿として読めます。区切りを変えても、書いた言葉はそのままです。':
      lang==='ar'?'تبدأ القصة بكلمة واحدة، ثم نكتب بقية الحكاية معًا. يستطيع القارئ متابعة النص في منشور واحد. ':
      'I came for the riddles. I stayed for the people who took the time to explain what they saw. ';
    if(lang==='en')return intro+passage+'\n\n'+
      'Last night someone asked how to tell who wrote a post when a name changes hands. I thought I knew the answer until we took a pencil and drew three columns. We wrote down who had the name when the post was written, who held it when the like came in, and who has it today.\n\n'+
      'Three different questions, three different answers. That little drawing did more for me than a page of instructions. If you’re just getting here, start with the example called “Who earns a like?” and see where you land. 🌙';
    const para=passage.repeat(Math.ceil(300/[...passage].length));
    return intro+para+'\n\n'+para+'\n👩🏾‍💻 — CAW 旅 · e\u0301';
  };
  async function review(guest,kind,parent=null){
    const pane=p.locator('dialog.lf-surface[open]');
    const field=pane.locator(guest?'#lf-draft':'#ink');
    const review=pane.locator('.parts-open'),approve=pane.locator('.parts-approve');
    const send=pane.locator('[data-act=publish]');
    const text=longText(kind);
    const initial=wire.length;
    await field.fill('文'.repeat(420));
    assert(!await review.isVisible());
    if(!guest)assert(await send.isEnabled()&&await send.isVisible());
    await field.fill('文'.repeat(421));
    assert.equal(await review.innerText(),labels[lang][0]);
    if(!guest)assert(!await send.isVisible());
    await field.fill('a'.repeat(5041));
    assert(!await review.isVisible());
    assert.equal(await field.getAttribute('aria-invalid'),'true');
    if(kind==='GuestJournal'){
      const story='きょうは、初めて投稿します。\n'+'朝の町とベンチ。'.repeat(44)+'\n\n'+
        'When you change the breaks, do the words stay together? '.repeat(11)+'👩🏾‍💻';
      await field.fill(story);
      await hit(review);
      await approve.waitFor();
      const parts=await pane.locator('.parts-card p').allTextContents();
      assert.equal(parts.length,3);
      assert(parts.every(part=>[...part].length<=420)&&parts.join('')===story);
      await hit(pane.locator('.parts-edit'));
      assert.equal(await field.inputValue(),story);
      check('three-part-round-trip');
    }
    await field.fill(text);
    await hit(review);
    await approve.waitFor();
    assert.equal(await approve.textContent(),labels[lang][guest?13:11]);
    const contents=()=>pane.locator('.parts-card p').allTextContents();
    const first=await contents();
    assert(first.length>=2&&first.every(t=>[...t].length<=420)&&first.join('')===text);
    const slider=pane.locator('.parts-break input:not([disabled])').first();
    assert(await slider.isVisible());
    const move=Number(await slider.inputValue())===0?'ArrowRight':'ArrowLeft';
    await slider.press(move);
    const adjusted=await contents();
    assert.notDeepEqual(adjusted,first);
    assert.equal(adjusted.join(''),text);
    await hit(pane.locator('.parts-reset'));
    assert.deepEqual(await contents(),first);
    await hit(pane.locator('.parts-edit'));
    assert.equal(await field.inputValue(),text);
    assert(!await approve.isVisible());
    await hit(review);await approve.waitFor();
    assert(await pane.evaluate(el=>[el,...el.querySelectorAll('.caw-parts,.parts-proof,.parts-card,.parts-break')].every(e=>e.scrollWidth<=e.clientWidth+2)),'review overflow');
    await snap(kind+'-review','.parts-break:not([hidden])',guest?'dialog.lf-surface[open]':undefined);
    await hit(approve);
    assert.equal(wire.length,initial);
    if(!guest)assert(await send.isVisible()&&await send.isEnabled());
    await field.fill(text+'!');
    if(!guest)assert(!await send.isVisible());
    assert.equal(await review.innerText(),labels[lang][0]);
    await field.fill(text);
    await hit(review);
    await slider.press(move);
    await hit(approve);
    assert.equal(wire.length,initial);
    assert.equal(await review.innerText(),labels[lang][6]);
    if(guest){
      assert.equal(await send.count(),0);
      await snap(kind+'-accepted','.parts-signal','dialog.lf-surface[open]');
      await p.keyboard.press('Escape');
      await pane.waitFor({state:'hidden'});
      check(kind+'-no-send');
      return;
    }
    assert(local&&new URL(url).hostname==='127.0.0.1');
    const response=p.waitForResponse(r=>r.request().method()==='POST');
    await hit(send);
    assert.equal((await response).status(),200);
    assert.equal(wire.length,initial+1);
    const msg=wire.at(-1);
    assert(msg.approved&&msg.action==='publishThread');
    assert.deepEqual(msg.parts,adjusted);
    assert(!('body' in msg)&&msg.parent===parent);
    assert.equal(msg.board,kind==='Journal'?'feed':'workshop');
    await pane.waitFor({state:'hidden'});
    const card=p.locator('.note.caw-long-post').filter({hasText:kind+' · '+width});
    await card.first().waitFor();
    assert.equal(await card.count(),1);
    await hit(card.locator('.ink-more'));
    assert.equal(await card.locator('.note-copy').textContent(),text);
    await snap(kind+'-read','.note.caw-long-post');
    row.posts++;
    return Number(await card.getAttribute('data-note'));
  }
  try{
    await go('/');
    await p.selectOption('#preferred',lang);
    await click('#first-language .coin-primary');
    await p.locator('#first-language').waitFor({state:'hidden'});
    await p.waitForFunction(l=>document.documentElement.lang===l,lang);
    const panel=p.locator('#first-steps'),toggle=panel.locator('summary');
    assert(!await panel.evaluate(e=>e.open));
    await snap('entrance','.fl-start');
    if(touch)await toggle.tap();else {await toggle.focus();await p.keyboard.press('Enter')}
    await panel.locator('li').first().waitFor({state:'visible'});
    await checkFlow(lang);
    await snap('steps','#first-steps');
    if(mode!=='languages'){
      phase='language switch';
      for(const code of [lang==='en'?'ja':'en',lang]){
        await click('#gate .language-holder button');
        await click('#language-options [data-pick="'+code+'"]');
        await checkFlow(code);
      }
      assert(await panel.evaluate(e=>e.open));
      check('language-switch');
      if(dev){
        phase='developer walkthrough';
        assert.equal(await one('.fl-choices li a').getAttribute('href'),'#question-05');
        assert.equal(await one('.leaf-audit').getAttribute('href'),'technical.html#one-name');
        assert((await one('.leaf-audit').textContent()).includes(tours[lang][9]+' (EN)'));
        await hit(panel.locator('li a').first());
        await p.waitForURL(url+'/technical.html#quickstart');
        await seen('.trail-lab');
        await snap('start','#quickstart');
        assert((await one('#quickstart').innerText()).includes('5,000 CAW'));
        await click('#quickstart a[href="#one-name"]');
        await snap('one-name','#one-name');
        assert((await one('#one-name').innerText()).includes('END / FICTIONAL CHECK ONLY / ON HOLD'));
        assert((await one('#one-name').innerText()).includes('45,900'));
        await click('#quickstart a[href="#verify"]');
        await seen('#packet');
        check('historical-files');
      }else{
        phase='guest';
        await hit(panel.locator('li a').last());
        await p.waitForFunction(()=>location.hash==='#wallet'&&!!document.querySelector('dialog#trial[open]'));
        await p.keyboard.press('Escape');
        await p.waitForFunction(()=>location.hash!=='#wallet');
        check('practice-close');
        const ready=await p.evaluate(async()=>{
          const answer=await fetch('/api/flock?presence=1&parts=1',{credentials:'omit',cache:'no-store'});
          return [answer.status,answer.headers.get('X-CAW-Parts'),await answer.json()];
        });
        assert.deepEqual(ready,[200,'420x12',{signedIn:false,viewer:0}]);
        check('server-capability');
        for(const [i,route] of routes.entries()){
          phase='guest '+route;
          await go('/'+route);
          await seen('.door-bar[data-member=guest]');
          await click('.lf-pen:visible');
          await review(true,i?'GuestBoard':'GuestJournal');
          await click('.lf-pen:visible');
          assert.equal(await p.locator('#lf-draft').inputValue(),longText(i?'GuestBoard':'GuestJournal'));
          await click('dialog[open] .lf-close');
          check('draft-kept');
        }
        if(local){
          assert.equal(new URL(url).hostname,'127.0.0.1');
          phase='local sign-in';
          await go('/#journal');
          await seen('.door-bar[data-member=guest]');
          const authLink=p.locator('.door-bar a[href^="/signin-with-chatgpt"]:visible').first();
          await hit(authLink);
          await p.waitForURL(url+'/signin-with-chatgpt?**');
          // Give each viewport a separate fictional writer in this in-memory database.
          const name=({390:'nightferry',1366:'willowink',820:'paperlantern',360:'reedflute'})[width];
          await p.getByRole('link',{name,exact:true}).click();
          await click('[data-local-continue]');
          await seen('.door-bar[data-member=member]');
          // Changing sections in the app stays in the current document.
          // A full reload deliberately closes this temporary tab's access.
          const routeWithin=async hash=>{
            await p.evaluate(target=>{if(location.hash!==target)location.hash=target},hash);
            await p.waitForFunction(target=>location.hash===target,hash);
            await seen('.door-bar[data-member=member]');
          };
          for(const [i,route] of routes.entries()){
            phase='fictional '+route;
            await routeWithin(route);
            await click('.lf-expand-desk:visible');
            const id=await review(false,i?'Board':'Journal');
            if(i===1){
              phase='long nested reply';
              await routeWithin('#journal/post/'+id);
              await seen('.reading-column > .note[data-note="'+id+'"]');
              assert(!await one('.reading-column > .note .note-copy').evaluate(el=>el.classList.contains('ink-fold')));
              await click('.lf-expand-desk:visible');
              await review(false,'Reply',id);
            }
          }
        }
        await go('/reference.html');
        assert((await one('main').innerText()).includes('Independent recovery is on hold'));
        check('reader');
      }
    }
    await go('/#first-steps');
    await p.waitForFunction(()=>document.getElementById('first-steps')?.open===true);
    assert.equal(row.blocked,0);
    assert.equal(row.attempts,row.posts);
    assert.deepEqual(row.errors,[]);
    row.pass=true;
    console.log(tag,row.checks.length,'ok');
  }catch(err){
    row.phase=phase;
    row.error=err.message.split('\n')[0].slice(0,120);
    console.error('failed',tag,phase,row.errors);
    if(local)await p.screenshot({path:join(out,tag+'-failed.png')}).catch(()=>{});
    throw err;
  }finally{
    await ctx.close();
    writeFileSync(join(out,(only||'pair')+'-'+mode+'-'+engine+'.json'),JSON.stringify(report,null,2)+'\n');
  }
}
try{
  for(const key of only?[only]:['codes','tech']){
    let proc;
    try{
      let url='https://cawmmunity.'+key;
      if(local){
        proc=spawn(process.execPath,[localScript,resolve(input),'0',key],{windowsHide:true,
          stdio:['ignore','pipe','inherit'],env:{...process.env,CAW_PACK_CDN:'0'}});
        const [addr]=await Promise.race([once(proc.stdout,'data'),once(proc,'exit').then(()=>{throw Error('preview stopped')})]);
        url=String(addr).trim();
        assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(url));
      }
      const sizes=mode==='languages'?Object.keys(tours).map(k=>[320,740,k]):mode==='quick'?screens.slice(0,1):screens;
      for(const size of sizes)await visit(key,url,size);
    }finally{
      if(proc&&proc.exitCode===null&&!proc.signalCode){const done=once(proc,'exit');proc.kill();await done}
    }
  }
}finally{await b.close()}
