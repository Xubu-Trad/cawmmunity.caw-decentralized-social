// Optional, read-only simulation on both public homepages. Device keyboards
// and physical Safari still need their own checks. No account or text input.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';

const [engine,out]=process.argv.slice(2);
assert(process.argv.length===4&&['chromium','webkit'].includes(engine));
const {release}=JSON.parse(readFileSync(new URL('front-pages.json',import.meta.url),'utf8'));
const driver=createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright');
const browser=await driver[engine].launch({
  executablePath:process.env.CAW_BROWSER||undefined,headless:true,
  ...(engine==='chromium'?{args:['--no-first-run','--disable-background-networking']}:{})
});
const report={engine,version:browser.version(),mode:'public',writes:0,visits:[]};
async function check(zone,width,height,language){
  const origin='https://cawmmunity.'+zone;
  const context=await browser.newContext({viewport:{width,height},isMobile:true,hasTouch:true,
    deviceScaleFactor:2,locale:language,reducedMotion:'reduce',acceptDownloads:false,serviceWorkers:'block'});
  try{
    assert.equal((await context.cookies()).length,0);
    await context.route('**/*',r=>{
      const request=r.request(),url=new URL(request.url());
      if(['blob:','data:'].includes(url.protocol))return r.continue();
      if(!['GET','HEAD'].includes(request.method())){report.writes++;return r.abort()}
      if(url.origin!==origin||/^\/(?:auth|sign|api)/.test(url.pathname))return r.abort();
      return r.continue();
    });
    const page=await context.newPage(),errors=[];
    page.on('pageerror',e=>errors.push(e.name));
    const doc=await page.goto(origin+'/',{waitUntil:'domcontentloaded'});
    assert.equal(doc.status(),200);
    assert.equal(await page.locator('meta[name=caw-version]').getAttribute('content'),release);
    await page.selectOption('#preferred',language);
    // Some WebKit builds report maxTouchPoints=0 even in touch mode.
    // Measure the actual trusted inputs and the resulting UI state instead.
    const count=await page.evaluateHandle(()=>{
      let n=0;
      document.addEventListener('touchstart',e=>{if(e.isTrusted)n++},{capture:true,passive:true});
      return ()=>n;
    });
    await page.tap('#first-language .coin-primary');
    await page.locator('#first-language').waitFor({state:'hidden'});
    await page.waitForFunction(lang=>document.documentElement.lang===lang,language);
    await page.evaluate(()=>document.fonts.ready.then(()=>true));
    const layout=await page.evaluate(()=>({width:document.documentElement.clientWidth,
      doc:document.documentElement.scrollWidth,scale:devicePixelRatio,maxTouchPoints:navigator.maxTouchPoints}));
    assert.equal(layout.width,width);assert(layout.doc<=width+1);assert.equal(layout.scale,2);
    await page.tap('.fl-start a[href="#question-05"]');
    await page.waitForFunction(()=>location.hash==='#question-05');
    const topic=page.locator('#question-05');
    const toggle=topic.locator('summary'),box=topic.locator('textarea');
    await toggle.tap();await box.waitFor({state:'visible'});
    await box.tap();await page.waitForFunction(()=>document.activeElement?.tagName==='TEXTAREA');
    assert.equal(await box.inputValue(),'');
    await toggle.tap();await box.waitFor({state:'hidden'});
    const trustedTaps=await count.evaluate(read=>read());
    assert.equal(trustedTaps,5);assert.equal(report.writes,0);assert.deepEqual(errors,[]);
    report.visits.push({zone,width,height,language,release,layout,trustedTaps,focus:true,closed:true});
  }finally{await context.close()}
}
try{
  for(const site of ['tech','codes'])for(const row of [[390,844,'ja'],[412,915,'en']])await check(site,...row);
  writeFileSync(out,JSON.stringify(report,null,2)+'\n',{flag:'wx'});
}finally{await browser.close()}
