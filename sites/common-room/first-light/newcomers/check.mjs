// Compare a pristine Reading 17.4.19 pair with the exact candidate, without
// reading site credentials, stored accounts, database rows or private inputs.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,lstatSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
import {prepare,version} from './build.mjs';

const [prior,after,rev]=process.argv.slice(2);
assert.equal(process.argv.length,5,'node check.mjs BEFORE_PAIR AFTER_PAIR GUIDE_REVISION');
const stamp=version(rev),digest=b=>createHash('sha256').update(b).digest('hex');
const catalog=JSON.parse(readFileSync(new URL('./tours.json',import.meta.url)));
assert.equal(Object.keys(catalog).length,29);
for(const row of Object.values(catalog)){
  assert.equal(row.length,12);
  for(const value of row)assert(typeof value==='string'&&value.trim().length&&!/[<>]/.test(value));
}
const paths=(root,prefix='')=>readdirSync(join(root,prefix)).sort().flatMap(k=>{
  const file=prefix+k,st=lstatSync(join(root,file));
  if(st.isDirectory())return paths(root,file+'/');
  assert(st.isFile(),file);
  return [file];
});
const read=(dir,k)=>readFileSync(join(dir,k));
const summary=[];
for(const key of ['codes','tech']){
  const site='cawmmunity.'+key;
  const old=resolve(prior,site),next=resolve(after,site);
  const {assets}=prepare(old,key,rev);
  assert.throws(()=>prepare(old,key==='codes'?'tech':'codes',rev),/unexpected base/);
  assert.throws(()=>prepare(next,key,rev),/unexpected base/);
  const companion=key==='codes'?'tech.html':'codes.html';
  assert.deepEqual([...assets.keys()].sort(),
    ['index.html',companion,'technical.html','reference.html','edition.js','reading.js','tours.css','tours.js'].sort());
  const before=join(old,'public'),afterDir=join(next,'public');
  const original=paths(before),built=paths(afterDir);
  assert.deepEqual(built,[...new Set([...original,...assets.keys()])].sort());
  for(const name of built){
    const expected=assets.has(name)?Buffer.from(assets.get(name)):read(before,name);
    assert.equal(digest(read(afterDir,name)),digest(expected),name);
  }
  assert(read(next,'build-worker.mjs').equals(read(old,'build-worker.mjs')));
  if(key==='tech')assert(read(next,'flock-api.mjs').equals(read(old,'flock-api.mjs')));
  else for(const root of [old,next])assert.equal(lstatSync(join(root,'flock-api.mjs'),{throwIfNoEntry:false}),undefined);
  const simulation=assets.get('technical.html');
  for(const text of ['d42ece9e26','node server.mjs','5,000 CAW','60d2b10dd7','8e00a687ed',
    'END / FICTIONAL CHECK ONLY / ON HOLD','Independent recovery is on hold','No public CAW deployment is approved',
    'GitHub is public','--ignore-scripts','22390cc24760673a5b89c6c139c2768caed5d1ec060369af33f308948c5a93d9'])
    assert(simulation.includes(text),text);
  for(const file of ['index.html',companion,'technical.html','reference.html']){
    const html=assets.get(file);
    assert(html.includes(stamp)&&!html.includes('testnet.cawmmunity.tech'));
    assert(!html.includes('/tree/research/deployment-bound-sepolia'));
    const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(ids.length,new Set(ids).size,file);
    for(const [,h] of html.matchAll(/\shref="([^"]+)"/g)){
      const url=new URL(h,'https://'+site+'/'+file);
      if(url.hostname!==site||!url.pathname.endsWith('.html'))continue;
      const page=decodeURIComponent(url.pathname.slice(1));
      assert(built.includes(page),file+' links to missing '+page);
      if(url.hash&&page==='technical.html')assert(simulation.includes('id="'+url.hash.slice(1)+'"'),h);
    }
  }
  const tech=assets.get(key==='tech'?'index.html':companion);
  const guide=assets.get(key==='codes'?'index.html':companion);
  assert(tech.includes('id="first-steps"')&&guide.includes('id="first-steps"'));
  assert(tech.includes('href="https://cawmmunity.codes/"'));
  assert(guide.includes('href="https://cawmmunity.tech/#journal"'));
  assert(guide.includes('href="https://cawmmunity.tech/#wallet"'));
  assert(!/href="(?:tech|codes)\.html/.test(tech+guide));
  assert(assets.get('reading.js').includes("link.href='technical.html#one-name'"));
  assert(!/\b(?:fetch|XMLHttpRequest|WebSocket|innerHTML|localStorage|sessionStorage|sendBeacon)\b/.test(assets.get('tours.js')));
  const worker=read(next,'dist/server/index.js');
  assert(worker.length<33554432);
  summary.push({site,publicFiles:built.length,unchanged:built.length-assets.size,workerBytes:worker.length,sha256:digest(worker)});
}
console.log(JSON.stringify({priority1:'Independent recovery on hold',stamp,summary},null,2));
