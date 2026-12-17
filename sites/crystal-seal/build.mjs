import {installPaintings} from "./paintings.mjs";
import {installDrafts} from './catalogs.mjs';
// Run on the verified, paired Lantern Green output. No remote calls or deployment.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';

const here = fileURLToPath(new URL('./',import.meta.url));
const [input,output,revision] = process.argv.slice(2);
assert(input && output && /^(?:preview|[0-9a-f]{40})$/.test(revision),
  'Use node build.mjs <paired Reading 7> <new directory> <full source revision or preview>');
const base = resolve(input), root = resolve(output);
const sha = data => createHash('sha256').update(data).digest('hex');
function read(path,expected) {
  assert(lstatSync(path).isFile(),path);
  const bytes = readFileSync(path);
  if (expected) assert.equal(sha(bytes),expected,path);
  return bytes;
}
function write(path,bytes) { writeFileSync(path,bytes,{flag:'wx'}); }
const asset = file => read(join(here,file)).toString().replaceAll('\r\n','\n');
const parent = JSON.parse(read(join(base,'release.json'),
  '1989515c86e460acda078c450e5979b0378747a4bd0c731f707e8b7f5b2fddc9'));
assert.equal(parent.revision,'e01957bcea65713a752452e5475f59dcb17bf183');
const entries = read(join(base,'preview/SHA256SUMS'),parent.inventory).toString().trimEnd().split('\n');
assert.equal(entries.length,204);
const text = JSON.parse(asset('labels.json'));
const css = asset('frame.css'), js = asset('seal.js');
const edition = 'Reading 13 · The Keeper’s Index';
const stamp = edition+' · '+revision.slice(0,10)+' · 2026-12-16';
const positions = JSON.parse(asset('placement.json'));
assert.equal(Object.keys(positions).length,29);
for (const entry of Object.values(positions)) {
  assert(Array.isArray(entry) && entry.length===3 && entry.every(s=>
    typeof s==='string' && s.trim() && s.length<256 && !/[<>{}]/.test(s)));
}
const place=asset('placement.js').replace('__PLACEMENT_TEXT__',()=>JSON.stringify(positions));
const lex=JSON.parse(asset('library.json'));
assert.deepEqual(Object.keys(lex).sort(),Object.keys(positions).sort());
for (const labels of Object.values(lex)) {
  assert(labels.length===12 && labels.every(s=>typeof s==='string' && s.trim() && s.length<260 && !/[<>{}]/.test(s)));
}
const index=asset('library.js').replace('__LIBRARY_TEXT__',()=>JSON.stringify(lex));
assert(!/__LIBRARY_TEXT__|\bfetch\s*\(|\.innerHTML|sendBeacon|XMLHttpRequest/.test(index));
const previous = parent.stamp;
const collection = JSON.parse(asset("paintings.json"));
assert(collection.length>0 && collection.length<=48);
assert.equal(new Set(collection.map(p=>p.topic)).size,collection.length);
assert.equal(new Set(collection.map(p=>p.sha256)).size,collection.length);
for(const [i,p] of collection.entries()){
  assert.equal(p.file,'crown-'+String(i+1).padStart(2,'0')+'.webp');
  assert(/^[a-z-]+$/.test(p.topic) && /^[0-9a-f]{64}$/.test(p.sha256));
  assert([p.x,p.y].every(n=>typeof n==='number' && n>=0 && n<=1));
  const bytes=read(join(here,'paintings',p.file),p.sha256);
  assert(bytes.length<300000 && bytes.toString('ascii',0,4)==='RIFF' && bytes.toString('ascii',8,12)==='WEBP');
}
assert.equal(previous, 'Reading 7 · Lantern Green · e01957bcea · 2026-12-16');
const ids = Object.keys(text.en).sort();
for (const cat of Object.values(text)) {
  assert.deepEqual(Object.keys(cat).sort(),ids);
  assert(Object.values(cat).every(value=>typeof value==='string' && value.trim() && !/[<>{}]/.test(value)));
}
const release = {
  edition,stamp,revision,base:parent.inventory,parentRevision:parent.revision,mode:'paired',
  publicTransactions:false,live:false,translations:'draft',sites:[],changed:[],
  plates:collection.length,
  source:Object.fromEntries(['library.js','library.css','library.json','folios.js','folios.css','paintings.mjs','paintings.json','paintings.css','placement.js','placement.json','placement.css','seal.js','frame.css','labels.json','build.mjs','opener.html','catalogs.mjs',
    ...readdirSync(join(here,'drafts')).sort().map(name=>'drafts/'+name)]
    .map(file=>[file,sha(asset(file))]))
};
const files = [];
function edit(name,s) {
  if (name.endsWith('.html')) {
    if (!s.includes(previous)) return s;
    assert.equal(s.split(previous).length,4);
    const start=s.indexOf('<nav class="gate-links"');
    const end=s.indexOf('</nav>',start);
    const links=s.slice(start,end).match(/<a [^>]+>[^<]*<\/a>/g);
    assert(start>0 && end>start && [6,7].includes(links.length));
    const header=s.slice(0,start).replace('translate="no">cawmmunity<span>', 'translate="no">CAWMMUNITY<span>')
      .replace('</button></div>\n    ','</button><button id="plain-toggle" hidden type="button" data-sigil="reading" data-msg="seal.plain">Plain</button></div>\n    ');
    assert(header.includes('id="plain-toggle"') && header.includes('CAWMMUNITY<span>'));
    s=header+asset('opener.html').trim()+'\n        '+links.join('\n        ')+'\n      </nav>\n    </details>'+s.slice(end+6);
    assert.equal([...s.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].at(-1)[1],'reading.css');
    return s.replaceAll(previous,stamp);
  }
  if (name==='i-scenes.js') return installPaintings(s,collection);
  if (name==='reading.css') return s+'\n'+css+'\n'+asset('paintings.css')+'\n'+asset('folios.css')+'\n'+asset('placement.css')+'\n'+asset('library.css');
  if (name==='reading.js') {
    const start=s.indexOf("    const menu=gate.querySelector('#gate-more');");
    const end=s.indexOf("    const view=document.querySelector('.quick-choice');",start);
    assert(start>0 && end>start && s.slice(start,end).includes('function fold'));
    return s.slice(0,start)+"    gate.dataset.ready='true';\n"+s.slice(end)+'\n'+js+'\n'+place+'\n'+index+'\n'+asset('folios.js').replace('__ROYAL_PRINTS__',JSON.stringify(collection.slice(35).map(({topic,file})=>[topic,file])));
  }
  if (name==='i18n.js') {
    const target = /const messages = (.+);\n/.exec(s);
    const messages = JSON.parse(target[1]);
    assert.deepEqual(Object.keys(messages).sort(),['en','es','fa','ja']);
    for (const [lang,cat] of Object.entries(messages)) {
      assert(ids.every(id=>!Object.hasOwn(cat,id)));
      Object.assign(cat,text[lang]);
    }
    s=installDrafts(s,messages,asset);
    assert.deepEqual(Object.keys(messages).sort(),Object.keys(positions).sort());
    return s.replace(target[0],()=> 'const messages = '+JSON.stringify(messages)+';\n');
  }
  return s;
}
const preview = join(root,'preview');
mkdirSync(root); mkdirSync(preview);
for (const site of parent.sites) {
  const {domain} = site;
  mkdirSync(join(preview,domain));
  const changed = [];
  for (const line of entries) {
    const [digest,path] = line.split('  ');
    if (!path.startsWith(domain+'/')) continue;
    const name = basename(path);
    assert.equal(domain+'/'+name,path);
    const before = read(join(base,'preview',path),digest);
    read(join(base,domain,'public',name),digest);
    const bytes = /\.(css|js|html)$/.test(name) ? Buffer.from(edit(name,before.toString())) : before;
    if (!before.equals(bytes)) {
      if (name.endsWith('.js')) new Script(bytes.toString(),{filename:name});
      changed.push(name); release.changed.push(path);
    }
    write(join(preview,path),bytes);
    files.push(sha(bytes)+'  '+path);
  }
  assert.deepEqual(changed.sort(),[domain.endsWith('codes')?'tech.html':'codes.html',
    'i-scenes.js','i18n.js','index.html','reading.css','reading.js'].sort());
  for(const plate of collection){
    const path=domain+'/'+plate.file;
    const data=read(join(here,'paintings',plate.file),plate.sha256);
    write(join(preview,path),data);
    release.changed.push(path);
    files.push(sha(data)+'  '+path);
  }
}
assert.equal(files.length,entries.length+collection.length*parent.sites.length);
const inventory = files.sort().join('\n')+'\n';
release.inventory=sha(inventory);
write(join(preview,'SHA256SUMS'),inventory);
for (const site of parent.sites) {
  const {domain,database,builder} = site;
  const original = join(base,domain), dest = join(root,domain);
  mkdirSync(dest);
  for (const dir of ['public','.openai',...(database?['drizzle']:[])]) mkdirSync(join(dest,dir));
  const fixed = {'build-worker.mjs':builder};
  if (database) Object.assign(fixed,{
    'flock-api.mjs':'3fc91ccc4e100846d8cf290a1a8289059a8ef62cf0bb1db33e144fdbbfb11c94',
    'drizzle/0000_flock.sql':'fcf7f9898aa39d15987d0b7a5b01be2adb213c0b12f1706db0edd51aa36313dd',
    'drizzle/0001_note_photos.sql':'cf31439f76a722e3faf82c0ed74e2fe297791ce38b743c9632d743e568f9d4c5'
  });
  for (const [name,digest] of Object.entries(fixed)) write(join(dest,name),read(join(original,name),digest));
  const manifest = read(join(original,'.openai/hosting.json'));
  assert.deepEqual(JSON.parse(manifest),database?{version:1,d1:'DB'}:{version:1});
  write(join(dest,'.openai/hosting.json'),manifest);
  for (const f of readdirSync(join(preview,domain))) {
    write(join(dest,'public',f),read(join(preview,domain,f)));
  }
  execFileSync(process.execPath,['build-worker.mjs',domain],{cwd:dest});
  const worker = read(join(dest,'dist/server/index.js'));
  const script = worker.toString();
  // Check the assets actually embedded in the final worker, after all stages.
  for (const line of files) {
    const [digest,path] = line.split('  ');
    if (!path.startsWith(domain+'/')) continue;
    const data = read(join(preview,path),digest);
    assert(script.includes(data.toString('base64')),path);
  }
  assert.equal(script.includes('oai-authenticated-user-id'),Boolean(database));
  release.sites.push({...site,assets:site.assets+collection.length,inventory:release.inventory,worker:sha(worker)});
}
write(join(root,'release.json'),JSON.stringify(release,null,2)+'\n');
console.log(stamp,release.inventory,...release.sites.map(s=>s.worker));
