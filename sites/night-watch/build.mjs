// Assemble the two reviewed websites offline from the unmodified Reading 13 pair.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {lstatSync,mkdirSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {Script} from 'node:vm';

const [input,output,revision]=process.argv.slice(2);
assert(input && output && process.argv.length===5 && /^(?:preview|[0-9a-f]{40})$/.test(revision),
 'Use node build.mjs <Reading 13 pair> <fresh directory> <full GitHub revision or preview>');
const base=resolve(input), root=resolve(output), here=fileURLToPath(new URL('./',import.meta.url));
const sha=data=>createHash('sha256').update(data).digest('hex');
function read(file,hash) {
  assert(lstatSync(file).isFile(),file);
  const b=readFileSync(file);
  if (hash) assert.equal(sha(b),hash,file);
  return b;
}
const asset=name=>read(join(here,name)).toString().replaceAll('\r\n','\n');
const write=(file,body)=>writeFileSync(file,body,{flag:'wx'});
const parent=JSON.parse(read(join(base,'release.json'),'5c440e0b5d02b5e7d79cb08998ded16075b99d4f09027f0f521ab44365d6ce3b'));
assert.equal(parent.revision,'bd8bc4cb70731affcc27ab817d36809801ae5440');
const edition='Reading 14 · The Watch at Dusk';
const stamp=edition+' · '+revision.slice(0,10)+' · 2026-12-17';
const release={edition,stamp,revision,base:parent.inventory,parentRevision:parent.revision,
  mode:'paired',publicTransactions:false,live:false,translations:'draft',sites:[],changed:[]};
const entries=read(join(base,'preview/SHA256SUMS'),parent.inventory).toString().trimEnd().split('\n');
assert.equal(entries.length,300);
const preview=join(root,'preview'), files=[];
mkdirSync(root);
mkdirSync(preview);
function replace(text,find,value) {
  assert.equal(text.split(find).length,2,find.slice(0,80));
  return text.replace(find,()=>value);
}
// Inline the exact same bounded parsers into both targets. The official
// builder consumes one self-contained Worker source and a fixed asset list.
const media=replace(asset('media.mjs'),'export function journalMedia()', 'function journalMedia()');
const api=asset('flock-api.mjs');
const jpg=api.slice(api.indexOf('function journalPhoto('),api.indexOf('// Public website only.'));
assert(jpg.startsWith('function journalPhoto(')&&!jpg.includes('request.headers'));
const hostAPI=replace(api,"import {journalMedia} from './media.mjs';",media);
function patch(name,text,tech) {
  if (name.endsWith('.html')) text=text.replaceAll(parent.stamp,stamp);
  if (name==='reading.css') text+='\n'+asset('isolation.css');
  if (name==='i-social.js') {
    const prelude=media+'\n'+jpg+'\n'+asset('desk.js');
    text=replace(asset('journal.js'),'(() => {\n  const {message: say', '(() => {\n'+prelude+'\n  const {message: say');
  }
  if (name==='reading.css') text+='\n'+asset('media.css');
  if (tech && name==='index.html') {
    text=replace(text,"media-src 'self'; connect-src 'self';", "media-src 'self' blob:; connect-src 'self' https://ipfs.io/ipfs/;");
    assert(text.includes("default-src 'none'; script-src 'self';"));
  }
  if (name==='i-journal.js') text=replace(text,"part === 'profile' ? 'profile.title'", "part === 'profile' ? 'feed.signIn'");
  if (name==='i-veil.js') text=asset('focus.js');
  if (name==='reading.css') text+='\n'+asset('journal.css');
  if (name==='i18n.js') {
    // Correct the original entries in both documents. A later language
    // switch or partial dictionary must not resurrect superseded wording.
    const changes=JSON.parse(asset('reading-ja.json'));
    const offset=text.indexOf('const messages = ')+17;
    const end=text.indexOf('};',offset)+1;
    assert(offset>16 && end>offset);
    const catalog=JSON.parse(text.slice(offset,end));
    for (const [key,value] of Object.entries(changes)) {
      assert(Object.hasOwn(catalog.ja,key)&&typeof value==='string'&&value.length);
      assert(!/[{}]/.test(catalog.ja[key]+value));
      catalog.ja[key]=value;
    }
    text=text.slice(0,offset)+JSON.stringify(catalog)+text.slice(end);
    text=replace(text,'    btn.append(icon,name);',
      "    const copy=make('span','language-copy');copy.append(name,flag);btn.append(icon,copy);");
    text=replace(text,'    host.replaceChildren(btn,flag);','    host.replaceChildren(btn);');
    const overlay=JSON.parse(asset('words.json'));
    const key='window.cawLanguage = startLanguage(messages);';
    text=replace(text,key,'for (const [lang,section] of Object.entries('+JSON.stringify(overlay)+')) Object.assign(messages[lang],section);\n  '+key);
  }
  // The primary and companion documents use i-tools. The retained English
  // fallback must also accept saved Hunter links without a gesture puzzle.
  if (name==='i-tools.js') {
    const start=text.indexOf('function gallery() {'),end=text.indexOf('\ngallery();',start);
    assert(start>0 && end>start);
    text=text.slice(0,start)+asset('studio.js')+text.slice(end);
  }
  if (name==='tools.js') {
    const cut=(begin,finish,value='')=>{
      const first=text.indexOf(begin),last=text.indexOf(finish,first+1);
      assert(first>0&&last>first);
      text=text.slice(0,first)+value+text.slice(last);
    };
    text=replace(text,'A Hunters Dream 2','A Hunter’s Dream II');
    text=replace(text,'let saved, presses = 0;', 'let saved;');
    text=replace(text,"const found = new Set(['vale', 'dream']);","const found = new Set(presets.keys());");
    text=replace(text,'  // A shareable cosmetic unlock. Each domain has its own storage.','');
    text=replace(text,"  if (requested === 'hunter' && params.get('sigil') === '5') found.add('hunter');",'');
    text=replace(text,"if (id === 'hunter') url.searchParams.set('sigil', '5');\n    else url.searchParams.delete('sigil');","url.searchParams.delete('sigil');");
    cut("    if (id === 'hunter' && !found.has(id)) {","    choices.append(button);",
      "    button.dataset.preset = id;\n    button.textContent = name;\n    button.onclick=()=>choose(id);\n");
    cut("  modal.addEventListener('keydown',", "  modal.addEventListener('close',");
    cut("    const lock = choices.querySelector('[data-unlock]');","  modal.querySelector('.close')","  });\n");
    text=replace(text,".filter(([key])=>key!=='hunter'||found.has(key))","");
    text=replace(text,"if (d.art==='hunter' && !found.has(d.art)) continue;","");
    text=replace(text," && (requested !== 'hunter' || found.has(requested))","");
  }
  if (name==='style.css') {
    text=replace(text,', [data-unlock=hunter]','');
    const start=text.indexOf('.visions [data-unlock] {'),end=text.indexOf('.visions [data-preset]::before',start);
    assert(start>0 && end>start);
    text=text.slice(0,start)+text.slice(end);
  }
  if (name==='i-scenes.js') {
    text=replace(text,"'punk', 'king'];", "'punk', 'king', 'ryoshi'];");
    text=replace(text, "    }else{\n      delete frame.dataset.plate;", asset('paint-ryoshi.js')+"    }else{\n      delete frame.dataset.plate;");
    text=replace(text,"if (!leaf && theme !== 'vale' &&", "if (!leaf && theme !== 'ryoshi' && theme !== 'vale' &&");
  }
  if (name==='reading.css') text+='\n'+asset('palette.css');
  if (name==='reading.js') {
    const start=text.indexOf('  function updateView() {'), end=text.indexOf('  if (view) {',start);
    assert(start>0&&end>start);
    text=text.slice(0,start)+asset('switch-shade.js')+text.slice(end);
  }
  if (name==='town.css') {
    // Replace the old blanket element reset. It erased typography, link
    // hierarchy, contrasts, focus and even the controls for changing modes.
    const start=text.indexOf('html[data-reading] body,html[data-reading] body *');
    const end=text.indexOf('html[data-reading] .reader [data-topic]',start);
    assert(start>0 && end>start);
    text=text.slice(0,start)+text.slice(end);
  }
  if(name.endsWith('.js')&&name!=='i18n.js')assert(!text.includes('dataset.unlock'),name);
  if (name==='reading.js') {
    text=replace(text,'The frame is a screen-edge ornament.', 'The frame follows each illustration.');
    text=replace(text,'  document.body.append(frame);',asset('mount-frame.js'));
    text=replace(text,"!art || root.hasAttribute('data-reading') || !art.isConnected", "!art || !art.isConnected");
    text=replace(text,"null : main.querySelector('.hero .scene,.mast .scene');",
      "null : main.querySelector(root.hasAttribute('data-reading') ? '.hero,.mast' : '.hero .scene,.mast .scene');");
    text=replace(text,'const side=clamp(scene.width*.041,22,72);','const side=clamp(scene.width*.037,24,62);');
    text=replace(text,'const gap=clamp(scene.height*.055,32,52);',
      "const gap=Math.max(clamp(scene.height*.055,24,48),18+(parseFloat(getComputedStyle(seal).getPropertyValue('--edge-bottom'))||0));");
    text=replace(text,'const p=preview||pin;',"const p=preview||pin;\n    seal.toggleAttribute('data-paper',root.hasAttribute('data-reading'));");
    text=replace(text,'delete seal.dataset.placeMode;', "delete seal.dataset.placeMode;\n      seal.removeAttribute('data-paper');");
  }
  if (name==='reading.css') {
    text=replace(text,'#folio-frame{position:fixed;z-index:14;',
      '#folio-frame{position:absolute;z-index:6;');
    text+='\n'+asset('folio.css')+'\n'+asset('masthead.css');
  }
  return text;
}
for (const {domain} of parent.sites) {
  mkdirSync(join(preview,domain));
  function add(name,bytes,changed=true) {
    const path=domain+'/'+name;
    if (changed) {
      if (name.endsWith('.js')) new Script(bytes.toString(),{filename:name});
      release.changed.push(path);
    }
    write(join(preview,path),bytes);
    files.push(sha(bytes)+'  '+path);
  }
  for (const [plate,digest] of Object.entries({
  "desk": "badc77bb85070a2b26cc49ad097065ee3997e465046dc404da8f59b73a59f639",
  "lake": "4a35c8802edcc886c910890cad8c1f2070b5befa9730d4598197bfbb9786f1fa",
  "shrine": "aa76c38f534b900c6df79cb03eb6ac6c7ceeb5c372e8dac6c2b6877b8c53dc27"
})) {
    const name='ryoshi-'+plate+'.webp';
    add(name,read(join(here,'art',name),digest));
  }
  for (const line of entries) {
    const [digest,path]=line.split('  ');
    if (!path.startsWith(domain+'/')) continue;
    const name=path.slice(domain.length+1);
    assert(/^[\w][\w.-]*$/.test(name));
    const before=read(join(base,'preview',path),digest);
    const data=/\.(html|css|js)$/.test(name)?Buffer.from(patch(name,before.toString(),domain.endsWith('tech'))):before;
    add(name,data,!before.equals(data));
  }
}
const inventory=files.sort().join('\n')+'\n';
release.inventory=sha(inventory);
write(join(preview,'SHA256SUMS'),inventory);
for (const site of parent.sites) {
  const {domain,database,builder}=site;
  const original=join(base,domain), dest=join(root,domain);
  mkdirSync(dest);
  for (const dir of ['public','.openai',...(database?['drizzle']:[])]) mkdirSync(join(dest,dir));
  const manifest=read(join(original,'.openai/hosting.json'));
  assert.deepEqual(JSON.parse(manifest),database?{version:1,d1:'DB'}:{version:1});
  write(join(dest,'.openai/hosting.json'),manifest);
  write(join(dest,'build-worker.mjs'),read(join(original,'build-worker.mjs'),builder));
  if (database) {
    read(join(original,'flock-api.mjs'),'3fc91ccc4e100846d8cf290a1a8289059a8ef62cf0bb1db33e144fdbbfb11c94');
    write(join(dest,'flock-api.mjs'),hostAPI);
    release.changed.push(domain+'/flock-api.mjs');
    for (const [name,digest] of Object.entries({
      'drizzle/0000_flock.sql':'fcf7f9898aa39d15987d0b7a5b01be2adb213c0b12f1706db0edd51aa36313dd',
      'drizzle/0001_note_photos.sql':'cf31439f76a722e3faf82c0ed74e2fe297791ce38b743c9632d743e568f9d4c5'
    })) write(join(dest,name),read(join(original,name),digest));
  }
  for (const f of readdirSync(join(preview,domain)))
    write(join(dest,'public',f),read(join(preview,domain,f)));
  execFileSync(process.execPath,['build-worker.mjs',domain],{cwd:dest});
  const worker=read(join(dest,'dist/server/index.js'));
  const script=worker.toString();
  for (const line of files) {
    const [digest,path]=line.split('  ');
    if (!path.startsWith(domain+'/')) continue;
    const data=read(join(preview,path),digest);
    assert(script.includes(data.toString('base64')),path);
  }
  assert.equal(script.includes('oai-authenticated-user-id'),Boolean(database));
  assert.equal(script.includes('X-CAW-Request'),Boolean(database));

  for (const name of ['index.html',database?'codes.html':'tech.html']) {
    const body=read(join(dest,'public',name)).toString();
    assert(body.includes(stamp)&&!body.includes(parent.stamp));
  }
  const scoped=files.filter(line=>line.split('  ')[1].startsWith(domain+'/'));
  const names=readdirSync(join(dest,'public'));
  assert.deepEqual(scoped.map(line=>line.split('  ')[1].split('/')[1]).sort(),names.sort());
  const list=scoped.join('\n')+'\n';
  const inventoryFile='SHA256SUMS.'+domain;
  write(join(preview,inventoryFile),list);
  release.sites.push({...site,assets:scoped.length,bytes:names.reduce((n,f)=>n+read(join(dest,'public',f)).length,0),
    inventory:sha(list),inventoryFile,worker:sha(worker)});
}
assert.equal(new Set(release.sites.map(site=>site.inventory)).size,2);
assert.equal(release.sites.reduce((n,site)=>n+site.assets,0),files.length);
write(join(root,'release.json'),JSON.stringify(release,null,2)+'\n');
console.log(stamp,release.inventory,...release.sites.map(s=>s.worker));
