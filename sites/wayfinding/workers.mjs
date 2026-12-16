// Separate rehearsals for live, UI 1.1, first and paired reading versions. Adapted from ../reader-review/transition.mjs.
// All worker calls, API identities and SQLite rows are local test fixtures.
import {mkdtempSync,mkdirSync,readFileSync,readdirSync,writeFileSync,copyFileSync,linkSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {sha} from '../reading/host.mjs';
const [input,output,...extra]=process.argv.slice(2);
assert.ok(input && output && !extra.length,'Usage: workers.mjs BUILD_ROOT NEW_OUTPUT');
const root=resolve(input),out=resolve(output);
const source=fileURLToPath(new URL('../',import.meta.url));
const script=fileURLToPath(new URL('./phase.mjs',import.meta.url));
const pagesByKey={};
const workers={
  tech11:'9bc003a43e6b2526f0822ff9e7fbeb5e5ca3c8af7def44fe42e0cab495e5e4ca',
  codes14:'caadb271c66e8e6f72c39cc34ccb7f67c8b6a99c946b9dd40bada710e5d617c2'
};
const roles={english:'E',first:'A',paired:'P'};
const directories={};
const releases={};
let revision;
for (const [mode,label] of Object.entries(roles)){
  const dir=join(root,mode);
  const raw=readFileSync(join(dir,'release.json'));
  releases[mode]=sha(raw);
  const manifest=JSON.parse(raw);
  assert.equal(manifest.mode,mode);
  assert.equal(manifest.edition,mode==='english'?'UI 1.1':'Reading 7');
  assert.equal(manifest.publicTransactions,false);
  assert.equal(manifest.live,false);
  assert.equal(manifest.release,'HOLD');
  assert.match(manifest.revision,/^[0-9a-f]{40}$/);
  revision??=manifest.revision;
  assert.equal(manifest.revision,revision);
  const list=readFileSync(join(dir,'preview/SHA256SUMS'));
  assert.equal(sha(list),manifest.inventory);
  const pins=new Map(String(list).trimEnd().split('\n').map(s=>s.split('  ').reverse()));
  assert.equal(pins.size,mode==='english'?155:204);
  for(const domain of ['cawmmunity.tech','cawmmunity.codes']){
    const d=join(dir,domain);
    const key=domain.split('.')[1]+'-'+label;
    const site=manifest.sites.find(x=>x.domain===domain);
    assert.equal(sha(readFileSync(join(d,'build-worker.mjs'))),site.builder);
    assert.equal(site.database,domain.endsWith('tech')?'DB':null);
    const files=readdirSync(join(d,'public'));
    assert.equal(files.length,site.assets);
    for(const f of files)assert.equal(sha(readFileSync(join(d,'public',f))),pins.get(domain+'/'+f));
    workers[key]=site.worker;
    pagesByKey[key]={commit:manifest.revision,edition:manifest.edition,worker:site.worker,index:pins.get(domain+'/index.html')};
    directories[key]=d;
  }
}
const photo=readFileSync(join(source,'test-flock.mjs'),'utf8').match(/\/9j\/[A-Za-z0-9+/]{100,}={0,2}/)?.[0];
assert.equal(sha(photo),'9be9794edce1e67cbe1146fe79aeed9ead62bbc50b408015e69c209769d10efc');
const local=mkdtempSync(join(tmpdir(),'reading-trial-'));
const temp=path=>join(local,path);
const read=path=>readFileSync(join(source,path));
const put=(path,bytes)=>writeFileSync(path,bytes,{flag:'wx'});
const run=(cwd,...args)=>execFileSync(process.execPath,['--no-warnings',...args],{cwd,timeout:90000,
  env:Object.fromEntries(['PATH','LANG','SystemRoot','TEMP','TMP','TMPDIR'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]))});
const report={status:'INCOMPLETE',workers,synthetic:true,hosting:'NOT_RUN',realAuthentication:'NOT_RUN',online:false,cases:{},releases,revision,pagesByKey,blocked:[]};
globalThis.fetch=()=>{throw Error('no upstream requests')};
function oldSite(name,dir){
  const sourceCode=read('build-worker.mjs');
  assert.equal(sha(sourceCode),'38f60ad1fbc2b4809f9a81d19362b276747ec9674ab3759c0ed061048a9600d2');
  mkdirSync(dir);
  const files=join(source,'dist',name);
  const tech=name==='cawmmunity.tech';
  for(const p of ['.openai','public',...(tech?['drizzle']:[])])mkdirSync(join(dir,p));
  put(join(dir,'.openai/hosting.json'),tech?'{"d1":"DB"}':'{}');
  put(join(dir,'build-worker.mjs'),sourceCode);
  for(const file of readdirSync(files))copyFileSync(join(files,file),join(dir,'public',file));
  if(tech){
    const service=read('flock-api.mjs');
    assert.equal(sha(service),'3fc91ccc4e100846d8cf290a1a8289059a8ef62cf0bb1db33e144fdbbfb11c94');
    put(join(dir,'flock-api.mjs'),service);
    for(const file of ['0000_flock.sql','0001_note_photos.sql'])put(join(dir,'drizzle',file),read('drizzle/'+file));
  }
  run(dir,'build-worker.mjs',name);
}
async function pages(key,name,dir){
  // Capture locally computed, signed-out responses, keeping their policies and response codes.
  const payload=readFileSync(join(dir,'dist/server/index.js'));
  assert.equal(sha(payload),workers[key],key);
  put(temp(key+'.mjs'),payload);
  const {default:app}=await import(pathToFileURL(temp(key+'.mjs')).href);
  const base=join(out,'pages',key);
  mkdirSync(base);
  const index={};
  let i=0;
  for(const path of [...readdirSync(join(dir,'public')),'api/flock','']){
    const res=await app.fetch(new Request('https://'+name+'/'+path),{});
    const file='reply-'+ ++i;
    put(join(base,file),Buffer.from(await res.arrayBuffer()));
    index['/'+path]={status:res.status,headers:Object.fromEntries(res.headers),file};
  }
  assert.equal(index['/'].status,200);
  put(join(base,'index.json'),JSON.stringify(index));
  if (!pagesByKey[key])return;
  const req=(suffix,method='GET')=>app.fetch(new Request('https://'+name+suffix,{method}),{});
  for(const q of ['?wallet=1&sign=1','?mode=live&testnet=1&relay=true','?activate=1&chainId=11155111']){
    const page=await req('/'+q);
    assert.equal(page.status,200);
    assert.equal(sha(Buffer.from(await page.arrayBuffer())),pagesByKey[key].index);
  }
  const paths=['wallet','connect','claim','register','transfer','deposit','withdraw','stake','unstake','post','like','recaw','follow','sponsor','sign','broadcast','relay','send'];
  let count=0;
  for (const path of paths)for(const method of ['GET','POST'])for(const front of ['/api/','/']){
    const r=await req(front+path,method);
    assert.ok([403,404,405,503].includes(r.status),[name,path,front,method,r.status].join(' '));
    assert.equal(r.headers.has('location'),false);
    count++;
  }
  report.blocked.push({key,paths:count,unchangedQueries:3});

}
try{
  mkdirSync(out);
  mkdirSync(join(out,'pages'));
  for(const key of Object.keys(workers)){
    const name='cawmmunity.'+key.slice(0,-2);
    const dir=directories[key]??temp(key);
    if(['tech11','codes14'].includes(key))oldSite(name,dir);
    await pages(key,name,dir);
  }
  const orders=['englishGuide','englishJournal','englishBoth','firstOverEnglish','reverseOverEnglish',
    'guide','journal','matched','guideThenJournal','journalThenGuide'];
  for(const item of orders){
    const steps=[];
    const trial=temp(item);
    mkdirSync(trial);
    put(join(trial,'pages.json'),JSON.stringify(pagesByKey));
    for(const name of Object.keys(workers))linkSync(temp(name+'.mjs'),join(trial,name+'.mjs'));
    for(const name of ['0000_flock.sql','0001_note_photos.sql'])put(join(trial,name),read('drizzle/'+name));
    put(join(trial,'two-pixel.txt'),photo);
    for(const phase of ['seed','read-new','rollback','forward']){
      const result=JSON.parse(run(trial,script,phase,item));
      assert.equal(result.phase,phase);
      assert.equal(result.callsOutsideWorker,0);
      steps.push(result);
    }
    report.cases[item]=steps;
    console.log(item,steps.length,'phases verified');
  }
  report.status='PASS_WITHIN_SCOPE';
  put(join(out,'transitions.json'),JSON.stringify(report,null,2)+'\n');
  console.log(report.status,sha(readFileSync(join(out,'transitions.json'))));
}finally{
  rmSync(local,{recursive:true,force:true});
}
