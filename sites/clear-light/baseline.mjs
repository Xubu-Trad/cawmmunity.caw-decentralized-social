// Create a clean two-site baseline from unmodified local copies of the two
// published projects. Never copy hosting credentials, identity, Git data or DB contents.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync as read,writeFileSync as write,readdirSync,mkdirSync,lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
const [guide,journal,output]=process.argv.slice(2);
assert(guide&&journal&&output);
const hash=b=>createHash('sha256').update(b).digest('hex');
const stamp='Reading 15 · The Outer Frame · dca612b60d · 2026-12-17',revision='dca612b60d669a2df8c2e0dcef2e405f3eacc25d';
const sources=[["cawmmunity.codes","cb67fdc5735fe5833a3d58a19f8434fa3a84d99373848006236a7c20395dab03"],["cawmmunity.tech","71e0ecf50c98c186ad87f4f1bc5fdb3012b77b859b95529a1d847d59779eeb08"]];
const root=resolve(output),rows=[],sites=[];
mkdirSync(root);
for (const [domain,expected] of sources) {
 const database=domain.endsWith('.tech');
 const src=resolve(database?journal:guide),dest=join(root,domain);
 mkdirSync(dest);
 for(const folder of ['public','.openai',...(database?['drizzle']:[])])mkdirSync(join(dest,folder));
 const copy=name=>{
   assert(lstatSync(join(src,name)).isFile());
   const b=read(join(src,name));
   write(join(dest,name),b,{flag:'wx'});return hash(b);
 };
 const files=readdirSync(join(src,'public')).sort();
 assert.equal(files.length,153);
 for(const file of files)rows.push(copy('public/'+file)+'  '+domain+'/'+file);
 const builder=copy('build-worker.mjs');
 const manifest=JSON.parse(read(join(src,'.openai/hosting.json')));
 assert.equal(manifest.d1,database?'DB':undefined);
 write(join(dest,'.openai/hosting.json'),JSON.stringify(database?{version:1,d1:'DB'}:{version:1})+'\n');
 if(database){
   copy('flock-api.mjs');
   assert.deepEqual(readdirSync(join(src,'drizzle')).sort(),['0000_flock.sql','0001_note_photos.sql']);
   for(const file of readdirSync(join(src,'drizzle')))copy('drizzle/'+file);
 }
 execFileSync(process.execPath,['build-worker.mjs',domain],{cwd:dest});
 const worker=hash(read(join(dest,'dist/server/index.js')));
 assert.equal(worker,expected);
 sites.push({domain,worker,builder,database});
}
const bytes=rows.sort().join('\n')+'\n';
const inventory=hash(bytes);
assert.equal(inventory,'3d0e68e6c6b5c0538027a0a8fe52a1548b7dcc784e68c8802a39151ebb1a6d1f');
write(join(root,'SHA256SUMS'),bytes);
write(join(root,'release.json'),JSON.stringify({edition:'Reading 15 · The Outer Frame',stamp,revision,sites,inventory},null,2)+'\n');
console.log('Both public source trees match. Verified',rows.length,'assets and two worker hashes.');
