// Public, signed-out keyboard test of the release a reader actually reaches.
// No account pages, user content, submissions, cross-site navigation or clipboard.
import {createRequire} from 'node:module';
import {writeFileSync} from 'node:fs';
import assert from 'node:assert/strict';
const [version,out,engine='chromium']=process.argv.slice(2);
assert(version&&/^17\.4\.\d+$/.test(version)&&out);
assert(['chromium','firefox','webkit'].includes(engine));
const browser=await createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright')[engine].launch({
  headless:true,executablePath:process.env.CAW_BROWSER||undefined,
  ...(engine==='chromium'?{args:['--no-first-run','--disable-background-networking']}:{} )
});
const data={engine,version:browser.version(),expectedReading:version,mode:'public',writes:0,visits:[]};
async function check(zone,width,height,language){
  const origin='https://cawmmunity.'+zone;
  const context=await browser.newContext({viewport:{width,height},locale:language,reducedMotion:'reduce',acceptDownloads:false,serviceWorkers:'block'});
  try{
    assert.equal((await context.cookies()).length,0);
    await context.route('**/*',r=>{
      const req=r.request(),url=new URL(req.url());
      if(['blob:','data:'].includes(url.protocol))return r.continue();
      if(!['GET','HEAD'].includes(req.method())){data.writes++;return r.abort()}
      if(url.origin!==origin||/^\/(?:auth|sign|api)/.test(url.pathname))return r.abort();
      return r.continue();
    });
    const p=await context.newPage(),errors=[];
    p.on('pageerror',e=>errors.push(e.name));
    p.setDefaultTimeout(25000);
    const doc=await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
    assert.equal(doc.status(),200);
    const reading=await p.locator('meta[name=caw-version]').getAttribute('content');
    assert(reading.startsWith('Reading '+version+' ·'),reading);
    await p.selectOption('#preferred',language);
    await p.click('#first-language .coin-primary');
    await p.locator('#first-language').waitFor({state:'hidden'});
    await p.waitForFunction(lang=>document.documentElement.lang===lang,language);
    await p.evaluate(()=>document.fonts.ready.then(()=>true));
    const intro=p.locator('.fl-start'),topic=p.locator('#question-05');
    const title=await intro.locator('h2').innerText(),name=await topic.locator('h2').innerText();
    assert(title.trim()&&name.trim());
    assert.equal(await p.getByRole('region',{name:title,exact:true}).count(),1);
    assert.equal(await p.getByRole('region',{name,exact:true}).count(),1);
    assert.equal(await intro.getByRole('heading',{level:3}).count(),3);
    assert.equal(await intro.getByRole('listitem').count(),3);
    assert.equal(await topic.getByRole('table').count(),1);
    assert.equal(await topic.getByRole('columnheader').count(),3);
    assert.equal(await topic.getByRole('rowheader').count(),2);
    assert.equal(await topic.getByRole('cell').count(),4);
    const targets=intro.getByRole('link'),n=await targets.count();
    const hrefs=await targets.evaluateAll(links=>links.map(l=>l.getAttribute('href')));
    const paths=zone==='tech'?['#project','#journal','#boards','#journal/general','#wallet','#explore','https://cawmmunity.codes/','#status','#question-05']:['#words','https://cawmmunity.tech/#journal','https://cawmmunity.tech/#journal/general','#architecture','technical.html#architecture','#verify','#sources','#question-05'];
    assert.deepEqual(hrefs.map(h=>h.split('?')[0]+(h.includes('?')&&h.includes('#')?'#'+h.split('#').at(-1):'')),paths);
    async function tab(el){
      await p.keyboard.press('Tab');
      const result=await el.evaluate(x=>{
        const r=x.getBoundingClientRect(),cs=getComputedStyle(x);
        const at=document.elementFromPoint(Math.min(innerWidth-1,Math.max(1,r.left+r.width/2)),Math.min(innerHeight-1,Math.max(1,r.top+r.height/2)));
        return {focused:x===document.activeElement,keyboard:x.matches(':focus-visible'),
          outline:parseFloat(cs.outlineWidth)>=2&&!['none','hidden'].includes(cs.outlineStyle),
          labelled:!!(x.labels?.[0]?.textContent||x.textContent).trim(),inView:r.bottom>0&&r.top<innerHeight,
          exposed:!!at&&x.contains(at)};
      });
      for(const [key,v] of Object.entries(result))assert(v,[zone,language,await el.evaluate(x=>x.tagName+' '+(x.getAttribute('href')||'')),key].join(' '));
    }
    await intro.focus();
    let extra=0;
    for(let i=0;i<n;i++){
      await tab(targets.nth(i));
      if(i===0&&zone==='codes'){
        await tab(intro.locator('button.sheet-button'));
        extra++;
      }
    }
    await p.keyboard.press('Enter');
    await p.waitForFunction(()=>location.hash==='#question-05'&&document.activeElement.id==='question-05');
    const links=topic.locator('.fl-sources a');
    assert.equal(await links.count(),2);
    for(let i=0;i<2;i++)await tab(links.nth(i));
    await tab(topic.locator('summary'));
    await p.keyboard.press('Enter');await topic.locator('textarea').waitFor();
    await tab(topic.locator('textarea'));
    assert.equal(await topic.locator('textarea').inputValue(),'');
    await p.keyboard.press('Shift+Tab');
    assert(await topic.locator('summary').evaluate(s=>s===document.activeElement));
    await p.keyboard.press('Space');
    await topic.locator('textarea').waitFor({state:'hidden'});
    assert.equal(data.writes,0);assert.deepEqual(errors,[]);
    data.visits.push({zone,width,height,language,reading,paths,steps:n+4+extra,roleChecks:true,returned:true});
    console.log(zone,language,n+4,'keyboard stops');
  }finally{await context.close()}
}
try{
  for(const z of ['tech','codes'])for(const row of [[1366,880,'en'],[390,844,'ja'],[375,730,'es'],[820,1180,'fa']])await check(z,...row);
  writeFileSync(out,JSON.stringify(data,null,2)+'\n',{flag:'wx'});
}finally{await browser.close()}
