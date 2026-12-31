import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {pathToFileURL} from 'node:url';
import {join,resolve} from 'node:path';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {render} from './render.mjs';

const [file,out,engine='chromium']=process.argv.slice(2);
assert(file&&out&&['chromium','firefox','webkit'].includes(engine));
assert.equal(readFileSync(file,'utf8').replaceAll('\r\n','\n'),render());
// WPE WebKit does not enable local file navigation. Serve the exact same bytes
// from memory on a loopback address. No HTTP listener or outbound connection.
const wpe=engine==='webkit',base=wpe?'http://127.0.0.1:50801/questions.html':pathToFileURL(resolve(file)).href;
const api=createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright')[engine];
const browser=await api.launch({headless:true,executablePath:process.env.CAW_BROWSER||undefined,
  ...(engine==='chromium'?{args:['--disable-background-networking','--no-first-run'] }:{})});
const result={engine,version:browser.version(),transport:wpe?"intercepted loopback":"file",visits:[],requests:0};
const profile=[[390,844,'ja'],[1366,880,'en'],[320,700,'en'],[844,390,'ja'],[820,1180,'ja'],[375,740,'en']];
async function check(width,height,lang){
  const c=await browser.newContext({viewport:{width,height},locale:lang,serviceWorkers:'block',
    offline:!wpe,acceptDownloads:false,reducedMotion:'reduce'});
  try{
    if(wpe)await c.route('**/*',r=>{
      const u=r.request().url().split('#')[0];
      if(u===base&&r.request().method()==='GET'&&r.request().isNavigationRequest())
        return r.fulfill({status:200,contentType:'text/html; charset=utf-8',body:render()});
      return r.abort();
    });
    c.on('request',req=>{
      const u=req.url().split('#')[0];
      if(u!==base&&!u.startsWith('data:'))result.requests++;
    });
    const p=await c.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.name));
    p.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,120))});
    p.setDefaultTimeout(12000);
    await p.goto(base+'#'+lang);
    const loc=x=>p.locator(x);
    async function bounds(){
      assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
      const controls=await p.evaluate(()=>[...document.querySelectorAll('button,summary,select,.choice')].filter(x=>x.getClientRects().length).map(x=>x.getBoundingClientRect().height));
      assert(controls.length>1&&controls.every(x=>x>=43.99));
    }
    // The WPE screenshot hook injects a stylesheet rejected by the page.
    // Run every assertion with the unchanged CSP and take captures elsewhere.
    const screenshot=async tag=>!wpe&&p.screenshot({timeout:30000,path:join(out,width+'-'+lang+'-'+tag+'.png'),caret:'initial',animations:'allow'});
    assert.equal(await loc('html').getAttribute('lang'),lang);
    assert.equal(await loc('h1').innerText(),lang==='ja'?'「いいね」の報酬は誰に？':'Who earns a like?');
    assert(await loc('.primary').isDisabled());
    await bounds();assert.deepEqual(errors,[]);await screenshot('opening');assert.deepEqual(errors,[]);
    await loc('.all').click();
    assert.equal(await loc('nav button').count(),14);
    await bounds();if(width===1366)await screenshot('list');
    await p.keyboard.press('Escape');
    assert(await loc('h1').evaluate(x=>document.activeElement===x));
    await p.keyboard.press('Tab');
    assert(await loc('summary').first().evaluate(x=>x===document.activeElement));
    await p.keyboard.press('Tab');assert(await loc('input').first().evaluate(x=>x===document.activeElement));
    await p.keyboard.press('Space');
    await p.keyboard.press('ArrowDown');
    assert(await loc('input').nth(1).isChecked());
    const test='条件 · <img src=x onerror=alert(1)> & text';
    await loc('#reason').fill(test);
    await loc('.primary').click();
    assert((await loc('textarea[readonly]').inputValue()).includes(test));
    assert.equal(await loc('img').count(),1);
    await loc('.primary').click();
    assert(await loc('textarea').evaluate(x=>x.selectionEnd===x.value.length&&x.selectionStart===0));
    await loc('.back').click();
    await loc('.next').click();
    assert.equal(await loc('#reason').inputValue(),'');
    assert.equal(await loc('input:checked').count(),0);
    await loc('.all').click();await loc('nav button').nth(4).click();
    const alternate=lang==='ja'?'en':'ja';
    await loc('#language').selectOption(alternate);
    assert.equal(await loc('html').getAttribute('lang'),alternate);
    assert.equal(await loc('#reason').inputValue(),test);
    assert(await loc('input').nth(1).isChecked());
    await loc('#language').selectOption(lang);
    await loc('.clear').click();
    await p.keyboard.press('Escape');
    assert.equal(await loc('#reason').inputValue(),test);
    await loc('.clear').click();await loc('.clear').click();
    assert.equal(await loc('#reason').inputValue(),'');
    assert(await loc('.primary').isDisabled());
    const copy=await loc('#copy').evaluate(e=>JSON.parse(e.textContent));
    const visited=new Set();
    let lines=0;
    async function pair(row,language){
      const tagged=await loc('details[open] blockquote').evaluateAll(els=>els.map(x=>{
        const t=x.nextElementSibling?.matches('.gloss')?x.nextElementSibling:null;
        return [x.lang,x.textContent,x.previousElementSibling.hash,t?.lang??'',t?.firstElementChild.textContent??'',t?.lastElementChild.textContent??''];
      }));
      const ja=language==='ja';
      assert.deepEqual(tagged,row.sources.map(([type,n,txt])=>['en',txt,'#L'+n,ja?'ja':'',ja?'参考訳':'',ja?copy.referenceJa[type][n]:'']));
      assert.equal(await loc('.gloss').count(),ja?row.sources.length:0);
    }
    for(let i=0;i<14;i++){
      visited.add(await loc('h1').textContent());
      assert.equal(await loc('.choice').count(),3);
      await bounds();
      await loc('summary').first().click();
      const row=copy.questions[(i+4)%14];
      assert.equal(await loc('h1').textContent(),row[lang][0]);
      await pair(row,lang);
      await loc('#language').selectOption(alternate);
      await pair(row,alternate);
      await bounds();
      if(i===0&&alternate==='ja'&&width===1366)await screenshot('reference');
      await loc('#language').selectOption(lang);
      await pair(row,lang);
      if(i===0&&lang==='ja'&&width===390){
        await loc('summary').first().evaluate(x=>x.scrollIntoView({block:'start'}));
        await screenshot('reference');
      }
      lines+=row.sources.length;
      await bounds();
      await loc('.choice').nth(i%3).click();
      await loc('.primary').click();
      assert((await loc('textarea[readonly]').inputValue()).length>10);
      await loc('summary').first().click();
      await pair(row,lang);
      await bounds();await loc('.next').click();
    }
    assert.equal(visited.size,14);assert.equal(lines,49);
    await loc('#reason').fill(test);
    assert.equal(p.url(),base+'#'+lang);
    await p.reload();
    assert.equal(await loc('#reason').inputValue(),'');
    assert.equal(await loc('input:checked').count(),0);
    assert.equal(result.requests,0);
    assert.deepEqual(errors,[]);
    result.visits.push({width,height,lang,questions:visited.size,lines,errors:errors.length});
    console.log(width,lang,'14 questions');
  }finally{await c.close()}
}
try{
  mkdirSync(out);
  for(const row of profile)await check(...row);
  writeFileSync(join(out,'checks.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
}finally{await browser.close()}
