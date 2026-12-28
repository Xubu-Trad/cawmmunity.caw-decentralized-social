// This path uses only local preferences and public GETs, even on the real hosts.
// Never collect a public post, profile or login URL in these results.
import assert from 'node:assert/strict';

const settle=p=>p.evaluate(async()=>{
  await document.fonts.ready;
  await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
});

// The text alone is insufficient. An all-capitals face can render it
// incorrectly while the DOM text, tap target and header layout still pass.
export async function checkWordmark(p){
  const label=await p.evaluate(()=>{
    if(document.body.dataset.entrance!=='tech')return null;
    const a=document.querySelector('#gate .brand');
    const faces=[a,a.querySelector('span')].map(node=>{
      const s=getComputedStyle(node);
      return [s.fontFamily.split(',')[0].replace(/["']/g,'').trim(),s.fontVariantCaps,s.textTransform];
    });
    return {name:a.textContent.trim(),faces};
  });
  if(label)assert.deepEqual(label,{name:'cawmmunity.tech',
    faces:[['Lora','normal','none'],['Lora','normal','none']]},'Keep the lowercase public wordmark');
}

export async function readingControl({p,room,snap,name,checks}) {
  const plain=p.locator('#plain-toggle');
  const look=await p.evaluate(()=>cawLanguage.message('seal.plain'));
  async function mode(value) {
    await p.waitForFunction(v=>(document.documentElement.dataset.reading||'art')===v,value);
    await settle(p);
    await room(p);
    await checkWordmark(p);
    assert.equal(await plain.getAttribute('aria-pressed'),String(value!=='art'));
    assert.equal(await plain.textContent(),look);
    assert.equal(await p.locator('.theme-picker #paper-mode').inputValue(),value);
    assert.equal(await p.locator('#reading-mode').inputValue(),value);
    const rect=await plain.boundingBox();
    assert(rect&&rect.width>=43&&rect.height>=43);
    return [rect.x+rect.width/2,rect.y+rect.height/2].map(n=>Math.round(n));
  }
  const start=await mode('art');
  const positions=[start];
  await plain.click();
  positions.push(await mode('dark'));
  await snap(p,name+'-plain');
  await p.locator('#theme-toggle').click();
  await p.locator('.theme-picker[open] #paper-mode').selectOption('light');
  await settle(p);
  await room(p);
  await p.keyboard.press('Escape');
  await p.locator('.theme-picker').waitFor({state:'hidden'});
  positions.push(await mode('light'));
  await plain.focus();
  await p.keyboard.press('Space');
  positions.push(await mode('art'));
  await plain.click();
  positions.push(await mode('light'));
  await plain.click();
  positions.push(await mode('art'));
  assert.equal(await p.locator('#gate #paper-mode').count(),0);
  const drift=Math.max(...positions.map(pos=>Math.max(...pos.map((n,i)=>Math.abs(n-start[i])))));
  assert(drift<=2,'Plain moved '+JSON.stringify(positions));
  checks.plain={drift,pressed:true,themeControls:true,lastPaper:true};
}

export async function journalRoutes({p,room,snap,name,local,checks,help}){
  const rail=p.locator('.reader-tabs[data-access="nav.journal"]');
  const sign=p.locator('.door-bar a[href^="/signin-with-chatgpt"]');
  const publicRoutes=['#journal','#journal/general','#journal/threads','#journal/samples'];
  const turns=[];
  for(const route of ['#journal','#journal/general','#journal','#journal/samples','#journal/threads','#journal/samples','#journal']){
    if(turns.length)await rail.locator('a[href="'+route+'"]').click();
    await p.waitForFunction(r=>location.hash===r,route);
    await rail.locator('a[aria-current="page"][href="'+route+'"]').waitFor();
    await settle(p);
    await room(p);
    assert.deepEqual(await rail.locator('a:visible').evaluateAll(as=>as.map(a=>a.getAttribute('href'))),publicRoutes);
    assert.equal(await rail.locator('[aria-current]').count(),1);
    const samples=route==='#journal/samples';
    assert.equal(await p.locator('.reader-tabs[data-access="feed.samples"]:visible').count(),Number(samples));
    if(!samples) {
      // The rail is painted before the feed returns. A guest can read the
      // tabs while the page still shows feed.loading. Never retry a completed
      // render with a missing link or accept an offline or personal view.
      const loading=p.locator('[role="status"][data-msg="feed.loading"]');
      const pending=await loading.isVisible();
      if(pending) {
        console.log('waiting for Journal guest view',name,route);
        await loading.waitFor({state:'hidden',timeout:15000});
      }
      assert.equal(await p.locator('.door-bar[data-member="guest"]').count(),1);
      assert.equal(await p.locator('.door-bar:not([data-member="guest"]),.door-bar a[href^="/signout-"],.commons [data-act=erase],.commons [data-act=publish]').count(),0);
      assert.equal(await sign.count(),1);
      const url=new URL(await sign.getAttribute('href'),'https://cawmmunity.tech');
      assert.equal(url.searchParams.get('return_to'),'/'+route);
    }else{
      assert.equal(await p.locator('.commons').count(),0);
      assert.equal(await p.locator('.door-bar').count(),0);
    }
    if(route==='#journal/general'){
      assert.equal(await p.locator('.reading-column a.return-to-boards[href="#boards"]:visible').count(),1);
      assert.equal(await p.locator('.door-picker').textContent(),help);
    }
    if(local&&!turns.includes(route)&&[publicRoutes[1],publicRoutes[3]].includes(route)){
      await rail.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      await settle(p);
      await snap(p,name+'-'+route.split('/')[1]);
    }
    turns.push(route);
  }
  checks.tabs={visits:turns.length,returnLink:true,samplesSeparate:true,accountHint:true};
}

// Use an extra tab of the fictional local account. Even the existing fixture
// cookie must not be sufficient to read that account through a copied return.
export async function checkGuestLinks(p,origin) {
  assert(/^http:\/\/127\.0\.0\.1:[0-9]+$/.test(origin));
  const before=await p.locator('.door-bar a[href^="/signin-with-chatgpt"]').getAttribute('href');
  const fallback=new URL(before,origin).searchParams.get('return_to');
  assert.equal(fallback,'/#journal');
  const guest='.door-bar[data-member="guest"]';
  for(const kind of ['copied','expired','duplicate']){
    // Deliberately invented marker on loopback only. It never leaves this test.
    const marker=await p.evaluate(kind=>{
      const id=crypto.randomUUID(),key='caw.journal.return.2';
      sessionStorage.removeItem(key);
      if(kind!=='copied')sessionStorage.setItem(key,JSON.stringify({marker:id,window:1,
        at:Date.now()-(kind==='expired'?301000:0),end:localStorage.getItem('caw.journal.forget.1')||''}));
      return id;
    },kind);
    const link=new URL('/',origin);
    link.searchParams.set('journal-entry',marker);
    if(kind==='duplicate')link.searchParams.append('journal-entry',marker);
    link.hash='journal/general';
    await p.goto(link.href,{waitUntil:'load'});
    if(kind==='expired') {
      await p.locator('dialog[data-sign-in-retry][open]').waitFor();
      await p.keyboard.press('Escape');
    }
    await p.locator(guest).waitFor();
    await settle(p);
    assert.equal(await p.locator('[data-local-continue], .door-bar a[href^="/signout-"], [data-act=export], [data-act=erase]').count(),0);
    assert(await p.evaluate(()=>!sessionStorage.getItem('caw.journal.return.2')&&!new URL(location.href).searchParams.has('journal-entry')));
    assert.equal(await p.locator('.door-bar a[href^="/signin-with-chatgpt"]').getAttribute('href'),'/signin-with-chatgpt?return_to=%2F%23journal%2Fgeneral');
    assert.deepEqual(await p.evaluate(()=>window.__testPolicy),[]);
  }
}
