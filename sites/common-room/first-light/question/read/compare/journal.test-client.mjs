// Exercise the optional invitation in the genuine Journal client,
// substituting only a fixed public response and the in-memory review changes.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {readFileSync,realpathSync,lstatSync,mkdirSync,writeFileSync} from 'node:fs';
import {resolve,join,extname} from 'node:path';
import {preview,base} from './journal-card.mjs';

const [pair,out,engine='chromium']=process.argv.slice(2);
assert(pair&&out&&['chromium','firefox','webkit'].includes(engine));
const original=JSON.parse(readFileSync(resolve(pair,'build.json')));
assert.equal(original.revision,base);
const dir=realpathSync(resolve(pair,'cawmmunity.tech/public'));
const bytes=name=>{
  assert(/^[a-zA-Z0-9._-]+$/.test(name)&&!name.includes('..'));
  assert(Object.hasOwn(original.builds.tech.files,name));
  const path=join(dir,name);
  assert(lstatSync(path).isFile()&&realpathSync(path)===path);
  const data=readFileSync(path);
  assert.equal(createHash('sha256').update(data).digest('hex'),original.builds.tech.files[name]);
  return data;
};
const js=bytes('i-social.js').toString(),css=bytes('first-light.css').toString();
const changes=preview(js,css);
assert.throws(()=>preview(js+' ',css));
assert.throws(()=>preview(js,css+' '));
assert.equal(original.builds.tech.files['review-questions.html'],undefined);
assert.deepEqual(Object.keys(changes),['i-social.js','first-light.css','review-questions.html']);
const mime={'.css':'text/css','.js':'text/javascript','.woff2':'font/woff2','.html':'text/html',
  '.svg':'image/svg+xml','.webp':'image/webp','.json':'application/json','.png':'image/png',
  '.ogg':'audio/ogg','.mp3':'audio/mpeg','.avif':'image/avif','.ico':'image/x-icon'};
const origin='http://127.0.0.1:50014';
const result={revision:base,engine,visits:[],writes:0,openConnections:0};
const api=createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright')[engine];
const browser=await api.launch({headless:true,executablePath:process.env.CAW_BROWSER||undefined,
  ...(engine==='chromium'?{args:['--disable-background-networking','--no-first-run']}:{})});
result.version=browser.version();
const rows=[[390,844,'ja'],[1366,880,'en'],[320,700,'en'],[844,390,'ja'],[820,1180,'ja'],[375,740,'es']];
async function visit(width,height,lang){
  const c=await browser.newContext({locale:lang,viewport:{width,height},serviceWorkers:'block',
    reducedMotion:'reduce',acceptDownloads:false,hasTouch:width<960,isMobile:width<960&&engine!=='firefox'});
  const errors=[];let reads=0;
  try{
    await c.route('**/*',async r=>{
      const req=r.request(),url=new URL(req.url());
      if(req.method()!=='GET'){result.writes++;return r.abort()}
      if(url.origin!==origin||!url.pathname.startsWith('/')){
        result.openConnections++;return r.abort();
      }
      if(url.pathname==='/api/flock'){
        reads++;
        const headers=req.headers();
        assert.equal(headers['x-caw-view'],'public');assert.equal(headers.cookie,undefined);
        return r.fulfill({headers:{'X-CAW-Request':headers['x-caw-request'],'Cache-Control':'no-store'},
          json:{me:null,signedIn:false,author:null,focus:null,posts:[],more:false}});
      }
      const key=url.pathname.slice(1)||'index.html';
      if(!Object.hasOwn(changes,key)&&!Object.hasOwn(original.builds.tech.files,key)){
        errors.push('unavailable asset '+key);return r.abort();
      }
      if(key==='review-questions.html'){
        assert(!req.headers().referer);assert.equal(url.search,'');
      }
      const body=Object.hasOwn(changes,key)?changes[key]:bytes(key);
      const type=mime[extname(key)]||'application/octet-stream';
      return r.fulfill({body,contentType:type+(type.startsWith('text/')?'; charset=utf-8':'')});
    });
    c.on('page',p=>p.on('pageerror',e=>errors.push(e.name+': '+e.message.slice(0,100))));
    const p=await c.newPage();
    p.setDefaultTimeout(8500);
    await p.goto(origin+'/');
    await p.selectOption('#preferred',lang);
    await p.click('#first-language .coin-primary');
    await p.locator('#first-language[open]').waitFor({state:'hidden'});
    await p.evaluate(()=>{location.hash='journal'});
    const refresh=p.locator('.live-heading button[data-act="refresh"]');
    const invite=p.locator('.line-question');
    try{await refresh.waitFor()}catch(e){console.log({errors,reads});throw e}
    assert.equal(await p.locator('html').getAttribute('lang'),lang);
    if(lang==='es')assert.equal(await invite.count(),0);
    else{
      await invite.waitFor();
      assert.equal(await invite.count(),1);
      assert(await invite.evaluate(n=>n.nextElementSibling.matches('.live-heading')));
      assert(await invite.evaluate(n=>n.scrollWidth<=n.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth+1));
      const link=invite.locator('a'),dismiss=invite.locator('button');
      for(const item of [link,dismiss])assert((await item.boundingBox()).height>=44);
      await invite.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));
      if(engine!=='webkit')await p.screenshot({path:join(out,width+'-'+lang+'-invitation.png'),caret:'initial'});
      const [q]=await Promise.all([c.waitForEvent('page',{timeout:8500}),link.click()]);
      q.setDefaultTimeout(7000);
      await q.locator('h1').waitFor();
      assert.equal(q.url(),origin+'/review-questions.html#'+lang+'-05');
      assert.equal(await q.locator('html').getAttribute('lang'),lang);
      assert(await q.evaluate(()=>!window.opener&&!document.referrer));
      assert.equal(await q.locator('h1').innerText(),lang==='ja'?'「いいね」の報酬は誰に？':'Who earns a like?');
      await q.locator('summary').first().click();
      assert.equal(await q.locator('blockquote[lang=en]').count(),4);
      assert.equal(await q.locator('.gloss[lang=ja]').count(),lang==='ja'?4:0);
      await q.locator('summary').first().click();
      await q.locator('.choice').first().click();
      await q.locator('#reason').fill('Local test words');
      await q.locator('.primary').click();
      assert((await q.locator('textarea').inputValue()).includes('Local test words'));
      assert(!await p.evaluate(()=>document.body.textContent.includes('Local test words')));
      await q.close();await p.bringToFront();
      await dismiss.click();
      assert.equal(await invite.count(),0);
      assert(await refresh.evaluate(el=>document.activeElement===el));
      const response=p.waitForResponse(r=>new URL(r.url()).pathname==='/api/flock');
      await refresh.click();await response;
      await refresh.waitFor();assert.equal(await invite.count(),0);
    }
    await p.evaluate(()=>{location.hash='journal/threads'});
    await p.waitForURL(/#journal\/threads$/);
    await refresh.waitFor();
    assert.equal(await invite.count(),0);
    assert.equal(result.writes,0);assert.equal(result.openConnections,0);assert.deepEqual(errors,[]);
    result.visits.push({width,height,lang,reads,invitation:lang!=='es'});
    console.log(width,lang,'ok');
  }finally{await c.close()}
}
try{
  mkdirSync(out);
  for(const row of rows)await visit(...row);
  writeFileSync(join(out,'checks.json'),JSON.stringify(result,null,2)+'\n',{flag:'wx'});
}finally{await browser.close()}
