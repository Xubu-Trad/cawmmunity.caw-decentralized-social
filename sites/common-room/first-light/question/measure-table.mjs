// Verify the shipped vocabulary in an offline, temporary browser context.
import assert from 'node:assert/strict';
import {exampleAmounts} from './insert.mjs';
import {readFileSync,writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {resolve,join} from 'node:path';
const [pair,output,engine='chromium']=process.argv.slice(2);
assert(['chromium','firefox','webkit'].includes(engine));

const read=(file)=>readFileSync(new URL(file,import.meta.url),'utf8');
const words=JSON.parse(read('words.json'));
const amounts=exampleAmounts(words);
const sheet=read('question.css'),section=read('question.html');
const css=readFileSync(join(resolve(pair),'cawmmunity.tech','public','reading.css'),'utf8');
assert(css.includes(sheet.trim()));
const lib=createRequire(import.meta.url)(process.env.CAW_PLAYWRIGHT||'playwright');
const stamp=JSON.parse(readFileSync(join(resolve(pair),'build.json')));
assert.equal(Object.keys(words).length,29);
for(const site of ['codes','tech']){
  const dir=join(resolve(pair),'cawmmunity.'+site,'public');
  assert.equal(readFileSync(join(dir,'reading.css'),'utf8'),css);
  const app=readFileSync(join(dir,'i-social.js'),'utf8');
  assert(app.includes(JSON.stringify(words))&&app.includes(JSON.stringify(amounts)));
  assert(readFileSync(join(dir,'index.html'),'utf8').includes(section.trim()));
}
const browser=await lib[engine].launch({headless:true,executablePath:process.env.CAW_BROWSER||undefined,
  ...(engine==='chromium'?{args:['--no-first-run','--disable-background-networking']}:{} )});
const runs={engine,version:browser.version(),source:stamp.revision,languages:Object.keys(words).length,cases:[]};
try{
 const ctx=await browser.newContext({viewport:{width:375,height:730},acceptDownloads:false,serviceWorkers:'block'});
 await ctx.setOffline(true);await ctx.route('**/*',r=>r.abort());
 const page=await ctx.newPage();
 await page.setContent('<!DOCTYPE html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'"><body>'+section.repeat(29)+'</body>');
 await page.addStyleTag({content:css});
 await page.evaluate(([w,figures])=>{
  const all=document.querySelectorAll('#question-05');
  for(const [i,[lang,text]]of Object.entries(w).entries()){
    const root=all[i];
    root.lang=lang;root.dir=['ar','fa','ur','he'].includes(lang)?'rtl':'ltr';
    for(const el of root.querySelectorAll('[data-q5]'))el.textContent=text[el.dataset.q5];
    root.querySelectorAll('caption bdi,td bdi').forEach((node,j)=>{node.textContent=figures[lang][j]});
    root.style.width='90vw';
    root.style.marginInline='auto';
  }
 },[words,amounts]);
 const inspect=()=>page.evaluate(()=>{
  const results={split:[],over:[],values:[]};
  function assertTerm(x){if(x.children.length||x.firstChild?.nodeType!==Node.TEXT_NODE)throw Error('expected text only')}
  for(const c of document.querySelectorAll('#question-05')){
    const labels=c.querySelectorAll('thead th,tbody th span,td bdi,th bdi,caption bdi');
    if(labels.length!==12)throw Error('incomplete table');
    for(const h of labels){
      const s=h.textContent;assertTerm(h);
      // Other scripts have different breaks. Check bounds and amounts in every language.
      const terms=h.tagName==='BDI'?[{0:s,index:0}]:[...s.matchAll(/[\p{Script=Latin}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Hebrew}]+/gu)];
      for(const t of terms){
        const r=new Range();
        r.setStart(h.firstChild,t.index);r.setEnd(h.firstChild,t.index+t[0].length);
        const rects=Array.from(r.getClientRects()).filter(q=>q.width>1);
        if(rects.length>1&&Math.abs(rects[0].top-rects.at(-1).top)>4){
          (h.tagName==='BDI'?results.values:results.split).push(c.lang+' '+t[0]);
        }
      }
    }
    const r=c.querySelector('.fl-example').getBoundingClientRect(),t=c.querySelector('table').getBoundingClientRect();
    if(r.left-t.left>1||t.right-r.right>1||c.scrollWidth-c.clientWidth>1)results.over.push(c.lang);
  }
  return results;
 });
   for(const mode of ['','light']){
     await page.evaluate(m=>{if(m)document.documentElement.dataset.reading=m;else delete document.documentElement.dataset.reading},mode);
     for(const width of [320,334,360,361,375,430,768,841,1024,1366]){
       await page.setViewportSize({width,height:800});
       const result=await inspect();
       runs.cases.push({mode,width,...result});
     }
   }
 console.log(engine,runs.languages,'languages',runs.cases.length,'layouts');
 writeFileSync(output,JSON.stringify(runs,null,2)+'\n',{flag:'wx'});
 for(const item of runs.cases)assert.deepEqual([...item.over,...item.split,...item.values],[]);
}finally{await browser.close()}
