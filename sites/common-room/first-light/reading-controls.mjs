// Check the real language names on both sides of the Plain switch.
// This uses the local pair only. Results contain geometry and language codes.
import assert from 'node:assert/strict';
import {checkWordmark} from './wayfinding.mjs';

const controls=async p=>{
  await checkWordmark(p);
  return measure(p);
};
const measure=p=>p.evaluate(async()=>{
  await document.fonts.ready;
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const boxes=[];
  for(const target of ['#gate .choose-language','#gate #theme-toggle','#gate #plain-toggle']){
    const node=document.querySelector(target);
    const {x,y,height:h,width:w,right}=node.getBoundingClientRect();
    const overlap=boxes.some(a=>a.x+a.w>x+1&&a.x<right-1&&a.y+a.h>y+1&&a.y<y+h-1);
    const clip=Math.max(node.scrollWidth-node.clientWidth,node.scrollHeight-node.clientHeight);
    boxes.push({x,y,w,h,overlap,clip,off:Math.max(0,-x,right-innerWidth)});
  }
  return {boxes,over:document.documentElement.scrollWidth-innerWidth};
});

export async function checkHeader({all,launched,visit,first,choose,result,record,width}){
  assert.equal(result.mode,'local');
  assert.equal(all.length,29);
  assert.equal(new Set(all).size,all.length);
  const dims=[[320,720],[390,844],[820,1180],[1440,900]];
  const tests=width?dims.filter(([w])=>String(w)===width):dims;
  assert(tests.length,'Pass 320, 390, 820 or 1440, or omit the width to test all.');
  for(const site of ['tech','codes'])await launched(site,async origin=>{
    assert(/^http:\/\/127\.0\.0\.1:[0-9]+$/.test(origin));
    for(const [w,h] of tests){
      // One clean context per size. No reliance on mobile emulators resizing.
      const {p,ctx,failures,writes}=await visit(origin,w,h,'en');
      try{
        await first(p,origin,'','en');
        if(await p.locator('#caw-intro[open]').count())await p.click('#skip-intro');
        const plain=p.locator('#plain-toggle');
        for(const lang of all){
          if(await p.evaluate(()=>document.documentElement.lang)!==lang)await choose(p,lang);
          await p.evaluate(()=>scrollTo({left:0,top:0,behavior:'instant'}));
          const art=await controls(p);
          await plain.click();
          await p.waitForFunction(()=>document.documentElement.dataset.reading);
          const paper=await controls(p);
          assert.equal(await plain.getAttribute('aria-pressed'),'true');
          await plain.click();
          await p.waitForFunction(()=>!document.documentElement.dataset.reading);
          const again=await controls(p);
          assert.equal(await plain.getAttribute('aria-pressed'),'false');
          const a=art.boxes.at(-1);
          const drift=Math.max(...[paper,again].map(view=>{
            const b=view.boxes.at(-1);
            return Math.max(Math.abs(a.x+a.w/2-b.x-b.w/2),Math.abs(a.y+a.h/2-b.y-b.h/2));
          }));
          const views=[art,paper,again];
          const boxes=views.flatMap(v=>v.boxes);
          const minimum=Math.min(...boxes.map(b=>Math.min(b.w,b.h)));
          const over=Math.max(0,...views.map(v=>v.over),...boxes.map(b=>b.off));
          const clip=Math.max(...boxes.map(b=>b.clip));
          const overlaps=boxes.filter(b=>b.overlap).length;
          const row={site,w,h,lang,drift,minimum,clip,over,overlaps};
          result.rows.push(row);
          assert.equal(writes(),0);
          assert.deepEqual(failures,[]);
          assert.deepEqual(await p.evaluate(()=>window.__testPolicy),[]);
          if(drift>2||minimum<43.5||over>1||overlaps||clip>2){
            record();
            assert.fail('Header moved or clipped '+JSON.stringify({row,views}));
          }
        }
        record();
        console.log(site,w,all.length,'languages in both modes and back');
      }finally{await ctx.close()}
    }
  });
  assert.equal(result.rows.length,2*all.length*tests.length);
}
