// Browser test for the single-file handout. Only the file is opened.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import assert from 'node:assert/strict';
import {build} from './render.mjs';
import {exampleAmounts} from '../insert.mjs';
import {createHash} from 'node:crypto';

const [input,dest,engine='chromium']=process.argv.slice(2);
assert(input&&dest&&['chromium','webkit','firefox'].includes(engine));
const html=readFileSync(input,'utf8');
assert.equal(html,build(),'expected the exact file built by render.mjs');
assert(!/<(?:iframe|object|script|form|link|img|video|audio|base|embed|input|button)\b|\son\w+\s*=|hold.?em|poker|\/api\/|https:\/\/cawmmunity\./i.test(html));
const catalog=JSON.parse(readFileSync(new URL('../words.json',import.meta.url),'utf8'));
const headings=JSON.parse(readFileSync(new URL('./languages.json',import.meta.url),'utf8'));
const amounts=exampleAmounts(catalog);
const path=pathToFileURL(resolve(input)).href;
const rows=[],unexpected=[];
mkdirSync(dest);
const browser=await createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright')[engine].launch({
  executablePath:process.env.CAW_BROWSER||undefined,headless:true,...(engine==='chromium'?{args:['--disable-background-networking','--no-first-run']}:{} )
});
const facts={engine,version:browser.version(),sha256:createHash('sha256').update(html).digest('hex'),bytes:Buffer.byteLength(html),rows};
try {
  const c=await browser.newContext({viewport:{width:390,height:844},offline:true,acceptDownloads:false,serviceWorkers:'block',reducedMotion:'reduce'});
  const p=await c.newPage();
  p.setDefaultTimeout(8000);
  p.on('request',r=>{if(r.url().split('#')[0]!==path)unexpected.push('unexpected request')});
  p.on('pageerror',e=>unexpected.push(e.name));
  p.on('console',m=>{if(m.type()==='error')unexpected.push('browser error')});
  const only=async lang=>{
    const visible=p.locator('article:visible,nav:visible');
    assert.equal(await visible.count(),1);
    assert.equal(await visible.getAttribute('id'),lang);
    return visible;
  };
  await p.goto(path);
  await only('en');
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('href')),'#languages');
  await p.keyboard.press('Enter');
  await p.waitForURL(path+'#languages');
  const nav=await only('languages');
  assert.equal(await nav.getByRole('link').count(),29);
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('href')),'#en');
  await p.keyboard.press('Tab');
  assert.equal(await p.evaluate(()=>document.activeElement.getAttribute('href')),'#ja');
  await p.keyboard.press('Enter');
  await p.waitForURL(path+'#ja');
  await only('ja');
  await p.keyboard.press('Tab');await p.keyboard.press('Tab');
  assert(await p.evaluate(()=>document.activeElement.tagName==='SUMMARY'),'keyboard source access');
  await p.keyboard.press('Enter');
  await p.locator('#ja details[open]').waitFor();
  await p.keyboard.press('Space');
  await p.locator('#ja details[open]').waitFor({state:'detached'});
  await p.goBack();
  await only('languages');
  await p.goBack();
  await only('en');
  facts.keyboard=true;
  for(const [width,height] of [[320,700],[390,844],[820,1180],[1366,880]]){
    await p.setViewportSize({width,height});
    for(const [id,words] of Object.entries(catalog)){
      await p.goto(path+'#'+id);
      const leaf=await only(id);
      assert.equal(await leaf.getAttribute('dir'),headings[id].dir);
      assert.equal(await leaf.locator('h1').innerText(),words.title);
      assert.equal(await leaf.locator('.ask').innerText(),words.ask);
      assert.equal(await leaf.getByRole('columnheader').count(),3);
      assert.equal(await leaf.getByRole('rowheader').count(),2);
      assert.deepEqual(await leaf.locator('caption bdi,td bdi').allTextContents(),amounts[id]);
      assert.equal(await leaf.locator('.status').count(),id==='en'?0:1);
      const measure=async()=>leaf.evaluate(x=>{
        const list=[...x.querySelectorAll('a,h1,h2,p,td,th,summary,span.status,bdi')].filter(n=>n.getClientRects().length);
        const bounds=y=>y.getBoundingClientRect();
        const clipped=list.filter(y=>bounds(y).right>innerWidth+.5||bounds(y).left<-.5||y.scrollWidth>y.clientWidth+2&&y.clientWidth>0);
        const tiny=list.filter(y=>['SUMMARY','A'].includes(y.tagName)&&bounds(y).height<43.5);
        return {overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),clipped:clipped.map(y=>y.tagName),tiny:tiny.length,
          heading:Math.round(bounds(x.querySelector('h1')).top),prompt:Math.round(bounds(x.querySelector('.ask')).bottom),
          bottom:Math.round(bounds(x.querySelector('table')).bottom)};
      });
      const check=a=>assert(!a.clipped.length&&!a.overflow&&!a.tiny,[width,id,JSON.stringify(a)].join(' '));
      const short=await measure();check(short);
      assert(short.heading>=0&&short.prompt<height,[id,width,'question',JSON.stringify(short)].join(' '));
      const shot=async name=>p.screenshot({path:join(dest,id+'-'+width+'-'+name+'.png'),fullPage:true,animations:'disabled'});
      const keep=['ja','en','fa'].includes(id)&&[390,1366].includes(width);
      if(keep)await shot('question');
      await leaf.locator('summary').click();
      await leaf.locator('details[open] p').waitFor();
      check(await measure());
      const links=await leaf.locator('.refs a').evaluateAll(list=>list.map(n=>[n.href,n.rel]));
      assert.equal(links.length,3);
      for(const [i,[href,rel]]of links.entries()){
        assert.equal(href,'https://github.com/Xubu-Trad/cawmmunity.caw-decentralized-social/blob/4cf410c87dbffa1def5233d2b76cca84082c0922/sources/primary/manifesto-pinned.md?plain=1#'+['L54-L55','L118','L139'][i]);
        assert.equal(rel,'noreferrer noopener');
      }
      if(keep)await shot('sources');
      await leaf.locator('summary').click();
      await leaf.locator('details[open]').waitFor({state:'detached'});
      rows.push({id,width,height,...short});
    }
    const from=await only('sw');
    await from.locator('header a').click();
    await p.waitForURL(path+'#languages');
    const menu=await only('languages');
    assert(await menu.evaluate(n=>n.scrollWidth<=n.clientWidth+1));
    await menu.locator('a[href="#fa"]').click();
    await only('fa');
    console.log(width,'ok');
  }
  await c.close();
  assert.deepEqual(unexpected,[]);
  facts.unexpectedRequestsOrErrors=0;
  assert.equal(rows.length,116);
  writeFileSync(join(dest,'checks.json'),JSON.stringify(facts,null,2)+'\n',{flag:'wx'});
  console.log('PASS',rows.length,'language and size combinations, including the source notes');
}finally{await browser.close()}
