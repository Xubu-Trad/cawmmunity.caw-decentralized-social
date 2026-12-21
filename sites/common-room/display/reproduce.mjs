// node sites/common-room/display/reproduce.mjs /private/NEW_OUTPUT
// Public files only. No sign-in, private configuration, service or database.
import {execFileSync} from 'node:child_process';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFileSync,existsSync,mkdirSync,realpathSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const evidence={
  codes:'740e976a26c96c3cf1f0f6a3c913b9430e9f0cabe68c8d505b8744edaec0ba4d',
  tech:'495165e3529592e320f071bfb5155c1ef787f66cbf9f79782f9bc5543b958f55'
};
const id='c8680c268fe2c6562e7b6a8a308215d4130dc882';
const dir=fileURLToPath(new URL('.',import.meta.url));
const exec=(file,...args)=>execFileSync(process.execPath,[join(dir,file),...args],{stdio:'inherit'});
const packageOnly=process.argv.length===4&&process.argv[3]==='--package-only';
assert((process.argv.length===3||packageOnly)&&process.argv[2]&&!process.argv[2].startsWith('--'),
  'usage: node reproduce.mjs NEW_PRIVATE_DIRECTORY [--package-only]');
const root=resolve(process.argv[2]);
assert(!existsSync(root),'need a fresh output path');
mkdirSync(root,{mode:0o700});
assert.equal(realpathSync(root),root);
const base=join(root,'reading171'),pair=join(root,'pair');
exec('../reading/reproduce.mjs',base,...process.argv.slice(3));
exec('build.mjs',join(base,'pair'),pair,id);
const meta=JSON.parse(readFileSync(join(pair,'build.json'),'utf8'));
assert.equal(meta.after,'Reading 17.2 · The Common Room · c8680c268f · 2026-12-20');
for(const [site,digest] of Object.entries(evidence)){
  const file=join(pair,'cawmmunity.'+site,'dist/server/index.js');
  const hash=createHash('sha256').update(readFileSync(file)).digest('hex');
  assert.equal(hash,digest,site+' worker hash');
  assert.equal(meta.builds[site].worker,digest);
}
if(!packageOnly)exec('../asset-check.mjs',pair);
console.log('Matched both Reading 17.2 workers. The trial uses placeholder manifests.');
