// Exercise only presentation controls. No live login, post, model or draft.
import assert from 'node:assert/strict';
import {themes} from './scenes8.mjs';

export async function galleryVisit({site,origin,viewport,visit,first,room,snap,record,result,note,local,engine,outage=false,onDemandCovers=[]}){
  if(outage)assert(local);
  const delivery=outage?'cover':'verified';
  const [w,h,lang]=viewport;
  const {p,ctx,writes,failures}=await visit(origin,w,h,lang);
  const path='library-'+site+'-'+w+'-'+lang;
  const sceneRequests=new Map(),coverRequests=new Map(),bad=[];
  p.on('response',res=>{
    const file=new URL(res.url()).pathname.slice(1);
    if(!/-(?:roseglass|northlight)(?:-|\.)/.test(file))return;
    if(res.status()!==200||res.headers()['content-type']!=='image/webp')bad.push('image response');
    if(res.headers()['x-caw-art']==='cover'&&res.headers()['cache-control']!=='no-store')bad.push('cached substitute');
    if(/^(?:plate|leaf)-/.test(file))sceneRequests.set(file,res.headers()['x-caw-art']);
    else{
      const theme=themes.find(k=>file.endsWith('-'+k+'.webp'));
      const expected=onDemandCovers.includes(theme)?delivery:undefined;
      const actual=res.headers()['x-caw-art'];
      if(!theme||actual!==expected)bad.push('wrong cover delivery '+file);
      coverRequests.set(file,actual||'embedded');
    }
  });
  async function loaded(selector,prefix){
    const art=p.locator(selector).first();
    await art.waitFor({state:'visible'});
    await art.scrollIntoViewIfNeeded();
    await p.waitForFunction(({selector,prefix})=>{
      const img=document.querySelector(selector);
      return img?.complete&&img.naturalWidth>0&&new URL(img.src).pathname.startsWith('/'+prefix);
    },{selector,prefix});
    await art.evaluate(el=>el.decode());
    return art;
  }
  async function library(){
    await p.locator('#theme-toggle').click();
    const more=p.locator('.r-more-themes');
    if(await more.getAttribute('aria-expanded')!=='true')await more.click();
    await p.locator('.r-library .library-source').waitFor();
    assert.equal(await p.locator('.library-source').textContent(),note[lang][3]);
    assert.equal(await p.locator('.r-library [data-preset]').count(),7);
    assert.equal(await p.locator('.theme-picker [data-preset]').count(),19);
    assert(await p.locator('dialog.theme-picker').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
    const presets=p.locator('.r-library [data-preset]');
    await presets.last().scrollIntoViewIfNeeded();
    await presets.evaluateAll(rows=>Promise.all(rows.map(row=>{
      const image=row.querySelector('img'); image.loading='eager'; return image.decode();
    })));
  }
  async function trigger(theme){
    await p.locator('.r-library [data-preset='+theme+']').click();
    await p.locator('dialog.theme-picker').waitFor({state:'hidden'});
    await p.waitForFunction(t=>document.documentElement.dataset.theme===t,theme);
    const hero=await loaded('[data-scene-art]',site+'-'+theme);
    const img=await hero.evaluate(n=>[n.naturalWidth,n.naturalHeight]);
    if(!outage||!onDemandCovers.includes(theme))assert(img[0]>=1200&&img[1]>=400);
    else assert(img[0]>0&&img[1]>0);
    assert.equal(await p.evaluate(()=>JSON.parse(localStorage.getItem('caw.illustrations.v1')).active),theme);
    assert.equal(new URL(p.url()).searchParams.get('theme'),theme);
    await p.evaluate(()=>scrollTo({top:0,behavior:'instant'}));
    await p.evaluate(()=>document.fonts.ready);
    await room(p);
    await snap(p,path+'-'+theme);
    return img;
  }
  let step='arrival';
  try{
    await first(p,origin,'',lang);
    if(await p.locator('#caw-intro[open]').count())await p.click('#skip-intro');
    assert.equal(sceneRequests.size,0);
    assert.equal(coverRequests.size,0,'No optional artwork before opening the library');
    const rows=[];
    for(const theme of themes){
      step=theme+' picker';
      await library();
      if(theme===themes[0])await snap(p,path+'-choices');
      const image=await trigger(theme);
      assert.equal(await p.locator('canvas.motion-sky').count(),0);
      const motion=engine==='chromium'&&lang==='en';
      if(motion){
        step=theme+' reactive motion';
        await p.emulateMedia({reducedMotion:'no-preference'});
        const sky=p.locator('canvas.motion-sky');
        await sky.waitFor();
        await p.waitForFunction(()=>document.querySelector('canvas.motion-sky')?.width>0);
        const rect=await sky.boundingBox();
        await p.mouse.click(rect.x+rect.width*.76,rect.y+rect.height*.42);
        const toggle=p.locator('.motion-toggle');
        await toggle.click();
        assert(await p.evaluate(()=>document.documentElement.hasAttribute('data-motion-paused')));
        await toggle.click();
        assert(!await p.evaluate(()=>document.documentElement.hasAttribute('data-motion-paused')));
        await p.emulateMedia({reducedMotion:'reduce'});
        await sky.waitFor({state:'detached'});
      }
      step=theme+' optional scenes';
      const extra=await loaded('.passage img','plate-'+theme+'-');
      const file=await extra.evaluate(n=>new URL(n.src).pathname.slice(1));
      assert.equal(sceneRequests.get(file),delivery,file);
      if(site==='tech'){
        for(const name of ['journal','boards']){
          step=theme+' '+name;
          await p.evaluate(dest=>location.hash='#'+dest,name);
          await loaded('.reader:not([hidden]) .reader-banner img',name+'-'+theme);
          await room(p);
          if(local)await snap(p,path+'-'+theme+'-'+name);
          if(name==='boards'){
            const plate=await loaded('.reader:not([hidden]) a[data-topic] img','plate-'+theme+'-');
            const key=await plate.evaluate(n=>new URL(n.src).pathname.slice(1));
            assert.equal(sceneRequests.get(key),delivery,key);
          }
        }
        await p.evaluate(()=>{location.hash=''});
        await p.locator('[data-scene-art]').first().waitFor();
      }
      step=theme+' persistence';
      await p.goto(origin+'/',{waitUntil:'domcontentloaded'});
      await loaded('[data-scene-art]',site+'-'+theme);
      assert.equal(await p.getAttribute('html','data-theme'),theme);
      assert.equal(await p.getAttribute('html','lang'),lang);
      if(await p.locator('#caw-intro[open]').count())await p.click('#skip-intro');
      rows.push({theme,image,motion,optional:file});
    }
    for(const key of themes)for(const role of site==='tech'?['tech','journal','boards']:['codes']){
      const file=role+'-'+key+'.webp';
      assert.equal(coverRequests.get(file),onDemandCovers.includes(key)?delivery:'embedded',file);
    }
    assert.deepEqual(bad,[]);
    assert.equal(writes(),0);
    assert.deepEqual(failures,[]);
    const reports=await p.evaluate(()=>window.__testPolicy);
    assert.deepEqual(reports.filter(([k,v])=>local||k!=='script-src-elem'||v!=='inline'),[]);
    assert([...sceneRequests.values()].every(v=>v===delivery));
    result.rows.push({site,w,h,lang,choices:19,shelf:7,covers:Object.fromEntries(coverRequests),scenes:sceneRequests.size,writes:0,rows});
    record();
    console.log('art',site,w,lang,sceneRequests.size,delivery);
  }catch(err){
    console.error(path,step,err.message.slice(0,175));
    if(local)await snap(p,path+'-failure').catch(()=>{});
    throw err;
  }finally{await ctx.close()}
}
