// Standalone mirror. No browser, network, live account or special library.
// Create a new, empty destination. Never overwrite a web root or a file.
import assert from 'node:assert/strict';
import {mkdirSync,writeFileSync,readFileSync,lstatSync,realpathSync} from 'node:fs';
import {join,resolve,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {readGallery} from './art-library.mjs';
const folder=join(import.meta.dirname,'gallery');
assert(process.argv.length===3,'node restore-art.mjs NEW_EMPTY_DIRECTORY');
const out=resolve(process.argv[2]);
assert.equal(realpathSync(dirname(out)),dirname(out),'Choose a physical directory');
assert.equal(lstatSync(out,{throwIfNoEntry:false}),undefined);
const {core,groups}=readGallery(folder,'e521fe9a22750001f359a1c741353b3cbe9668b7');
const all=new Map(Object.entries(core));
for(const group of groups){
  const pack=readFileSync(join(folder,group.pack));
  for(const [path,offset,length] of group.parts)all.set(path.slice(1),pack.subarray(offset,offset+length));
}
const index=JSON.parse(readFileSync(join(folder,'gallery.json')));
const members=Object.values(index).flatMap(item=>item.members);
assert.equal(all.size,members.length);
for(const [name,size,digest] of members){
  assert(/^[a-z][a-z0-9-]+\.webp$/.test(name));
  const bytes=all.get(name);
  assert.equal(bytes.length,size);
  assert.equal(createHash('sha256').update(bytes).digest('hex'),digest);
}
mkdirSync(out,{mode:0o700});
for(const [name,bytes] of all){
  const file=join(out,name);
  writeFileSync(file,bytes,{flag:'wx',mode:0o600});
  assert(readFileSync(file).equals(bytes));
}
console.log(all.size,'independently deployable WebPs verified from local files.');
