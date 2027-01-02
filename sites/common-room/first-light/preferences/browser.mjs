// Node 24 and Playwright. Only a disposable local preview is accepted. The
// generated worker is served on loopback, with no real identity, key or post.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {once} from 'node:events';
import {spawn} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve,join} from 'node:path';
import {source} from './tools.mjs';
const [pair,out,engine,...rest]=process.argv.slice(2);
const build=JSON.parse(readFileSync(join(pair,'build.json')));
assert(build.previewOnly&&/Local alpha preview$/.test(build.after)&&!rest.length);
assert(['firefox','webkit','chromium'].includes(engine));
mkdirSync(out,{recursive:false});
const playwright=createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright');
const browser=await playwright[engine].launch({executablePath:process.env.CAW_BROWSER||undefined,
  headless:true,...(engine==='chromium'?{args:['--disable-background-networking','--no-first-run']}: {})});
const labels=JSON.parse(source('labels.json'));
const evidence={engine,version:browser.version(),source:build.revision,
  localOnly:true,captures:engine!=='webkit',independentCustody:false,gate:'Priority 1 on hold / not yet independently witnessed',visits:[]};
const save=()=>writeFileSync(join(out,'results.json'),JSON.stringify(evidence,null,2)+'\n');
const note=id=>'article.note[data-note="'+id+'"]';
const guest='.door-bar[data-member="guest"]';
const card='.coin-tour';
const post='ログインについて\n\n認証後、ログアウトされます。\n\n皆さんも同じですか？';
const comparable='About signing in\n\nAfter authentication, I get signed out.\n\nIs everyone else having the same experience?';
const foot='https://example.invalid/river @willowink #Glass';
const fresh='水の音が聞こえます。石の橋を渡って小さな庭に着きました。';

async function exercise(origin,locale,width,height,kind){
  const tag=locale+'-'+width+'-'+kind;
  const context=await browser.newContext({viewport:{width,height},hasTouch:width<1024,
    isMobile:width<1024&&engine!=='firefox',locale,reducedMotion:'reduce',serviceWorkers:'block',
    acceptDownloads:false});
  const errors=[],log={tag,localPostWrites:0,modelRequests:0,outside:0,steps:[]};
  const p=await context.newPage();
  const step=value=>{console.log(tag,value);log.steps.push(value)};
  p.setDefaultTimeout(18000);
  p.on('pageerror',e=>errors.push(e.name+' '+e.message.slice(0,125)));
  await context.route('**/*',route=>{
    const request=route.request(),url=new URL(request.url());
    if(['blob:','data:'].includes(url.protocol))return route.continue();
    if(url.origin!==origin){log.outside++;return route.abort()}
    if(url.pathname.startsWith('/language-files/')){
      log.modelRequests++;
      if(request.method()!=='GET'||request.postData()||url.search.length)errors.push('unexpected pack request');
    }
    if(!['GET','HEAD'].includes(request.method())){
      if(!['writer','models'].includes(kind)||url.pathname!=='/api/flock'||request.method()!=='POST'){
        errors.push('unexpected write');return route.abort();
      }
      log.localPostWrites++;
    }
    return route.continue();
  });
  await context.addInitScript(unavailable=>{
    for(const name of ['Translator','LanguageDetector'])
      Object.defineProperty(window,name,{value:undefined,configurable:true});
    if(unavailable){
      const get=Storage.prototype.getItem,set=Storage.prototype.setItem;
      Storage.prototype.getItem=function(k){
        if(k==='caw.pairMode.1')throw new DOMException('disabled','SecurityError');
        return get.call(this,k);
      };
      Storage.prototype.setItem=function(k,v){
        if(k==='caw.pairMode.1')throw new DOMException('full','QuotaExceededError');
        return set.call(this,k,v);
      };
    }
    window.__violations=[];
    document.addEventListener('securitypolicyviolation',e=>window.__violations.push({
      directive:e.violatedDirective,source:e.sourceFile?.split('/').at(-1)?.slice(0,40),line:e.lineNumber,
      inline:e.blockedURI==='inline'
    }));
  },kind==='denied');
  const L=q=>p.locator(q).first();
  const snap=async key=>{
    // Playwright's WebKit capture inserts "body {}" into the document.
    // Our strict policy correctly rejects it. Test WebKit without injecting
    // screenshots. Geometry, policy checks and every action still run.
    if(engine==='webkit')return;
    await p.screenshot({path:join(out,tag+'-'+key+'.png'),caret:'initial'});
  };
  const fit=async q=>{
    const state=await L(q).evaluate(el=>{
      const r=el.getBoundingClientRect();
      return [Math.round(r.left),Math.round(innerWidth-r.right),el.scrollWidth-el.clientWidth,
        document.documentElement.scrollWidth-innerWidth];
    });
    assert(state[0]>=-1&&state[1]>=-1&&state[2]<=1&&state[3]<=1,JSON.stringify([q,state]));
  };
  const rule=async(mode,automatic=false)=>{
    await L('#gate .choose-language').click();
    await L('#language-sheet .room-check input').setChecked(automatic);
    const open=L('.source-rules > summary');
    if(!await L('#rule-source').isVisible())await open.click();
    await L('#rule-source').selectOption('ja');
    await L('#rule-mode').selectOption(mode);
    assert.equal(await L('#rule-mode').inputValue(),mode);
    if(kind==='denied')assert.equal(await L('.rule-scope').textContent(),labels[locale][4]);
    await fit('.source-rules');
    await snap(mode);
    await p.keyboard.press('Escape');await L('#language-sheet').waitFor({state:'hidden'});
  };
  const publish=async(text,id)=>{
    await L('.lf-expand-desk').click();await L('#ink').fill(text);
    await L('[data-act=publish]').click();
    await L(note(id)+' .public-reader').waitFor();
  };
  try{
    step('first visit');
    await p.goto(origin+'/?theme=vale#journal',{waitUntil:'domcontentloaded',timeout:60000});
    assert.equal(await L('meta[name=caw-version]').getAttribute('content'),build.after);
    await L('#preferred').selectOption(locale);
    assert.equal(await L('#first-language .room-check input').isChecked(),false);
    await L('#first-language .coin-primary').click();
    await L(guest).waitFor();
    assert.equal(await p.evaluate(()=>localStorage.getItem('caw.translate.v1')),'off');
    if(kind==='wallet'){
      step('translation labels');
      await L('#gate .choose-language').click();
      if(!await L('#rule-source').isVisible())await L('.source-rules > summary').click();
      const choices=await p.locator('#rule-mode option').allTextContents();
      assert.equal(choices.length,3);
      assert.equal(choices[2],labels[locale][6]);
      if(locale==='ja'){
        assert.equal(choices[2],'原文のまま');
        assert.notEqual(choices[0],'標準 · 標準');
        await snap('labels');
      }
      await p.keyboard.press('Escape');await L('#language-sheet').waitFor({state:'hidden'});
      step('walkthrough');
      await p.evaluate(()=>{location.hash='wallet'});
      await L('#trial[open]').waitFor();
      const before=await L('.coin-log summary').textContent();
      assert.equal(await L('[data-do=tour]').textContent(),labels[locale][9]);
      await L('[data-do=tour]').click();
      for(const i of [0,1,2,3,4]){
        if(i)await L('[data-do=step-'+i+']').click();
        assert.equal(await L('[aria-current=step]').getAttribute('data-do'),'step-'+i);
        await fit('#trial');await fit(card);
        const receiptText=await L(card+' .coin-receipt').textContent();
        if(i===1||i===3)assert(receiptText.includes(labels[locale][8]));
        if(locale==='ja'){
          assert.doesNotMatch(await L(card).textContent(),/所有期間\s*[123]/u);
          if(i===0||i===2){
            assert(receiptText.includes('この例の最後の所有者'));
            assert.match(receiptText,/第3期/);
          }
          if(i===1||i===3){
            assert(receiptText.includes('所有者の移動'));
            assert.match(receiptText,/第[12]期 → 第[23]期/);
            await snap('transfer-'+i);
          }
        }
        if(i===2){
          const rows=await p.locator('.coin-attribution bdi').allTextContents();
          assert.equal(rows.length,4);
          assert(receiptText.includes(labels[locale][7]));
          if(locale==='ja'){
            assert(rows[0].includes('第1期')&&rows[2].includes('第2期')&&rows[3].includes('第3期'));
          }
          if(locale==='en'){
            assert.match(rows[0],/Wallet A.*period\s1/);assert.match(rows[1],/@lark.*2,000 tCAW/);
            assert.match(rows[2],/Wallet B.*period\s2/);assert.match(rows[3],/Wallet C.*period\s3/);
            assert.match(await L(card+' .coin-receipt').textContent(),/52,800 tCAW → 48,800 tCAW/);
          }
          await L('.coin-attribution').evaluate(n=>n.scrollIntoView({block:'center'}));
          await snap('roles');
        }
      }
      await L('[data-do=tour-back]').click();
      assert.equal(await L('.coin-log summary').textContent(),before);
      assert.equal(await L('[data-do=tour]').evaluate(n=>n===document.activeElement),true);
      step('cancel and confirm practice transfer');
      await L('[data-do=actor-C]').click();await L('[data-do=transfer]').click();
      await L('#coin-value').selectOption('B');await L('[data-do=preview]').click();
      await L('.coin-handoff').waitFor();await fit('.coin-handoff');
      await L('.coin-handoff').evaluate(n=>n.scrollIntoView({block:'center'}));await snap('handoff');
      await L('[data-do=cancel]').click();
      assert.equal(await L('.coin-log summary').textContent(),before);
      await L('[data-do=transfer]').click();assert.equal(await L('#coin-value').inputValue(),'B');
      await L('[data-do=preview]').click();await L('[data-do=confirm]').click();
      await L('[data-do=actor-B]').click();
      await L('#coin-name').selectOption('veilwing');
      assert.equal(await L('#coin-name').inputValue(),'veilwing');
      await L('.coin-log summary').click();
      await L('.coin-log .coin-handoff').waitFor();
      await p.keyboard.press('Escape');await L('#trial').waitFor({state:'hidden'});
    }else if(kind==='native'){
      step('available detector, low confidence, protected references');
      await rule('auto');
      await p.evaluate(()=>{
        const observations={seen:[],used:[],closed:0};
        window.example=observations;
        Object.defineProperty(window,'LanguageDetector',{configurable:true,value:{
          availability:async()=>'available',
          create:async()=>({
            detect:async s=>{
              observations.seen.push(s);
              return [{detectedLanguage:'ja-JP',confidence:s==='曇り' ? 0.35 : 0.97}];
            },destroy(){observations.closed++}
          })
        }});
        Object.defineProperty(window,'Translator',{configurable:true,value:{
          availability:async()=> 'available',
          create:async config=>({
            translate:async s=>{
              observations.used.push([s,config.sourceLanguage,config.targetLanguage]);
              if(s==='小雨')await new Promise(resolve=>{window.finishSlow=resolve});
              return 'Blue sky <img src=x>';
            },destroy(){}
          })
        }});
        // Public rendering hook, synthetic rows only. No private account.
        function row(id,text){
          const article=document.createElement('article'),body=document.createElement('p');
          article.className='note';article.dataset.note=id;body.className='note-copy';
          body.textContent=text;article.append(body);document.querySelector('.reading-column .notes').prepend(article);
          window.cawPublicReading.register(body,text);
        }
        row(101,'青空 @fiction #Glass https://example.invalid/river');
        row(102,'曇り');
        row(103,'小雨');
        row(104,'今日は晴れです。\nΚαλημέρα φίλοι μου.');
      });
      await L(note(101)+' .r-prose').waitFor();
      assert.equal(await L(note(101)+' .note-copy').textContent(),'Blue sky <img src=x> @fiction #Glass https://example.invalid/river');
      assert.equal(await L(note(101)+' .note-copy img').count(),0);
      await p.waitForFunction(()=>window.finishSlow&&window.example.closed>=3);
      assert.equal(await L(note(102)+' .note-copy').textContent(),'曇り');
      assert.deepEqual(await p.evaluate(()=>window.example.seen.sort()),['青空','曇り','小雨'].sort());
      assert.deepEqual(await p.evaluate(()=>window.example.used.sort()),[['青空','ja','en'],['小雨','ja','en']].sort());
      step('conflicting language cues keep the original');
      await L(note(104)+' .public-reader button[data-msg="r.translateNow"]').click();
      assert.equal(await L(note(104)+' .r-translator').evaluate(e=>e.open),true);
      assert.equal(await L(note(104)+' .r-translator select').inputValue(),'');
      step('late translation after preference change');
      await rule('original',true);
      await p.evaluate(()=>window.finishSlow());
      await p.waitForFunction(()=>document.querySelector('[data-note="103"] .public-reader [data-msg="r.translateNow"]'));
      for(const id of [101,102,103])assert.equal(await L(note(id)+' .r-prose').count(),0);
      assert.equal(await L(note(103)+' .note-copy').textContent(),'小雨');
      assert.equal(await p.evaluate(()=>JSON.stringify(localStorage).includes('青空')),false);
      assert.equal(log.localPostWrites,0);
    }else if(kind==='denied'){
      step('tab only');await rule('auto');
      await L('#gate .choose-language').click();
      assert.equal(await L('#rule-mode').inputValue(),'auto');
      await p.keyboard.press('Escape');
    }else{
      step('sign-in help');
      await L('.lf-sign summary').click();await L('.lf-sign .door-picker').waitFor();
      await fit('.lf-sign');
      await L('.lf-sign summary').click();
      step('fixture sign-in');
      await L(guest+' a[href^="/signin-"]').click();
      await p.getByText('nightferry',{exact:true}).click();
      await L('[data-local-continue]').click();await L('.door-bar[data-member=member]').waitFor();
      if(kind==='writer'){
        step('initial original');
        await publish(post,14);
        const n=note(14),copy=L(n+' .note-copy');
        assert.equal(await copy.textContent(),post);
        await L(n+' .public-reader button[data-msg="r.translateNow"]').click();
        await L(n+' .r-prose').waitFor();
        assert.equal(await copy.textContent(),comparable);
        await L(n+' [data-msg="r.original"]').click();
        assert.equal(await copy.textContent(),post);
        step('pair rules and cache');
        await rule('auto');
        await L(n+' .r-prose').waitFor();
        assert.equal(await copy.textContent(),comparable);
        await fit(n);await copy.evaluate(el=>el.scrollIntoView({block:'center'}));await snap('translated');
        await rule('original',true);assert.equal(await copy.textContent(),post);
        await rule('default',true);assert.equal(await copy.textContent(),comparable);
        await rule('auto',false);
        await publish(post+'\n'+foot,15);
        await L(note(15)+' .r-prose').waitFor();
        const ref=L(note(15)+' .folio-url');
        assert.equal(await ref.getAttribute('href'),'https://example.invalid/river');
        await L(note(15)+' [data-msg="r.original"]').click();
        assert.equal(await L(note(15)+' .note-copy').textContent(),post+'\n'+foot);
        assert.equal(await ref.getAttribute('href'),'https://example.invalid/river');
        step('activity');
        await L('.reader-tabs a[href="#journal/activity"]').click();
        await L(note(15)+' .activity-reasons').waitFor();await fit('.activity-reasons');await snap('activity');
        await p.evaluate(()=>{location.hash='boards/workshop'});
        await L('.room-return a[href="#journal/activity"]').waitFor();await fit('.room-return');
        await L('.room-return a[href="#journal"]').click();
        await L(note(15)+' .public-reader').waitFor();
        assert.deepEqual(await p.evaluate(()=>window.__violations),[]);
        await L('.door-bar a[href^="/signout-"]').click();
        await p.waitForURL(origin+'/');await p.goto(origin+'/#journal',{waitUntil:'domcontentloaded'});
        await L(guest).waitFor();
        assert.equal(await L('.door-bar[data-member=member]').count(),0);
        assert.equal(await p.evaluate(()=>localStorage.getItem('caw.pairMode.1')),'ja/en/auto');
        await L(note(15)+' .r-prose').waitFor();
        assert.equal(log.localPostWrites,2);
      }else if(kind==='models'){
        step('real offline model');
        await rule('auto');
        await publish(fresh+'\n'+foot,14);
        const n=note(14);
        assert.equal(log.modelRequests,0);
        const pack=L(n+' [data-local-pair]');
        if(!await pack.isVisible())await L(n+' summary').click();
        await pack.click();await L(n+' .r-prose').waitFor({timeout:120000});
        const output=await L(n+' .note-copy').textContent();
        assert(output&&!output.includes(fresh)&&/[a-z]{3}/i.test(output)&&output.includes('#Glass'));
        assert(log.modelRequests>0);
        const count=log.modelRequests;
        await L(n+' .note-copy').evaluate(el=>el.scrollIntoView({block:'center'}));
        await snap('model');
        await L(n+' [data-msg="r.original"]').click();
        assert.equal(await L(n+' .note-copy').textContent(),fresh+'\n'+foot);
        await publish('月が明るいので、今夜は川沿いを散歩しましょう。',15);
        await L(note(15)+' .r-prose').waitFor({timeout:90000});
        assert.equal(log.modelRequests,count);
        assert.equal(log.localPostWrites,2);
        log.modelExample=output.split('\n')[0];
      }else throw Error('unknown test');
    }
    assert.deepEqual(errors,[]);assert.equal(log.outside,0);
    if(kind!=='models')assert.equal(log.modelRequests,0);
    assert.deepEqual(await p.evaluate(()=>window.__violations),[]);
    evidence.visits.push(log);save();
  }catch(e){
    console.log(tag,log,errors);
    await snap('error').catch(()=>{});
    throw e;
  }finally{await context.close()}
}

async function freshVisit(...spec){
const worker=spawn(process.execPath,['--import',new URL('../local-reader/fixture-files.mjs',import.meta.url).href,
  fileURLToPath(new URL('../../../clear-light/preview.mjs',import.meta.url)),resolve(pair),'0','tech'],
  {windowsHide:true,stdio:['ignore','pipe','inherit'],env:{...process.env,CAW_PACK_CDN:'0'}});
try{
  const [s]=await Promise.race([once(worker.stdout,'data'),once(worker,'exit').then(()=>{throw Error('preview stopped')})]);
  const origin=String(s).trim();assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
  await exercise(origin,...spec);
}finally{
  if(worker.exitCode===null&&worker.signalCode===null){const done=once(worker,'exit');worker.kill();await done}
}
}
try{
  for(const spec of [
    ['en',390,844,'writer'],['en',1366,900,'wallet'],['ja',390,844,'wallet'],['fa',820,1180,'wallet'],
    ['es',360,740,'denied'],['en',1366,900,'writer'],['en',390,844,'native'],
    ...(process.env.CAW_LANGUAGE_FILES?[['en',390,844,'models']]:[])
  ])if(!process.env.CAW_CASE||process.env.CAW_CASE===spec[3])await freshVisit(...spec);
  assert(evidence.visits.length>0);
}finally{
  save();await browser.close();
}
