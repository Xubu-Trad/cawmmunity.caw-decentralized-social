// Demo overlay for the Journal: applies small usability changes to an already
// built Reading 17.3 pair, then rebuilds that pair's local Worker.
//
//   node sites/common-room/demo-usability/apply.mjs <pair-dir> [item-id ...]
//
// Each change is one file in items/ (and one commit), so it can be taken or
// left on its own. The edits target the built public files because the
// release builder layers frozen inputs; if a change is adopted it should be
// ported to the reviewed source (night-watch/desk.js, night-watch/journal.js,
// access/messages/*.json, ...). Never run this against a hosted deployment.
import {readFileSync, writeFileSync, readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {join, resolve} from 'node:path';
import {pathToFileURL, fileURLToPath} from 'node:url';

const [pair, ...only] = process.argv.slice(2);
if (!pair) {
  console.error('usage: apply.mjs <pair-dir> [item-id ...]');
  process.exit(2);
}
const site = resolve(pair, 'cawmmunity.tech');
const pub = join(site, 'public');
const here = fileURLToPath(new URL('.', import.meta.url));
const files = readdirSync(join(here, 'items')).filter(f => f.endsWith('.mjs')).sort();

const count = (text, needle) => text.split(needle).length - 1;

for (const file of files) {
  const {default: item} = await import(pathToFileURL(join(here, 'items', file)));
  if (only.length && !only.includes(item.id)) continue;
  for (const edit of item.edits ?? []) {
    const path = join(pub, edit.file);
    const text = readFileSync(path, 'utf8');
    const seen = count(text, edit.find);
    const want = edit.times ?? 1;
    if (seen !== want) throw new Error(`${item.id}: ${edit.file} has ${seen} matches, expected ${want}: ${edit.find.slice(0, 80)}`);
    writeFileSync(path, text.split(edit.find).join(edit.replace));
  }
  for (const add of item.append ?? []) {
    const path = join(pub, add.file);
    const text = readFileSync(path, 'utf8');
    if (text.includes(add.text)) continue;
    writeFileSync(path, text + '\n/* demo-usability: ' + item.id + ' */\n' + add.text + '\n');
  }
  console.log('applied', item.id, '-', item.title);
}

execFileSync(process.execPath, ['build-worker.mjs', 'cawmmunity.tech'], {cwd: site, stdio: 'inherit'});
console.log('rebuilt', join(site, 'dist/server/index.js'));
