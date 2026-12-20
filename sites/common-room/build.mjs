// Usage: node build.mjs PAIR_163 NEW_PAIR (preview|FULL_SOURCE_SHA)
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
const before='Reading 16.3 · In Clear Light · 7bb0e68d98 · 2026-12-20';
const after='Reading 17 · The Common Room · '+id.slice(0,10)+' · 2026-12-20';
assert(!existsSync(dest),'use a fresh output directory');
const data=f=>readFileSync(join(here,f),'utf8');
const json=f=>JSON.parse(data(f));
const sha=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const old={
  codes:'bf65636f969c6338ddb172276372451764a5beadf53ed6d904c4908d5468214d',
  tech:'bde39fbefc70d4f2c4085b18aeaff1297d117936a19dfb444e1cddf1201c316a'
};
function sub(s,a,b){
  const i=s.indexOf(a);
  if(!a||i===-1||s.lastIndexOf(a)!==i)throw Error('Expected exactly one input for '+a.slice(0,91));
  return s.slice(0,i)+b+s.slice(i+a.length);
}
const sets=json('changes.json');
const boards=["feed","following","threads","conversation","compose","profile","workshop","review","crossing","archive","watch","messages","before-transfer","former-owner","pending-recovery","shared-history","inherited","saved","handoff-review","handoff-receipt","handoff-history","confirmed","attested","archive-recovery","third-owner","flock","flight","palette","custom"];
const languages={};
for(const file of readdirSync(join(here,'languages')).sort()){
  assert(/^[a-z]{2,3}(-Han[st])?\.json$/.test(file));
  const id=basename(file,'.json'),dict=json('languages/'+file);
  assert.equal(dict.topics.length,boards.length);
  for(const item of [...dict.topics,...Object.values(dict).filter(v=>!Array.isArray(v))])
    assert(typeof item==='string'&&item.trim()&&!/[<>{}\x00-\x1f]/.test(item),'invalid message '+id);
  languages[id]=dict;
}
assert.equal(Object.keys(languages).length,29);
for(const [lang,m] of Object.entries(languages))assert.deepEqual(Object.keys(m).sort(),Object.keys(languages.en).sort(),lang);
const lex=json('lexicon.json');
assert.deepEqual(Object.keys(lex).sort(),Object.keys(languages).sort());
for(const {styles,support,phrases} of Object.values(lex)){
  assert.equal(styles.length,5);assert.equal(phrases.length,23);
  for(const v of [support,...styles,...phrases])assert(typeof v==='string'&&v.trim()&&!/[<>{}\x00-\x1f]/.test(v));
}
const catalog=sub(sub(sub(data('catalog.js'),'/* LANGUAGES */',JSON.stringify(languages)),
  '/* TOPICS */',JSON.stringify(boards)),'/* LEXICON */',JSON.stringify(lex));
const files={'room.js':data('room.js'),'room.css':data('room.css'),'wallet.js':data('wallet.js'),'practice.js':data('practice.js')};
const paintings=json('art.json'),faces=json('fonts/record.json');
const readOnly=new Map();
for(const [key,value] of Object.entries(paintings)){
  assert(/^(codes|tech)-(dream|hunter|eileen|enkidu|gilgamesh|king)$/.test(key));
  readOnly.set('art/'+key+'.webp',value);
}
for(const f of Object.values(faces))for(const [n,value] of Object.entries(f.digests)){
  assert(/^font-[a-z0-9-]+\.(txt|woff2)$/.test(n));
  readOnly.set('fonts/'+n,value);
}
assert.equal(readOnly.size,28);
for(const [asset,hash] of readOnly)assert.equal(sha(join(here,asset)),hash,asset);
const payTags='  <script src="practice.js" defer></script>\n  <script src="wallet.js" defer></script>';
function page(text){
  const guide=text.includes('data-entrance="codes"');
  const entry=guide?'tech.html?practice=1#explore':'#wallet';
  const journal='        <a data-msg="gate.boards"';
  let s=sub(text,journal,'        <a data-msg="r.wallet" href="'+entry+'" data-sigil="fees" '+
    (guide?'data-cross':'data-place="wallet"')+' >Wallet</a>\n'+journal);
  const langTag='  <script src="i18n.js" defer></script>';
  const last='  <script src="reading.js" defer></script>';
  s=sub(s,langTag,langTag+'\n  <script src="room.js" defer></script>');
  s=sub(s,last,last+'\n  <link rel="stylesheet" href="room.css">'+(guide?'':'\n'+payTags));
  if(!guide){
    s=sub(s,'>CAWMMUNITY<span>.tech</span>','>cawmmunity<span>.tech</span>');
    const pocket='<a class="r-wallet-link" href="#wallet" data-msg="r.sim">Practice wallet</a>';
    s=sub(s,'<p data-msg="fees.rule">',pocket+'<p data-msg="fees.rule">');
  }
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
  for(const [n,edits] of Object.entries(sets)){
    if(n==='flock-api.mjs'&&site==='codes')continue;
    edit(n,s=>edits.reduce((str,[a,b])=>sub(str,a,b),s));
  }
  edit('build-worker.mjs',()=>data('worker.mjs'));
  const spot='  window.cawLanguage = startLanguage(messages);';
  edit('i18n.js',s=>sub(s,spot,catalog+spot));
  for(const file of ['index.html',site==='codes'?'tech.html':'codes.html'])edit(file,page);
  for(const [n,s] of Object.entries(files)){
    assert(!existsSync(join(pubs,n)));writeFileSync(join(pubs,n),s);touched.push('public/'+n);
  }
  for(const [file] of readOnly){
    const n=basename(file);cpSync(join(here,file),join(pubs,n));touched.push('public/'+n);
  }
  for(const n of touched.filter(f=>f.endsWith('.js')||f.endsWith('.mjs')))
    execFileSync(process.execPath,['--check',n],{cwd:out});
  const digest=compile(out,apex);
  assert(lstatSync(join(out,'dist/server/index.js')).size<32*1024*1024,'32 MiB host object limit');
  report.builds[site]={previous:old[site],worker:digest,
    files:Object.fromEntries(touched.sort().map(f=>[f,sha(join(out,f))]))};
  console.log(apex,after,digest,touched.length);
}
writeFileSync(join(dest,'build.json'),JSON.stringify(report,null,2)+'\n');
