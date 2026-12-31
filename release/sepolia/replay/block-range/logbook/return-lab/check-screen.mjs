// Browser exercise for the one public, fictional page. No accounts, server
// or archive. The optional 'route' test uses the same local bytes with a
// synthetic secure origin for engines that disallow top-level file URLs.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {resolve} from 'node:path';
import {lstatSync,readFileSync} from 'node:fs';
const exampleDigest='c1fa441fa29373e51477f590bd64e13d84ed5e8311e2efae39a9eeb804aee65b',exampleLength=57308;

const [sample,engine,mode='file']=process.argv.slice(2);
assert(process.argv.length<=5&&['file','route'].includes(mode));
assert(['chromium','firefox','webkit'].includes(engine));
const location=resolve(sample),st=lstatSync(location);
assert(st.isFile()&&st.nlink===1&&st.size===exampleLength);
const good=readFileSync(location);
assert.equal(createHash('sha256').update(good).digest('hex'),exampleDigest);
const tampered=Buffer.from(good);
tampered[38]^=1;
const injected=Buffer.alloc(good.length,32);
injected.write('<script>window.parent.executed=true</script>');
const checker=fileURLToPath(new URL('./check-example.html',import.meta.url));
const bytes=readFileSync(checker);
const local=mode==='file'?pathToFileURL(checker).href:'http://127.0.0.1/offline';
const pw=createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright');
const browser=await pw[engine].launch({headless:true,executablePath:process.env.CAW_BROWSER||undefined,
  ...(engine==='chromium'?{chromiumSandbox:true}:{})});
const screens=[];
try{
  for(const [width,height] of [[390,844],[820,1180],[1440,900],[320,720]]){
    const ctx=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',
      serviceWorkers:'block',acceptDownloads:false,hasTouch:width<=820,offline:mode==='file'});
    try{
      let otherRequests=0,pageErrors=0,dialogs=0;
      await ctx.route('**/*',r=>{
        const q=r.request();
        if(q.url()===local&&q.method()==='GET'&&q.isNavigationRequest())
          return mode==='file'?r.continue():r.fulfill({body:bytes,contentType:'text/html; charset=utf-8'});
        otherRequests++;
        return r.abort();
      });
      const p=await ctx.newPage();
      p.setDefaultTimeout(16000);
      p.on('websocket',()=>otherRequests++);
      p.on('pageerror',()=>pageErrors++);
      p.on('dialog',d=>{dialogs++;d.dismiss()});
      const loc=id=>p.locator('#'+id);
      const state=async kind=>{
        await p.locator('#result[data-state="'+kind+'"]').waitFor();
        const matched=kind==='match';
        assert.equal(await loc('totals').isVisible(),matched);
        const totals=await p.locator('#totals dd').allTextContents();
        assert.deepEqual(totals,matched?['75,900','100','2','2']:['','','','']);
        const text=await p.locator('body').innerText();
        assert(!text.includes('synthetic-input')&&!text.includes('window.parent.executed'));
        assert.equal(await loc('sample').inputValue(),'');
        assert(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1&&
          !window.executed&&!document.querySelector('iframe,object,embed,img,a,form')));
      };
      const choose=async(buffer,kind)=>{
        const [box]=await Promise.all([p.waitForEvent('filechooser'),loc('choose').click()]);
        await box.setFiles({name:'synthetic-input.html',mimeType:'text/html',buffer});
        await state(kind);
      };
      await p.goto(local);
      await state('idle');
      await choose(Buffer.alloc(0),'mismatch');
      await choose(injected,'mismatch');
      await choose(tampered,'mismatch');
      await choose(good,'match');
      assert.equal(await loc('signal-title').textContent(),'Exact match');
      const values=await p.locator('#totals dd').allTextContents();
      await loc('language').click();await state('match');
      const language=await p.locator('html').getAttribute('lang');
      assert.equal(language,'ja');
      assert.equal(await loc('signal-title').textContent(),'内容が一致しました');
      assert((await p.locator('aside').innerText()).includes('未確認'));
      await p.locator('summary').click();await state('match');
      assert.equal(await loc('digest').textContent(),exampleDigest);
      await choose(tampered,'mismatch');
      await choose(good,'match');
      await loc('reset').click();await state('idle');
      assert.equal(await p.evaluate(()=>document.activeElement?.id),'choose');
      await choose(good,'match');
      await p.reload();
      await state('idle');
      assert.equal(otherRequests+pageErrors+dialogs,0);
      screens.push({width,height,values,language,otherRequests,pageErrors,dialogs});
    }finally{await ctx.close()}
  }
  console.log(JSON.stringify({engine,version:browser.version(),mode,screens}));
}finally{await browser.close()}
