// node sites/common-room/reading/reproduce.mjs /private/NEW_OUTPUT
// Public files only. No sign-in, private configuration, service or database.
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFileSync,existsSync,mkdirSync,realpathSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const evidence={
  codes:'d871c77a58c55a314b981207a892e9106e1d64e367d7c963a0b6327dd3fe5244',
  tech:'97a64efb6e05e1f0258d807f845bbb3f134d6f2897e14dd522a35619cb5fc482'
};
const id='ce7a67707d4c0a55e417238a2f527c9374ec278c';
const dir=fileURLToPath(new URL('.',import.meta.url));
const exec=(file,...args)=>execFileSync(process.execPath,[join(dir,file),...args],{stdio:'inherit'});
const packageOnly=process.argv.length===4&&process.argv[3]==='--package-only';
assert((process.argv.length===3||packageOnly)&&process.argv[2]&&!process.argv[2].startsWith('--'),
  'usage: node reproduce.mjs NEW_PRIVATE_DIRECTORY [--package-only]');
const root=resolve(process.argv[2]);
assert(!existsSync(root),'need a fresh output path');
mkdirSync(root,{mode:0o700});
assert.equal(realpathSync(root),root);
const base=join(root,'reading17'),pair=join(root,'pair');
exec('../rebuild.mjs',base);
exec('tune.mjs',join(base,'pair'),pair,id);
const meta=JSON.parse(readFileSync(join(pair,'build.json'),'utf8'));
assert.equal(meta.after,'Reading 17.1 · The Common Room · ce7a67707d · 2026-12-20');
for(const [site,digest] of Object.entries(evidence)){
  const file=join(pair,'cawmmunity.'+site,'dist/server/index.js');
  const hash=createHash('sha256').update(readFileSync(file)).digest('hex');
  assert.equal(hash,digest,site+' worker hash');
  assert.equal(meta.builds[site].worker,digest);
}
if(!packageOnly)exec('../asset-check.mjs',pair);
console.log('Matched both Reading 17.1 workers. The trial uses placeholder manifests.');
