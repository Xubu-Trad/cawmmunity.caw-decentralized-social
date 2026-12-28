// Local-only input timing controls. Delay a real catalog until the visitor
// has pressed the native button. Do not synthesize a click in the page.
import assert from 'node:assert/strict';
export async function firstPress({site,origin,visit,result,record}){
  assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(origin));
  const [w,h,lang,other]=site==='codes'?[820,1180,'ja','es']:[360,780,'fa','ja'];
  let delay;
  const {p,ctx,languages,writes,failures}=await visit(origin,w,h,lang,false,true,
    path=>path.startsWith('/words-'+delay?.id+'-')?delay.hold:undefined);
  try{
    await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
    const dialog=p.locator('#first-language');
    const primary=dialog.locator('.coin-primary');
    await dialog.waitFor();
    await p.evaluate(()=>document.fonts.ready);
    async function test(id,drag){
      let release;
      const hold=new Promise(done=>release=done);
      delay={id,hold};
      await p.selectOption('#preferred',id);
      try {
        await dialog.locator('.door-hint[role=status]').waitFor();
        await primary.scrollIntoViewIfNeeded();
        const box=await primary.boundingBox();
        assert(box&&box.height>=42&&box.width>=42,'native confirmation size');
        const x=box.x+box.width/2, y=box.y+box.height*.78;
        await p.mouse.move(x,y);
        await p.mouse.down();
        const returned=p.waitForResponse(r=>r.url().startsWith(origin+'/words-'+id+'-'));
        release();
        const response=await returned;
        assert.equal(response.status(),200);
        await response.finished();
        await p.evaluate(async()=>{
          await document.fonts.ready;
          for(let i=0;i<8;i++)await new Promise(done=>requestAnimationFrame(done));
        });
        const pending=await primary.boundingBox();
        assert(pending&&['x','y','width','height'].every(k=>Math.abs(pending[k]-box[k])<=1),'moved while held');
        assert.equal(await dialog.locator('.door-hint[role=status]').count(),1,'preview should wait for release');
        assert.equal(await p.evaluate(()=>localStorage.getItem('caw.language.v1')),null);
        if(drag)await p.mouse.move(x,y-box.height,{steps:4});
        await p.mouse.up();
        await p.waitForFunction(id=>document.documentElement.lang===id,id);
        if(drag){
          assert(await dialog.isVisible(),'drag must not accept');
          assert.equal(await p.evaluate(()=>localStorage.getItem('caw.language.v1')),null);
        }else{
          await dialog.waitFor({state:'hidden'});
          assert.equal(await p.evaluate(()=>localStorage.getItem('caw.language.v1')),id);
        }
      } finally {delay=undefined;release()}
    }
    await test(other,true);
    await test(lang,false);
    assert.deepEqual(languages.map(([n,status])=>[n.split('-')[1],status]),[[other,200],[lang,200]]);
    assert.equal(writes(),0);
    assert.deepEqual(failures,[]);
    assert.deepEqual(await p.evaluate(()=>window.__testPolicy),[]);
    result.rows.push({site,w,h,lang,stablePress:true,dragPreservedPreview:other,confirmed:lang,
      reads:languages.length,writes:0});
    record();
    console.log(site,w,other,'drag kept open and',lang,'accepted with one release');
  } finally {await ctx.close()}
}
