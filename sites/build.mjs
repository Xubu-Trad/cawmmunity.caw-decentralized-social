// Package each entrance with its own companion page. No network or dependencies.
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const root = fileURLToPath(new URL('.', import.meta.url));
const dist = join(root, 'dist');
const pin = join(root, 'SHA256SUMS');
const mode = process.argv[2] ?? '--build';
if (!['--build', '--record', '--check'].includes(mode) || process.argv.length > 3) {
  throw new Error('Usage: node sites/build.mjs [--build|--check|--record]');
}
const checking = mode === '--check';
const names = ['tech', 'codes'];
// Resolve the original-size artwork at build time. All distributed paths are
// still relative to the website, including when opening the package offline.
const native = new Map([['tech-dream','dream'],['codes-dream','scene-checkpoint']]);
// Keep every landscape in its own image so a visit never loads a sprite of portraits.
native.set('tech-vale','vale0');
native.set('codes-vale','vale11');
for (let i=1;i<=10;i++) native.set('scene-vale'+i, 'vale'+i);
for (const [i,id] of ['following','threads','thread','compose','profile','messages',
  'wallet','transfer','checkpoint','watch'].entries()) {
  native.set('scene-dream'+(i||''),'scene-'+id);
}
for (const id of ['xubu','eileen','cipher','gilgamesh','enkidu','shiba']) {
  for (const p of [0,1]) native.set('scene-'+id+(p||''),'theme-'+id+p);
}
for (const p of [0,1,2]) native.set('scene-relic'+(p||''),'relic'+p);
const assets = ['crow.svg', 'ledger.svg', 'mark.svg', 'style.css', 'tools.js',
  'journal.js', 'journal.css', 'intro.js', 'intro.css', 'scenes.js', 'scenes.css',
  'social.js', 'town.css', 'motion.css', 'motion.js', 'cinzel.woff2', 'cinzel-license.txt', 'hooded-crow.mp3',
  ...Array.from(native.keys()).filter(id=>id.startsWith('scene-')).map(id=>id+'.webp')];
for (const site of names) {
  for (const preset of ['vale', 'dream', 'hunter', 'punk', 'xubu', 'eileen', 'cipher', 'gilgamesh', 'enkidu', 'shiba']) {
    assets.push(site + '-' + preset + '.webp');
  }
}
const digest = bytes => createHash('sha256').update(bytes).digest('hex');

function read(file) {
  if (!lstatSync(file).isFile()) throw new Error('Expected regular file ' + file);
  return readFileSync(file);
}

function directory(path, allowed, directories = false) {
  if (!checking && !lstatSync(path, { throwIfNoEntry: false })) mkdirSync(path);
  if (!lstatSync(path).isDirectory()) throw new Error('Expected directory ' + path);
  for (const item of readdirSync(path, { withFileTypes: true })) {
    if (!allowed.includes(item.name) || !(directories ? item.isDirectory() : item.isFile())) {
      throw new Error('Unexpected output entry ' + join(path, item.name));
    }
  }
}

// Bundle the same reviewed functions as the CLI without a runtime module loader.
// Isolate each module's bindings and reject unexpected import or export forms.
function readerBundle() {
  const modules = [
    ['../public/bounded-json.mjs','parseBoundedJson, BOUNDED_JSON_LIMITS'],
    ['../release/sepolia/observer/headers.mjs','verifySepoliaHeader'],
    ['../release/sepolia/observer/checkpoint.mjs','observeCheckpoint']
  ];
  const scripts = modules.map(([path,names])=>{
    const source = read(join(root,path)).toString()
      .replace(/^import \{[^}]+\} from '[^']+';\r?$/gm,'')
      .replace(/^export (?=(?:async )?function |const )/gm,'');
    if (/^\s*(import|export)\b/m.test(source)) throw new Error('Unexpected module syntax '+path);
    return 'const {'+names+'} = (()=>{\n'+source+'\nreturn {'+names+'};\n})();';
  });
  return "\n;(()=>{\n'use strict';\nif(!document.getElementById('check-sepolia'))return;\n" +
    scripts.join('\n') + '\n' + read(join(root,'observer.js')).toString() + '\n})();\n';
}

async function assemble(home) {
  const entries = new Map(assets.map(name => {
    const source = native.get(name.replace(/\.webp$/, ''));
    return [name,read(source ? join(root,'../integration/local-console/registration/web-art',source+'.webp') : join(root,name))];
  }));
  if (home==='codes') entries.set('tools.js',Buffer.concat([entries.get('tools.js'),Buffer.from(readerBundle())]));
  if(home==='codes') {
    const {bundle}=await import('../release/sepolia/browser/build.mjs');
    entries.set('proof-reader.js',Buffer.from(await bundle()));
  }
  const filename = name => name === home ? 'index.html' : name + '.html';
  for (const name of names) {
    const html = read(join(root, name, 'index.html')).toString()
      .replaceAll(/"\.\.\/(tech|codes)\/index\.html/g, (_, target) => '"' + filename(target))
      .replaceAll(/"\.\.\/([^/"]+)"/g, (original, file) => assets.includes(file) ? '"' + file + '"' : original);
    if (html.includes('"../')) throw new Error('Unresolved asset path in ' + name);
    entries.set(filename(name), Buffer.from(html));
  }
  return entries;
}

directory(dist, names.map(name => 'cawmmunity.' + name), true);
const sums = [];
for (const home of names) {
  const domain = 'cawmmunity.' + home;
  const folder = join(dist, domain);
  const files = await assemble(home);
  directory(folder, [...files.keys()]);
  for (const [name, bytes] of files) {
    const file = join(folder, name);
    if (!checking) writeFileSync(file, bytes);
    if (!read(file).equals(bytes)) throw new Error('Output mismatch ' + file);
    sums.push(digest(bytes) + '  ' + domain + '/' + name);
  }
}
const manifest = sums.sort().join('\n') + '\n';
if (mode === '--record') writeFileSync(pin, manifest);
if (checking && read(pin).toString() !== manifest) throw new Error('Site checksums differ from the reviewed manifest');
console.log(checking ? 'Verified' : 'Built', sums.length, 'files. SHA-256 of site manifest', digest(manifest));
