// Compare the unmodified pair, generated public tree and distributable.
// The two source roots must be Reading 17.4.20. No deployment or database access.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,readdirSync,lstatSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {prepare,version} from './build.mjs';
const [tech,codes,dir,rev]=process.argv.slice(2);
assert.equal(process.argv.length,6,'node check.mjs OLD_TECH OLD_CODES PAIR REVISION');
const stamp=version(rev);
const digest=data=>createHash('sha256').update(data).digest('hex');
const list=(dir,name='')=>readdirSync(join(dir,name)).sort().flatMap(item=>{
  const f=name+item,info=lstatSync(join(dir,f));
  if(info.isDirectory())return list(dir,f+'/');
  assert(info.isFile(),f);
  return [f];
});
const read=(dir,file)=>readFileSync(join(dir,file));
const results=[];
for(const [key,base] of Object.entries({tech,codes})){
  const site='cawmmunity.'+key,root=resolve(dir,site),writer=key==='tech';
  const {assets}=prepare(base,key,rev);
  assert.throws(()=>prepare(root,key,rev));
  assert.throws(()=>prepare(base,writer?'codes':'tech',rev));
  const companion=writer?'codes.html':'tech.html';
  const pages=['index.html',companion,'technical.html','reference.html'];
  const names=[...pages,'tours.js','tours.css','reading.js',...(writer?
    ['continuous.js','continuous.css','i-social.js','i-veil.js','room.js']:[])].map(n=>'public/'+n);
  assert.deepEqual([...assets.keys()].sort(),[...names,...(writer?['flock-api.mjs','drizzle/0003_thread_sizes.sql']:[])].sort());
  const before=list(join(base,'public')),after=list(join(root,'public'));
  const added=writer?['continuous.js','continuous.css']:[];
  assert.deepEqual(after,[...before,...added].sort());
  const protectedFiles=['build-worker.mjs','.openai/hosting.json',...before.map(p=>'public/'+p)];
  for(const f of protectedFiles){
    if(!assets.has(f))assert.equal(digest(read(root,f)),digest(read(base,f)),f);
  }
  for(const [f,bytes] of assets)assert.equal(digest(read(root,f)),digest(bytes),f);
  assert.equal(digest(read(root,'dist/.openai/hosting.json')),digest(read(base,'.openai/hosting.json')));
  if(writer){
    const original=list(join(base,'drizzle'));
    assert.deepEqual(list(join(root,'drizzle')),[...original,'0003_thread_sizes.sql']);
    for(const f of original)assert.equal(digest(read(root,'drizzle/'+f)),digest(read(base,'drizzle/'+f)));
    for(const f of [...original,'0003_thread_sizes.sql'])assert.equal(digest(read(root,'dist/drizzle/'+f)),digest(read(root,'drizzle/'+f)));
    assert.equal(assets.get('drizzle/0003_thread_sizes.sql').split('\n').filter(s=>s&&!s.startsWith('--')).join(''),'ALTER TABLE notes ADD COLUMN thread_sizes TEXT;');
    const script=assets.get('public/continuous.js');
    assert(!/\b(fetch|WebSocket|XMLHttpRequest|sendBeacon|innerHTML|localStorage|sessionStorage|indexedDB|eval)\b/.test(script));
    assert(!script.includes('/*WORDS*/null'));
  }else{
    assert(!existsSync(join(root,'flock-api.mjs'))&&!existsSync(join(root,'dist/drizzle')));
  }
  const technical=assets.get('public/technical.html');
  for(const text of ['d42ece9e26','node server.mjs','5,000 CAW','60d2b10dd7','8e00a687ed','END / FICTIONAL CHECK ONLY / ON HOLD',
    'Independent recovery is on hold','No public CAW deployment is approved','GitHub is public','--ignore-scripts'])assert(technical.includes(text),text);
  for(const name of pages){
    const html=assets.get('public/'+name);
    assert(html.includes(stamp)&&!html.includes('testnet.cawmmunity.tech'));
    const ids=[...html.matchAll(/\sid="([^"]+)"/g)].map(m=>m[1]);
    assert.equal(ids.length,new Set(ids).size,name);
    if(name==='index.html'||name===companion){
      assert(html.includes('id="first-steps"')&&html.includes('class="trail-purpose"'));
      assert.equal(html.includes('src="continuous.js"'),writer);
      if(writer)assert(html.indexOf('src="continuous.js"')<html.indexOf('src="i-veil.js"'));
    }
    for(const [,href] of html.matchAll(/\shref="([^"]+)"/g)){
      const u=new URL(href,'https://'+site+'/'+name);
      if(u.hostname!==site||!u.pathname.endsWith('.html'))continue;
      assert(after.includes(u.pathname.slice(1)),href);
      if(u.hash&&u.pathname==='/technical.html')assert(technical.includes('id="'+u.hash.slice(1)+'"'),href);
    }
  }
  const worker=read(root,'dist/server/index.js');
  assert.equal(worker.includes('publishThread'),writer);
  assert(worker.length<33554432);
  results.push({site,unchanged:after.length-names.length,publicFiles:after.length,bytes:worker.length,sha256:digest(worker)});
}
console.log(JSON.stringify({priority1:'Independent recovery on hold',stamp,results},null,2));
