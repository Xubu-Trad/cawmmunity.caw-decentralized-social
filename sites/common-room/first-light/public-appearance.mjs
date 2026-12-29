// Exercise the shared links in new guest contexts. No credentials, operator APIs,
// post content, cookies or profile URLs are written to the report.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync, writeFileSync} from 'node:fs';
import {join} from 'node:path';

const [pair,destination]=process.argv.slice(2);
const {after:reading,revision}=JSON.parse(readFileSync(join(pair,'build.json'),'utf8'));
assert.match(revision,/^[a-f0-9]{40}$/);
assert(reading.includes(revision.slice(0,10)));
const {chromium}=createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright');
const browser=await chromium.launch({
  headless:true,executablePath:process.env.CAW_BROWSER||undefined,
  args:['--no-first-run','--disable-background-networking']
});
const rows=[],redirections=[];
try {
  for (const suffix of ['codes','tech']) {
    const host='cawmmunity.'+suffix,origin='https://'+host;
    const res=await fetch('https://www.'+host+'/',{
      redirect:'manual',credentials:'omit',signal:AbortSignal.timeout(18000)
    });
    await res.body?.cancel();
    assert([301,302,307,308].includes(res.status),'www response '+suffix+' '+res.status);
    assert.equal(new URL(res.headers.get('location')).href,origin+'/');
    redirections.push({host,status:res.status,location:origin+'/'});
    for(const [theme,width,height,lang] of [['roseglass',390,844,'en'],['northlight',1440,900,'en'],
                                            ['northlight',820,1180,'ja'],['roseglass',360,780,'fa']]) {
      const context=await browser.newContext({viewport:{width,height},locale:lang,serviceWorkers:'block',
        deviceScaleFactor:1,reducedMotion:'reduce',hasTouch:width<1000,isMobile:width<1000});
      let blocked=0,errors=0;
      await context.route('**/*',route=>{
        const req=route.request();
        if(req.method()!=='GET'||new URL(req.url()).origin!==origin) {
          blocked++;
          return route.abort();
        }
        return route.continue();
      });
      try {
        const p=await context.newPage();
        p.on('pageerror',()=>errors++);
        const response=await p.goto(origin+'/?theme='+theme,{waitUntil:'domcontentloaded'});
        assert.equal(response.status(),200);
        const version=p.locator('meta[name="caw-version"]');
        assert.equal(await version.getAttribute('content'),reading);
        await p.locator('#preferred').waitFor();
        await p.selectOption('#preferred',lang);
        await p.locator('#first-language .coin-primary').click();
        await p.locator('#first-language').waitFor({state:'hidden'});
        await p.waitForFunction(l=>document.documentElement.lang===l,lang);
        const html=p.locator('html');
        assert.equal(await html.getAttribute('data-theme'),theme);
        await p.waitForFunction(t=>[...document.images].some(img=>
          img.currentSrc.includes(t)&&img.complete&&img.naturalWidth>0&&img.getBoundingClientRect().width>0),theme);
        await p.goto(origin+'/?theme='+theme+'#changes',{waitUntil:'domcontentloaded'});
        const release=p.locator('#changes [data-msg="visit.edition"]');
        await release.waitFor({state:'attached'});
        assert((await release.textContent()).trim().length>0);
        const note=p.locator('#changes [data-msg="gate.recovery27"]');
        assert((await note.textContent()).trim().length>0);
        const overflow=await p.evaluate(()=>Math.max(0,document.documentElement.scrollWidth-innerWidth));
        assert(overflow<=1,'horizontal overflow');
        assert.equal(await html.getAttribute('data-theme'),theme);
        assert.equal(await html.getAttribute('lang'),lang);
        assert.equal(blocked+errors,0);
        rows.push({suffix,width,height,lang,theme,overflow,blocked,errors});
        console.log(suffix,theme,width,lang,'OK');
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
}
assert.equal(rows.length,8);
writeFileSync(destination,JSON.stringify({reading,revision,rows,redirections},null,2)+'\n',{flag:'wx'});
