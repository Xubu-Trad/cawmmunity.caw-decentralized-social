// Read-only check of the left and right gutters on the pinned fictional
// page. Compare each captured screen boundary with the same document rows
// inside a regular scrolled viewport. No screenshots are saved.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const leaf=resolve(process.argv[2]),stat=lstatSync(leaf);
assert(stat.isFile()&&stat.nlink===1&&stat.size===57308);
const bytes=readFileSync(leaf),url=pathToFileURL(leaf).href;
const digest=createHash('sha256').update(bytes).digest('hex');
assert.equal(digest,'c1fa441fa29373e51477f590bd64e13d84ed5e8311e2efae39a9eeb804aee65b');
const pw=createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright');
const browser=await pw.firefox.launch({headless:true,executablePath:process.env.CAW_BROWSER||undefined});
const screens=[];
try{
  for(const [width,height] of [[390,844],[820,1180],[1440,900],[320,720]]){
    const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<=820,
      deviceScaleFactor:1,offline:true,serviceWorkers:'block',acceptDownloads:false,reducedMotion:'reduce',locale:'en-US'});
    try{
      let otherRequests=0;
      await ctx.route('**/*',r=>{
        if(r.request().url()===url&&r.request().method()==='GET'&&r.request().isNavigationRequest())return r.continue();
        otherRequests++;
        return r.abort();
      });
      const p=await ctx.newPage(),probe=await ctx.newPage();
      await p.goto(url);
      await p.locator('#card-3').waitFor();
      const fullHeight=await p.evaluate(async()=>{
        await document.fonts.ready;
        return document.documentElement.scrollHeight;
      });
      const rows=[];
      for(let y=height;y<fullHeight;y+=height)rows.push(y);
      assert(rows.length>0);
      // Read two neighboring rows at the edges of a screenshot in a
      // separate blank page. Report the largest absolute RGB channel step.
      const sample=async(png,ys,h)=>probe.evaluate(async({input,ys,w,h})=>{
        const bitmap=await createImageBitmap(new Blob([Uint8Array.from(atob(input),c=>c.charCodeAt(0))],{type:'image/png'}));
        if(bitmap.width!==w||bitmap.height!==h)throw Error('capture dimensions');
        const canvas=document.createElement('canvas');
        canvas.width=w;canvas.height=h;
        const c=canvas.getContext('2d');
        c.drawImage(bitmap,0,0);
        bitmap.close();
        return ys.map(y=>{
          if(y<1||y>=h)throw Error('outside image');
          return [2,w-3].map(x=>{
            const pixel=c.getImageData(x,y-1,1,2).data;
            return Math.max(...[0,1,2].map(i=>Math.abs(pixel[i]-pixel[i+4])));
          });
        });
      },{input:png.toString('base64'),ys,w:width,h});
      const full=await sample(await p.screenshot({fullPage:true}),rows,fullHeight);
      const scroll=[];
      for(const row of rows){
        const top=await p.evaluate(async y=>{
          scrollTo(0,y);
          await new Promise(ok=>requestAnimationFrame(()=>requestAnimationFrame(ok)));
          return scrollY;
        },row-Math.floor(height/2));
        assert(top>0);
        const [diff]=await sample(await p.screenshot(),[row-top],height);
        scroll.push(diff);
      }
      assert.equal(otherRequests,0);
      screens.push({width,height,fullHeight,rows,full,scroll,otherRequests});
    }finally{await ctx.close()}
  }
  console.log(JSON.stringify({firefox:browser.version(),digest,screens}));
}finally{await browser.close()}
