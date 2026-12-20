// Usage: node reading/tune.mjs PAIR_17 NEW_PAIR (preview|FULL_SOURCE_SHA)
// Requires both previous locked public inputs. Never opens the hosting checkout.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync,existsSync,cpSync,mkdirSync,readdirSync,lstatSync} from 'node:fs';
import {join,resolve,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';

const here=fileURLToPath(new URL('.',import.meta.url));
const [src,dest,id]=process.argv.slice(2);
assert.equal(process.argv.length,5);
assert(/^(?:preview|[0-9a-f]{40})$/.test(id),'source revision required');
const before='Reading 17 · The Common Room · 033a9d4811 · 2026-12-20';
const after='Reading 17.1 · The Common Room · '+id.slice(0,10)+' · 2026-12-20';
assert(!existsSync(dest),'use a fresh output directory');
const data=f=>readFileSync(join(here,f),'utf8');
const json=f=>JSON.parse(data(f));
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const old={
  codes:'5794931481add0fadf24c2ad795a6119ea05a3ed90c0effea5bd6e3b42521ebd',
  tech:'aed0bd105d10578501642c3093bb80dcfe6a61f131158fed24683502635e5d16'
};
function sub(s,a,b){
  const i=s.indexOf(a);
  if(!a||i===-1||s.lastIndexOf(a)!==i)throw Error('Expected exactly one input for '+a.slice(0,91));
  return s.slice(0,i)+b+s.slice(i+a.length);
}
const prev=JSON.parse(readFileSync(join(src,'build.json'),'utf8'));
assert.equal(prev.after,before);
const labels=['automatic','fallback','device','ready','unsupported','preparing'];
const languages=json('languages.json'),phrases=json('phrases.json');
assert.equal(Object.keys(languages).length,29);
assert.deepEqual(Object.keys(languages).sort(),Object.keys(phrases).sort());
for(const [id,list] of Object.entries(languages)){
  assert(/^[a-z]{2,3}(?:-Han[st])?$/.test(id));
  assert.equal(list.length,labels.length);
  assert.equal(phrases[id].length,12);
  for(const v of [...list,...phrases[id]])assert(typeof v==='string'&&v.trim()&&v.length<250&&!/[<>{}\x00-\x1f]/.test(v));
}
const catalog=[
  '      const added='+JSON.stringify(languages)+'[lang];',
  '      for (const [i,label] of '+JSON.stringify(labels)+'.entries())all["r."+label]=added[i];',
  '      phrases[lang]=Object.freeze([...words.map(k=>strings[k]),...pack.phrases,...'+JSON.stringify(phrases)+'[lang]]);'
].join('\n');
function room(s){
  const original="function translate(source,manualFrom,download=false,once=false){";
  s=sub(s,original,data('identify.js')+'\n'+data('options.js')+'\n'+original);
  s=sub(s,'dl.onclick=()=>translate(source,detected||manualFrom,true,true);',
          'dl.onclick=()=>translate(source,pick.value,true,true);');
  const a=s.indexOf('      if(!from){\n        if(!supported(lang))');
  const b=s.indexOf('      const pair={sourceLanguage:from,targetLanguage:target};',a);
  assert(a>0&&b>a&&b-a<1200);
  s=s.slice(0,a)+`      if(!from&&supported(lang)){
        try{
          if(await lang.availability()==='available'&&active()){
            detector=await lang.create(options);
            if(!active())return;
            const [best]=await detector.detect(original,options);
            if(Number.isFinite(best?.confidence)&&best.confidence>=.65&&best.detectedLanguage&&best.detectedLanguage!=='und')
              from=best.detectedLanguage;
          }
        }catch{} // Missing / low-confidence detector can still use the pair.
      }
      if(!active())return;
      if(same(from,target))return ignore();
      if(!from)from=localHint(original)||selectedDefault(target);
      if(!from||same(from,target))return choice(t('translateNow'));
`+s.slice(b);
  // Keep edge decorations out of the phrase lookup and in the visible output.
  // Unknown words, numbers, quotes and URLs still require full translation.
  return sub(sub(s,"    const entry=short.get(normalize(pieces[i].replace(/^[¿¡]/u,'')));",
    "    const {lead,body,tail}=edges(pieces[i]);\n    const entry=short.get(normalize(body));"),
    "    answers.push(pieces[i].replace(/\\S[\\s\\S]*\\S|\\S/u,()=>reply));",
    "    answers.push(lead+reply+tail);");
}
function page(s){
  assert.equal(s.split(before).length,4);
  return s.replaceAll(before,after);
}
function checkTree(p){
  const st=lstatSync(p);if(st.isFile())return;
  assert(st.isDirectory(),'expected regular inputs');
  for(const n of readdirSync(p))checkTree(join(p,n));
}
function compile(cwd,apex){
  execFileSync(process.execPath,['build-worker.mjs',apex],{cwd,stdio:'inherit'});
  return sha(join(cwd,'dist/server/index.js'));
}
const report={after,builds:{}};
mkdirSync(dest,{recursive:true});
for(const site of ['codes','tech']){
  const apex='cawmmunity.'+site,base=resolve(src,apex),out=resolve(dest,apex);
  const pubs=join(out,'public'),touched=[];
  mkdirSync(out);
  for(const file of ['public','.openai/hosting.json','build-worker.mjs',...(site==='tech'?['flock-api.mjs','drizzle']:[])]){
    checkTree(join(base,file));cpSync(join(base,file),join(out,file),{recursive:true});
  }
  assert.equal(compile(out,apex),old[site],'baseline drift on '+apex);
  function edit(n,fn){
    const server=n==='flock-api.mjs'||n==='build-worker.mjs';
    assert(/^[a-zA-Z0-9_.-]+$/.test(n)&&!n.includes('..'));
    const p=join(server?out:pubs,n);
    const s=fn(readFileSync(p,'utf8'));
    writeFileSync(p,s);touched.push(server?n:'public/'+n);
  }
  const files={...prev.builds[site].files};
  assert.equal(prev.builds[site].worker,old[site]);
  for(const [n,hash] of Object.entries(files)){
    assert(/^(?:public\/)?[a-zA-Z0-9_.-]+$/.test(n)&&!n.includes('..'));
    assert.equal(sha(join(out,n)),hash);
  }
  edit('i18n.js',s=>sub(s,'      phrases[lang]=Object.freeze([...words.map(k=>strings[k]),...pack.phrases]);',catalog));
  edit('room.js',room);
  edit('room.css',s=>s+'\n'+data('display.css'));
  for(const file of ['index.html',site==='codes'?'tech.html':'codes.html'])edit(file,page);
  for(const n of touched.filter(f=>f.endsWith('.js')||f.endsWith('.mjs')))
    execFileSync(process.execPath,['--check',n],{cwd:out});
  const digest=compile(out,apex);
  assert(lstatSync(join(out,'dist/server/index.js')).size<32*1024*1024,'32 MiB host object limit');
  report.builds[site]={previous:old[site],worker:digest,
    files:{...files,...Object.fromEntries(touched.sort().map(f=>[f,sha(join(out,f))]))}};
  console.log(apex,after,digest,touched.length);
}
writeFileSync(join(dest,'build.json'),JSON.stringify(report,null,2)+'\n');
