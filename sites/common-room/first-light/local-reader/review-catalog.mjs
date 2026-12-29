// Check fixed public metadata only. No model downloads, browser, profiles,
// Journal content, cookie jar, redirect following or changes to pack pins.
// This is a manual release check. It is never imported by the application.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {catalog} from './assemble.mjs';

assert.deepEqual(process.argv.slice(2),['--public-list'],
  'Add --public-list to read both current Mozilla catalogs over HTTPS');
async function list(collection){
  const url='https://firefox.settings.services.mozilla.com/v1/buckets/main/collections/'+collection+'/records';
  const r=await fetch(url,{signal:AbortSignal.timeout(45000),redirect:'error',credentials:'omit',referrerPolicy:'no-referrer'});
  assert.equal(r.status,200);
  assert.equal(r.headers.has('next-page'),false,'Review additional catalog pages');
  const parts=[];
  let n=0;
  for await(const part of r.body){
    n+=part.byteLength;
    assert(n<=4*1024*1024,'Unexpected metadata size');
    parts.push(part);
  }
  const file=Buffer.concat(parts);
  const {data}=JSON.parse(file.toString('utf8'));
  assert(Array.isArray(data)&&data.length>0);
  return {data,summary:{url,records:data.length,sha256:createHash('sha256').update(file).digest('hex')}};
}
const models=await list('translations-models-v2'),wasm=await list('translations-wasm');
const rows=new Map(),routes=new Set(),unique=new Set();
for(const item of models.data){
  const route=item.sourceLanguage+'/'+item.targetLanguage;
  routes.add(route);
  const key=route+'/'+item.fileType+'/'+item.attachment.location;
  assert(!rows.has(key),'Duplicate record');
  rows.set(key,item);
}
function verify(route,entry){
  const [kind,id,length,hash,size,pin]=entry;
  const path='main-workspace/translations-models-v2/'+id+'.zst';
  const v=rows.get(route+'/'+kind+'/'+path);
  assert(v,'Missing file for '+route+' '+kind);
  assert.deepEqual([v.attachment.size,v.attachment.hash,v.decompressedSize,v.decompressedHash],
    [length,hash,size,pin],'Different metadata for '+route+' '+kind);
}
const [loc,n,h]=catalog.engine;
const engine=wasm.data.filter(x=>x.attachment.location===loc);
assert.equal(engine.length,1);
assert.deepEqual([engine[0].attachment.size,engine[0].attachment.hash],[n,h]);
let references=0;
for(const [route,[,entries]] of Object.entries(catalog.packs)){
  for(const entry of entries){
    verify(route,entry);
    unique.add(entry[3]);
    references++;
  }
  routes.delete(route);
}
// These are in-memory copies of one record. A wrong size, digest or file
// name must never count as a match.
const sample=catalog.packs['ja/en'][1][0];
for(const index of [1,2,3,4,5]){
  const changed=sample.slice();
  changed[index]=typeof changed[index]==='number'?changed[index]+1:changed[index]+'0';
  assert.throws(()=>verify('ja/en',changed),assert.AssertionError);
}
console.log(JSON.stringify({at:new Date().toISOString(),models:models.summary,wasm:wasm.summary,
  covered:Object.keys(catalog.packs).length,extraDirections:[...routes].sort(),
  uniqueModelsAndVocab:unique.size,references,engineMatches:engine.length,badCopiesRejected:5,
  limits:'Current catalog metadata only. No model binaries downloaded, translations scored or signing authority established.'}));
