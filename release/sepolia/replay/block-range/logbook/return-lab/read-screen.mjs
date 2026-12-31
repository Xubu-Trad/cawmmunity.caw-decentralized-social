// Developer check for ONE reproducible made-up screen. No server, secrets,
// archive inputs or user-selected HTML. Playwright is a test dependency only.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {lstatSync,readFileSync,realpathSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [path,engine,reportDir]=process.argv.slice(2);
assert(['chromium','firefox','webkit'].includes(engine));
const leaf=resolve(path),stat=lstatSync(leaf);
assert.equal(realpathSync(leaf),leaf);
assert(stat.isFile()&&stat.nlink===1&&stat.size===57308);
const bytes=readFileSync(leaf);
const expected='c1fa441fa29373e51477f590bd64e13d84ed5e8311e2efae39a9eeb804aee65b';
assert.equal(createHash('sha256').update(bytes).digest('hex'),expected);
const original=JSON.parse(Buffer.from(/<template id="view">([A-Za-z0-9+/=]+)<\/template>/.exec(bytes.toString('utf8'))[1],'base64'));
assert.equal(original.posts.length,2);
assert.equal(original.changes.length,2);
// Extract only the public JPEG literal. Never evaluate a source file or
// construct an image URL from the contents of a recovered post.
const fixture=readFileSync(new URL('../photo-example.mjs',import.meta.url),'utf8');
const jpeg=Buffer.from(/^export const sampleJPEG=Buffer\.from\('([A-Za-z0-9+/=]+)','base64'\);/m.exec(fixture)[1],'base64');
const jpegHash=createHash('sha256').update(jpeg).digest('hex');
const matching=original.posts.filter(x=>x.photo===jpegHash);
assert.equal(matching.length,1);
const attachment=matching[0].sequence;
const different=original.posts.find(x=>x.photo&&x.photo!==jpegHash).sequence;
const mode=process.env.CAW_SCREEN_MODE??'file';
assert(['file','route'].includes(mode));
const url=mode==='file'?pathToFileURL(leaf).href:'http://127.0.0.1/fictional';
const pw=createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright');
if(reportDir)mkdirSync(reportDir,{mode:0o700});
const browser=await pw[engine].launch({headless:true,...(engine==='chromium'?{chromiumSandbox:true}:{}),executablePath:process.env.CAW_BROWSER||undefined});
const report={engine,mode,version:browser.version(),example:expected,screens:[],physicalDevice:false,
  sourceAuthenticated:false,independentCustody:false,release:false};

const fit=p=>p.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1);
const amount=x=>{assert.equal(BigInt(x)%10n**18n,0n);return (BigInt(x)/10n**18n).toLocaleString('en-US')};
async function check(width,height){
  const ctx=await browser.newContext({viewport:{width,height},hasTouch:width<=820,
    deviceScaleFactor:1,offline:mode==='file',serviceWorkers:'block',acceptDownloads:false,reducedMotion:'reduce',locale:'en-US'});
  const p=await ctx.newPage();
  p.setDefaultTimeout(16000);
  let attempts=0,localImages=0,errors=0,step='local file';
  p.on('pageerror',()=>errors++);
  p.on('websocket',()=>attempts++);
  await ctx.route('**/*',r=>{
    if(r.request().url()===url&&r.request().method()==='GET'&&r.request().isNavigationRequest())
      return mode==='file'?r.continue():r.fulfill({body:bytes,contentType:'text/html; charset=utf-8'});
    // WPE WebKit also reports the local JPEG's blob URL to the router.
    // Only same-origin, non-navigation image reads may use that path.
    const q=r.request(),u=new URL(q.url());
    if(u.protocol==='blob:'&&u.origin===new URL(url).origin&&q.method()==='GET'&&
       !q.isNavigationRequest()&&q.resourceType()==='image'){
      localImages++;
      return r.continue();
    }
    attempts++;
    return r.abort();
  });
  const loc=s=>p.locator(s);
  try{
    await p.goto(url,{waitUntil:'load'});
    await loc('#card-3').waitFor();
    assert.equal(await loc('#view').count(),0);
    assert(await fit(p));
    step='credit and actual holder';
    assert.deepEqual(await loc('#record .balances dd').allTextContents(),[amount(original.credit),amount(original.stake)]);
    assert.equal(await loc('#record .wallet bdi').first().textContent(),original.owner);
    const shownPosts=await loc('#list article').count();
    assert.equal(shownPosts,original.posts.length);
    const missingImages=await loc('#list .media [role=status]').filter({hasText:'absent'}).count();
    assert.equal(missingImages,original.posts.length);
    const posts=async()=>{
      for(const row of original.posts){
        const card=loc('#card-'+row.sequence);
        assert.equal(await card.locator('.body').textContent(),row.body);
        assert.notEqual(row.originalWriter,original.owner);
        assert.deepEqual(await card.locator('.roles .wallet bdi').allTextContents(),[row.originalWriter,original.owner]);
        assert.equal(await card.locator('.media img').count(),0);
      }
    };
    await posts();
    if(reportDir)await p.screenshot({path:join(reportDir,'page-'+width+'.png'),fullPage:true});
    step='missing media';
    const failed=loc('#card-3 .media [role=status]');
    assert.match(await failed.textContent(),/absent/);
    await loc('#jpeg-3').setInputFiles({name:'incorrect.jpg',mimeType:'image/jpeg',buffer:Buffer.from('not a picture')});
    await p.waitForFunction(()=>document.querySelector('#card-3 .media [role=status]').textContent.includes('refused'));
    await posts();
    step='correct JPEG on another post';
    const present={name:'fixture.jpg',mimeType:'image/jpeg',buffer:jpeg};
    const panel=n=>loc('#card-'+n+' .media');
    await loc('#jpeg-'+different).setInputFiles(present);
    await panel(different).getByText('Image refused.',{exact:false}).waitFor();
    await posts();
    step='matching local image';
    const show=async()=>{
      await loc('#jpeg-'+attachment).setInputFiles(present);
      const img=panel(attachment).locator('img');
      await img.waitFor();
      const size=await img.evaluate(node=>[node.naturalWidth,node.naturalHeight]);
      assert(size.every(n=>n>0&&n<=1800));
      assert.equal(await panel(different).locator('img').count(),0);
      assert(await fit(p));
      return size;
    };
    const jpegSize=await show();
    assert.match(await panel(attachment).getByRole('status').textContent(),/matches this post/);
    await panel(attachment).getByRole('button',{name:'Detach',exact:true}).click();
    await posts();
    assert.equal(await loc('#jpeg-'+attachment).inputValue(),'');
    step='saved references';
    await loc('#coverage .crosscheck > summary').click();
    assert.match(await loc('#loss-count').textContent(),/2 \/ 2/);
    const saved=original.posts[0].bookmark;
    const other=saved.slice(0,-1)+(saved.endsWith('1')?'2':'1');
    await loc('#saved-links').fill([saved,other,saved].join('\n'));
    await loc('#compare-links').click();
    const compared=/(\d+) of (\d+) unique references matched.*lines 2/.exec(await loc('#checked-links').textContent());
    const matched=Number(compared[1]),unmatched=Number(compared[2])-matched;
    assert.deepEqual([matched,unmatched],[1,1]);
    assert.equal(await loc('#saved-links').inputValue(),'');
    await loc('#saved-links').fill('incomplete');
    await loc('#compare-links').click();
    assert.match(await loc('#checked-links').textContent(),/No lines checked/);
    assert(await fit(p));
    step='local name';
    await loc('#local-spelling').fill('nomatch');
    await loc('#check-name').click();
    assert.match(await loc('#local-result').textContent(),/No match/);
    await loc('#local-spelling').fill('mist');
    await loc('#check-name').click();
    assert.match(await loc('#local-result').textContent(),/@mist/);
    await loc('#forget-name').click();
    assert.equal(await loc('#local-spelling').inputValue(),'');
    assert.equal(await loc('.alias').count(),0);
    step='payment roles';
    await loc('#actions').click();
    const actions=await loc('#list article.action').count();
    assert.equal(actions,original.actions.length);
    for(const [idx,a] of original.actions.entries()){
      const card=loc('#list article.action').nth(idx);
      const roles=await card.locator('.roles .row').evaluateAll(ns=>Object.fromEntries(
        ns.map(n=>[n.querySelector('dt').textContent,(n.querySelector('.wallet bdi')||n.querySelector('dd')).textContent])));
      assert.equal(roles['Trial charge'],amount(a.charge)+' CAW');
      if(a.kind!=='like'&&a.kind!=='recaw')continue;
      const post=original.posts.find(q=>q.id===a.post);
      assert.equal(roles['Original writer'],post.originalWriter);
      assert.equal(roles['Recipient at action'],a.recipientAtAction);
      assert.equal(roles['Holder at recovery'],original.owner);
      assert.notEqual(a.recipientAtAction,original.owner);
      if(a.kind==='recaw')assert.notEqual(post.originalWriter,a.recipientAtAction);
    }
    assert(await fit(p));
    if(reportDir)await p.screenshot({path:join(reportDir,'effects-'+width+'.png'),fullPage:true});
    step='transfers';
    await loc('#changes').click();
    const transfers=await loc('#list article').count();
    assert.equal(transfers,original.changes.length);
    for(const [idx,x] of original.changes.entries()){
      const row=loc('#list article').nth(idx);
      assert.deepEqual((await row.locator('.wallet bdi').allTextContents()).slice(0,2),[x.from,x.to]);
      assert.equal(await row.locator('.roles dd').nth(2).textContent(),amount(x.credit)+' CAW');
      assert.equal(await row.locator('.roles dd').nth(3).textContent(),amount(x.stake)+' CAW');
    }
    assert(await fit(p));
    step='Japanese reading';
    await loc('#locale').click();
    assert.equal(await loc('html').getAttribute('lang'),'ja');
    assert.equal(await loc('#changes').textContent(),'譲渡');
    await loc('#posts').click();await posts();
    assert.equal(await loc('#card-3 .roles dt').first().textContent(),'投稿時の執筆者');
    assert(await fit(p));
    if(reportDir)await p.screenshot({path:join(reportDir,'ja-'+width+'.png'),fullPage:true});
    step='Japanese local image';
    assert.deepEqual(await show(),jpegSize);
    assert.match(await panel(attachment).getByRole('status').textContent(),/画像が投稿と一致しました/);
    step='reload';
    await p.reload({waitUntil:'load'});
    await posts();
    assert.equal(await loc('#local-spelling').inputValue(),'');
    assert.equal(attempts+errors,0);
    report.screens.push({width,height,posts:shownPosts,actions,transfers,missingImages,jpegSize,
      localImages,
      matched,unmatched,errors,otherRequests:attempts});
  }catch(e){
    console.error('Failed step',step,width,e.name,errors,attempts);
    throw e;
  }finally{await ctx.close()}
}
try{
  for(const [w,h] of [[390,844],[820,1180],[1440,900],[320,720]])await check(w,h);
  console.log(JSON.stringify(report));
}finally{await browser.close()}
