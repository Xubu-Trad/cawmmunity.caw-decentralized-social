// Run on the verified, paired Reading 7 output. No remote calls or deployment.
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
  '51f28e5434f231e8896f903c6f99c659b7d70a4cc3f412b2ff5bead57a3bed49'));
assert.equal(parent.revision,'3b049b7f563d899df475da7af30c4c188149f9a1');
const entries = read(join(base,'preview/SHA256SUMS'),parent.inventory).toString().trimEnd().split('\n');
assert.equal(entries.length,204);
const text = JSON.parse(asset('labels.json'));
const css = asset('focus-surface.css'), js = asset('focus-surface.js');
const edition = 'Reading 7 · Lantern Green';
const stamp = edition+' · '+revision.slice(0,10)+' · 2026-12-16';
const previous = 'Reading 7 · 3b049b7f56 · 2026-12-15';
const ids = Object.keys(text.en).sort();
for (const cat of Object.values(text)) {
  assert.deepEqual(Object.keys(cat).sort(),ids);
  assert(Object.values(cat).every(value=>typeof value==='string' && value.trim() && !/[<>{}]/.test(value)));
}
const release = {
  edition,stamp,revision,base:parent.inventory,parentRevision:parent.revision,mode:'paired',
  publicTransactions:false,live:false,translations:'draft',sites:[],changed:[],
  source:Object.fromEntries(['focus-surface.js','focus-surface.css','labels.json','build.mjs']
    .map(file=>[file,sha(asset(file))]))
};
const files = [];
function edit(name,s) {
  if (name.endsWith('.html')) {
    if (!s.includes(previous)) return s;
    assert.equal(s.split(previous).length,4);
    // i-veil now installs the single unified panel before the banner motion listener.
    s = s.replaceAll(previous,stamp).replace('  <script src="i-lantern.js" defer></script>\n','');
    assert(!s.includes('i-lantern.js'));
    assert(s.includes('i-veil.js') && s.includes('reading.js'));
    assert.equal([...s.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].at(-1)[1],'reading.css');
    return s;
  }
  if (name==='reading.css') return s+'\n'+css;
  if (name==='i-veil.js') {
    const end = s.indexOf("  const main=document.getElementById('main');");
    assert(end>0 && s.slice(end).includes('dialog.veil-reader') && s.slice(0,end).includes('  wake();'));
    return s.slice(0,end)+'})();\n'+js;
  }
  if (name==='i-social.js') {
    assert.equal(s.split('      render();').length,2);
    return s.replace('      render();',[
      '      const exchange={};',
      "      root.dispatchEvent(new CustomEvent('caw:before-list',{bubbles:true,detail:exchange}));",
      '      render();',
      '      exchange.after?.();'
    ].join('\n'));
  }
  if (name==='i-journal.js') {
    // The long text example is a fixed 420-character fixture. Keep all of it
    // in the original element so that the reader never expands an ellipsis.
    const start = s.indexOf('body.textContent = post.text.length === 420');
    const end = s.indexOf(': post.text;',start);
    assert(start>0 && end>start && end-start<118);
    return s.slice(0,start)+'body.textContent = post.text;'+s.slice(end+12);
  }
  if (name==='i18n.js') {
    const target = /const messages = (.+);\n/.exec(s);
    const messages = JSON.parse(target[1]);
    assert.deepEqual(Object.keys(messages).sort(),['en','es','fa','ja']);
    for (const [lang,cat] of Object.entries(messages)) {
      assert(ids.every(id=>!Object.hasOwn(cat,id)));
      Object.assign(cat,text[lang]);
    }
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
    'i18n.js','i-journal.js','i-social.js','i-veil.js','index.html','reading.css'].sort());
}
assert.equal(files.length,entries.length);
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
  release.sites.push({...site,inventory:release.inventory,worker:sha(worker)});
}
write(join(root,'release.json'),JSON.stringify(release,null,2)+'\n');
console.log(stamp,release.inventory,...release.sites.map(s=>s.worker));
