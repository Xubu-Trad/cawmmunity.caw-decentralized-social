// Optional public check. Fresh readers, no sign-in, database writes or logged posts.
// node cross-entrance.mjs "$CAW_QUESTIONS" "$OUT" public chromium
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {join} from 'node:path';

const [pair,out,mode,engine='chromium']=process.argv.slice(2);
assert.equal(mode,'public');
assert(['chromium','firefox','webkit'].includes(engine));
const {revision,after}=JSON.parse(readFileSync(join(pair,'build.json')));
const library=createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright');
const browser=await library[engine].launch({headless:true,executablePath:process.env.CAW_BROWSER||undefined,
  ...(engine==='chromium'?{args:['--no-first-run','--disable-background-networking']}:{})});
const report={revision,engine,version:browser.version(),journeys:[],writes:0};
const tech='https://cawmmunity.tech',codes='https://cawmmunity.codes';
const expected=async(p,host,lang,hash='')=>{
  await p.waitForURL(u=>u.origin===host&&u.pathname==='/',{waitUntil:'domcontentloaded'});
  await p.locator('#first-language[open]').waitFor({state:'hidden'});
  await p.locator('meta[name=caw-version]').waitFor({state:'attached'});
  const pageState=()=>p.evaluate(()=>({
    version:document.querySelector('meta[name=caw-version]')?.getAttribute('content'),
    language:document.documentElement.lang,path:location.pathname,
    fragment:/^#(?:journal|quickstart|welcome)?$/.test(location.hash)?location.hash:'different',
    languageDialog:!!document.querySelector('#first-language[open]')
  }));
  try{
    await p.waitForFunction(({lang,hash})=>location.hash===hash&&document.documentElement.lang===lang,
      {lang,hash},{timeout:9000});
    const now=await pageState();
    assert.equal(now.version,after);assert.equal(now.languageDialog,false);
  }catch(e){
    const now=await pageState();
    console.log('visit',host,lang,hash,now);throw e;
  }
  assert.equal(new URL(p.url()).search,'');
};
async function check(lang,width,height){
  const ctx=await browser.newContext({locale:'en',viewport:{width,height},hasTouch:width<900,
    reducedMotion:'reduce',isMobile:width<900&&engine!=='firefox',serviceWorkers:'block',acceptDownloads:false});
  try{
    assert.equal((await ctx.cookies()).length,0);
    const p=await ctx.newPage(),errors=[];
    p.on('pageerror',err=>errors.push(err.name));
    p.setDefaultTimeout(34000);
    await ctx.route('**/*',async r=>{
      const req=r.request(),v=new URL(req.url());
      if(['blob:','data:'].includes(v.protocol))return r.continue();
      if(!['GET','HEAD'].includes(req.method())){report.writes++;return r.abort()}
      if(![tech,codes].includes(v.origin)||/^\/(sign|auth)/.test(v.pathname))return r.abort();
      return r.continue();
    });
    await p.goto(tech+'/',{waitUntil:'domcontentloaded',timeout:60000});
    await p.selectOption('#preferred',lang);
    await p.click('#first-language .coin-primary');
    await expected(p,tech,lang);
    const which=lang==='en'?'.hero a[data-msg="nav.guide"]':'.fl-choices h3 a:has([data-msg="nav.guide"])';
    await p.locator(which).first().click();
    await expected(p,codes,lang);
    await p.locator('#quickstart .fl-choices h3 a').first().click();
    await expected(p,tech,lang,'#journal');
    await p.locator('.reader-tabs a[data-caw-table-launch]').first().waitFor();
    assert.equal(report.writes,0);assert.deepEqual(errors,[]);
    report.journeys.push({lang,width,height,guide:true,journal:true});
    console.log(engine,lang,'home > guide > Journal ok');
  }finally{await ctx.close()}
}
try{
  mkdirSync(out,{recursive:true});
  for(const test of [['en',1366,800],['ja',390,844],['fa',820,1100]])await check(...test);
}finally{
  await browser.close();
  writeFileSync(join(out,'journeys.json'),JSON.stringify(report,null,2)+'\n');
}
