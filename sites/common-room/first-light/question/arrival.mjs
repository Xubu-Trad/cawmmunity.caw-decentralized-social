// First-visit landing regression at the point where Spanish text moved the heading.
// The script neither signs in nor uses a real clipboard.
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';

const [pair,out,mode='local',engine='chromium',only]=process.argv.slice(2);
const local=mode!=='public';
assert(['public','local'].includes(mode));
assert(['webkit','firefox','chromium'].includes(engine));
assert(!only||['tech','codes'].includes(only));
const build=JSON.parse(readFileSync(join(pair,'build.json')));
const library=createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright');
const browser=await library[engine].launch({headless:true,executablePath:process.env.CAW_BROWSER||undefined,
  ...(engine==='chromium'?{args:['--no-first-run','--disable-background-networking']}:{})});
mkdirSync(out,{recursive:true});
const record={engine,version:browser.version(),source:build.revision,mode,visits:[],writes:0};
const save=()=>writeFileSync(join(out,'result.json'),JSON.stringify(record,null,2)+'\n');
const steps=[
  // Same order as the six public observations on the Spanish guide.
  ['question-05','light',0],['question-05','light',450],['question-05','',0],
  ['question-05','light',450],['question-05','light',0],['question-05','dark',0]
];
async function visit(site,url,target,style,delay,index){
  const ctx=await browser.newContext({viewport:{width:375,height:730},reducedMotion:'reduce',
    acceptDownloads:false,deviceScaleFactor:1,locale:'es',serviceWorkers:'block',
    hasTouch:true,isMobile:engine!=='firefox'});
  const p=await ctx.newPage(),errors=[];
  p.on('pageerror',e=>errors.push(e.name));
  p.setDefaultTimeout(local?18000:38000);
  await ctx.route('**/*',r=>{
    const req=r.request(),u=new URL(req.url());
    if(['data:','blob:'].includes(u.protocol))return r.continue();
    if(!['GET','HEAD'].includes(req.method())){record.writes++;return r.abort()}
    if(u.origin!==url||/^\/(sign|auth)/.test(u.pathname))return r.abort();
    return r.continue();
  });
  try{
    assert.equal((await ctx.cookies()).length,0);
    const page=await p.goto(url+'/?theme=punk#'+target,{waitUntil:'domcontentloaded',timeout:65000});
    assert.equal(page.status(),200);
    assert.equal(await p.locator('meta[name=caw-version]').getAttribute('content'),build.after);
    await p.selectOption('#preferred','es');
    await p.click('#first-language .coin-primary');
    await p.locator('#first-language').waitFor({state:'hidden'});
    await p.waitForFunction(()=>document.documentElement.lang==='es');
    if(delay)await p.waitForTimeout(delay);
    if(style){
      await p.selectOption('#reading-mode',style,{force:true});
      await p.waitForFunction(v=>document.documentElement.dataset.reading===v,style);
    }
    // Never focus, scroll or select the heading before measuring where it landed.
    await p.waitForLoadState('load');
    const positions=await p.evaluate(async id=>{
      const mark=()=>{
        const r=document.querySelector('#'+id+' h2').getBoundingClientRect();
        return {top:Math.round(r.top),bottom:Math.round(r.bottom),height:innerHeight};
      };
      await document.fonts.ready;
      await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)));
      const first=mark();
      await new Promise(done=>setTimeout(done,400));
      return [first,mark()];
    },target);
    const visible=positions.every(({top,bottom,height})=>top>=0&&bottom>top&&bottom<height);
    record.visits.push({site,target,style,delay,positions,visible});save();
    if(index===0||!visible)await p.screenshot({path:join(out,site+'-'+index+'.png'),animations:'disabled'});
    assert(visible,'heading outside viewport');
    assert.deepEqual(errors,[]);assert.equal(record.writes,0);
    console.log(site,target,style||'illustrated',delay,positions[1].top);
  }finally{await ctx.close()}
}
async function check(site){
  let worker;
  try{
    let url='https://cawmmunity.'+site;
    if(local){
      worker=spawn(process.execPath,['--import',new URL('../local-reader/fixture-files.mjs',import.meta.url).href,
        fileURLToPath(new URL('../../../clear-light/preview.mjs',import.meta.url)),resolve(pair),'0',site],
        {windowsHide:true,stdio:['ignore','pipe','inherit'],env:{...process.env,CAW_PACK_CDN:'0'}});
      const [s]=await Promise.race([once(worker.stdout,'data'),once(worker,'exit').then(()=>{throw Error('preview stopped')})]);
      url=String(s).trim();assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(url));
    }
    const rows=site==='codes'?[...steps,['quickstart','light',0]]:[['question-05','light',0],['welcome','light',0]];
    for(const [i,row] of rows.entries())await visit(site,url,...row,i);
  }finally{if(worker&&worker.exitCode===null&&!worker.signalCode){const done=once(worker,'exit');worker.kill();await done}}
}
try{for(const z of (only?[only]:['tech','codes']))await check(z)}
finally{save();await browser.close()}
