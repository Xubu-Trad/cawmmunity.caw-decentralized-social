// Explicit local rehearsal only. Fetch the exact public files a visitor can
// choose. This tool accepts no provider, credentials, posts or language text.
// node local-reader/fetch-packs.mjs DIRECTORY [ja/en en/ja en/es ...]
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,lstatSync,mkdirSync,readFileSync,realpathSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {catalog} from './assemble.mjs';
const [dir,...pairs]=process.argv.slice(2);
assert(dir,'Choose a dedicated directory outside the website');
if(!pairs.length)pairs.push('ja/en','en/ja','en/es');
assert(pairs.length<=12);
const list=[catalog.engine];
for(const pair of new Set(pairs)){
  assert(Object.hasOwn(catalog.packs,pair),'Missing pinned pair');
  for(const [,id,n,h] of catalog.packs[pair][1])list.push(['main-workspace/translations-models-v2/'+id+'.zst',n,h]);
}
if(!existsSync(dir))mkdirSync(dir,{mode:0o700});
assert(lstatSync(dir).isDirectory()&&realpathSync(dir)===resolve(dir),'Use a direct directory');
for(const [path,size,digest] of list){
  assert(/^main-workspace\/translations-(wasm|models-v2)\/[a-f0-9-]+\.(zst|wasm)$/.test(path));
  assert(Number.isSafeInteger(size)&&size>0&&size<=64000000);
  assert(/^[a-f0-9]{64}$/.test(digest));
  const file=join(dir,digest+'.bin'),present=existsSync(file);
  let bytes;
  if(present){
    const stat=lstatSync(file);
    assert(stat.isFile()&&stat.size===size,'Remove the incomplete file from the test cache');
    bytes=readFileSync(file);
  }else{
    const r=await fetch('https://firefox-settings-attachments.cdn.mozilla.net/'+path,{
      redirect:'error',credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(120000)
    });
    assert.equal(r.status,200);
    const b=new Uint8Array(size);
    let i=0;
    for await(const part of r.body){assert(i+part.length<=size);b.set(part,i);i+=part.length}
    assert.equal(i,size);
    bytes=b;
  }
  assert.equal(createHash('sha256').update(bytes).digest('hex'),digest);
  if(!present)writeFileSync(file,bytes,{flag:'wx',mode:0o600});
  console.log(digest,size,present?'verified locally':'verified and saved');
}
