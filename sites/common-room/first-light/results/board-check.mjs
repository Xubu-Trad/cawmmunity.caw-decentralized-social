// Capture only the public board directory after lazy images have decoded.
// No account, feed, personal data or remote media. Never follow a sign-in link.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';

const [folder,output]=process.argv.slice(2);
const build=JSON.parse(readFileSync(resolve(folder,'build.json')));
const expected=build.builds.tech.files;
const pw=createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright');
const origin='https://cawmmunity.tech';
const digest=b=>createHash('sha256').update(b).digest('hex');
const browser=await pw.chromium.launch({headless:true,executablePath:process.env.CAW_BROWSER||undefined,
  args:['--no-first-run','--disable-background-networking']});
try{
  mkdirSync(output);
  const ctx=await browser.newContext({locale:'ja',viewport:{width:820,height:1180},isMobile:true,
    deviceScaleFactor:1,hasTouch:true,serviceWorkers:'block'});
  const requests=new Map(),failures=[];
  await ctx.route('**/*',async route=>{
    const r=route.request(),u=new URL(r.url());
    if(['blob:','data:'].includes(u.protocol))return route.continue();
    if(u.origin!==origin||r.method()!=='GET'||/^\/(?:sign|auth|api\/)/.test(u.pathname)){
      failures.push('unexpected request');return route.abort();
    }
    return route.continue();
  });
  const p=await ctx.newPage();
  p.on('response',r=>{
    const u=new URL(r.url());
    if(u.origin===origin&&u.pathname.endsWith('.webp')){
      requests.set(u.pathname.slice(1),r);
    }
  });
  const first=await p.goto(origin+'/#boards',{waitUntil:'domcontentloaded'});
  assert.equal(first.status(),200);
  assert.equal(await p.locator('meta[name=caw-version]').getAttribute('content'),build.after);
  await p.locator('#preferred').selectOption('ja');
  await p.click('#first-language .coin-primary');
  await p.locator('#first-language').waitFor({state:'hidden'});
  if(await p.locator('#caw-intro[open]').count())await p.click('#skip-intro');
  await p.locator('#board-search').waitFor();
  const topics=p.locator('.reader-chapter a[data-topic] img[data-scene-topic]');
  const headings=p.locator('.reader-chapter h2 img[data-scene-topic]');
  const all=p.locator('img[data-scene-topic]');
  assert.equal(await topics.count(),29);
  assert.equal(await headings.count(),5);
  const files=[];
  for(const el of await all.all()){
    await el.scrollIntoViewIfNeeded();
    const [name,width,height]=await el.evaluate(async n=>{
      await n.decode();
      const u=new URL(n.currentSrc);
      return [u.origin===location.origin?u.pathname.slice(1):'',n.naturalWidth,n.naturalHeight];
    });
    assert.ok(width&&height&&expected[name]&&requests.has(name),'artwork was not served');
    const r=requests.get(name);
    assert.equal(r.status(),200);
    assert.equal(digest(await r.body()),expected[name]);
    files.push({name,width,height,sha256:expected[name]});
  }
  assert.equal(files.length,35);
  assert.equal(new Set(files.map(r=>r.sha256)).size,files.length);
  await p.evaluate(async()=>{
    await document.fonts.ready;
    document.querySelector('.reader-chapter a[data-topic=feed]').scrollIntoView({block:'center',behavior:'instant'});
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
  });
  assert.equal(new URL(p.url()).hash,'#boards');
  assert.equal(await p.locator('.commons,.door-bar,article[data-note]').count(),0);
  assert.equal(await p.locator('html').getAttribute('lang'),'ja');
  assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1),false);
  assert.deepEqual(failures,[]);
  await p.screenshot({path:resolve(output,'tech-820-ja-boards.png'),caret:'initial'});
  writeFileSync(resolve(output,'boards.json'),JSON.stringify({checked:new Date().toISOString(),
    revision:build.revision,edition:build.after,browser:browser.version(),language:'ja',
    page:'boards',topics:29,chapters:5,banner:1,art:files},null,2)+'\n',{flag:'wx'});
  console.log('Verified all',files.length,'distinct public images before capture');
  await ctx.close();
}finally{await browser.close()}
