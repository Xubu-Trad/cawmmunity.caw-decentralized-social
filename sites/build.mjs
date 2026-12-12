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
const assets = ['crow.svg', 'ledger.svg', 'mark.svg', 'style.css', 'tools.js',
  'journal.js', 'journal.css', 'intro.js', 'intro.css', 'scenes.js', 'scenes.css',
  'social.js', 'town.css', 'cinzel.woff2', 'cinzel-license.txt',
  ...['dream','xubu','eileen','cipher','gilgamesh','enkidu','shiba','relic'].map(id=>'scene-'+id+'.webp')];
for (const site of names) {
  for (const preset of ['dream', 'hunter', 'punk', 'xubu', 'eileen', 'cipher', 'gilgamesh', 'enkidu', 'shiba']) {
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

function assemble(home) {
  const entries = new Map(assets.map(name => [name, read(join(root, name))]));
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
  const files = assemble(home);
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
