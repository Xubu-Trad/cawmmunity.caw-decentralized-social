// Compare two prepared editions in empty, isolated browser contexts. Never visits the public sites.
import {createRequire} from 'node:module';
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {fileURLToPath} from 'node:url';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)('playwright');
const [old,latest,out]=process.argv.slice(2);
assert(old&&latest&&out);
mkdirSync(out);
const browser=await chromium.launch({headless:true,channel:process.env.CAW_CHANNEL||undefined});
const summary={engine:browser.version(),scope:'Guest views of two local builds. No live visitor data.',shots:[]};
try{
 for(const [index,root] of [old,latest].entries()){
  const release=JSON.parse(readFileSync(join(root,'release.json')));
  for (const [site,plans] of [
    ['codes',[[1024,768,'shiba'],[1440,900,'gilgamesh']]],
    ['tech',[[390,844,'ryoshi'],[820,1180,'vale'],[1440,900,'hunter']]]
  ]){
   const worker=fork(fileURLToPath(new URL('./preview.mjs',import.meta.url)),[resolve(root),'0',site],{silent:true,windowsHide:true});
   try{
    const origin=await Promise.race([once(worker.stdout,'data').then(([b])=>b.toString().trim()),once(worker,'exit').then(()=>{throw Error('Preview exited')})]);
    assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin));
    for(const [width,height,key] of plans){
     const ctx=await browser.newContext({reducedMotion:'reduce',viewport:{width,height},hasTouch:width<1100,isMobile:width<1100,locale:'en-US',serviceWorkers:'block'});
     try{
      const errors=[];
      ctx.on('weberror',e=>errors.push(e.error().name));
      ctx.setDefaultTimeout(90000);
      await ctx.route('**/*',route=>route.request().method()==='GET'&&route.request().url().startsWith(origin+'/')?route.continue():route.abort());
      const page=await ctx.newPage();
      const reply=await page.goto(origin+'/');
      assert.equal(reply.status(),200);
      assert.equal(await page.locator('meta[name=caw-version]').getAttribute('content'),release.stamp);
      await page.locator('#gate[data-ready=true]').waitFor();
      await page.locator('#caw-intro').waitFor({state:'hidden'});
      if (key!=='vale'){
        await page.locator('#theme-toggle').click();
        await page.locator('.visions [data-preset="'+key+'"]').first().click();
        await page.locator('.theme-picker[open]').waitFor({state:'detached'});
      }
      await page.waitForFunction(k=>document.documentElement.dataset.theme===k,key);
      await page.locator('[data-scene-art]').first().evaluate(async el=>await el.decode());
      await page.evaluate(()=>document.fonts.ready);
      await page.waitForTimeout(480);
      const frame=await page.locator('#folio-frame').boundingBox();
      assert(frame&&frame.x>0&&frame.y>0&&Math.abs(width-frame.width-2*frame.x)<=1&&Math.abs(height-frame.height-2*frame.y)<=1);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
      assert.deepEqual(errors,[]);
      const name=(index?'after':'before')+'-'+site+'-'+width+'-'+key+'.jpg';
      await page.screenshot({path:join(out,name),animations:'disabled',quality:93});
      summary.shots.push({site,width,height,key,frame,name,edition:release.stamp});
      writeFileSync(join(out,'shots.json'),JSON.stringify(summary,null,2)+'\n');
     } finally {await ctx.close()}
    }
   }finally{if(worker.exitCode===null)worker.kill()}
  }
 }
 console.log('Compared',summary.shots.length,'local views.');
}finally{await browser.close()}
