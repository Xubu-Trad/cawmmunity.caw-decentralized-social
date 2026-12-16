// Reconstruct old, one-site and paired workers without a hosting account.
// All worker calls, API identities and SQLite rows are local test fixtures.
import {mkdtempSync,mkdirSync,readFileSync,readdirSync,writeFileSync,copyFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {build,sha} from '../reading/host.mjs';
import {separate} from './separate.mjs';

assert.equal(process.argv.length,4,'Usage: node transition.mjs REVIEWED_PREVIEW NEW_DIRECTORY');
const preview=resolve(process.argv[2]);
const out=resolve(process.argv[3]);
const source=fileURLToPath(new URL('../',import.meta.url));
const script=fileURLToPath(new URL('./phase.mjs',import.meta.url));
const workers={
  tech11:'9bc003a43e6b2526f0822ff9e7fbeb5e5ca3c8af7def44fe42e0cab495e5e4ca',
  codes14:'caadb271c66e8e6f72c39cc34ccb7f67c8b6a99c946b9dd40bada710e5d617c2',
  'tech-A':'58dbfd334dc1dcdf89c542047da10469b80506ae1e843e9143fa51df533406a4',
  'codes-A':'ec6e658c72db142bbdee641f4e7b181438d219323f4d07cab611185e3e90d5eb',
  'tech-P':'beab99d87f80ca67b9acf5b5abed05563371f0417463f9bc89b6a4c06430952e',
  'codes-P':'191b23e0f645eda5b4b1608898cb841eb60fbe8612d6b73710c66cb7f629faff'
};
const photo=readFileSync(join(source,'test-flock.mjs'),'utf8').match(/\/9j\/[A-Za-z0-9+/]{100,}={0,2}/)?.[0];
assert.equal(sha(photo),'9be9794edce1e67cbe1146fe79aeed9ead62bbc50b408015e69c209769d10efc');
const local=mkdtempSync(join(tmpdir(),'reading-trial-'));
const temp=path=>join(local,path);
const read=path=>readFileSync(join(source,path));
const put=(path,bytes)=>writeFileSync(path,bytes,{flag:'wx'});
const run=(cwd,...args)=>execFileSync(process.execPath,['--no-warnings',...args],{cwd,timeout:90000,
  env:Object.fromEntries(['PATH','LANG','SystemRoot','TEMP','TMP','TMPDIR'].filter(k=>process.env[k]).map(k=>[k,process.env[k]]))});
const report={status:'INCOMPLETE',workers,synthetic:true,hosting:'NOT_RUN',realAuthentication:'NOT_RUN',online:false,cases:{}};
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
}
try{
  mkdirSync(out);
  mkdirSync(join(out,'pages'));
  separate(preview,temp('first'));
  const packages=readFileSync(temp('first/separate.json'));
  assert.equal(sha(packages),'2d9eb39b56513f8e1b52ec0fa2ea9d025dd5f16f280e6f1b089612db0e8ac3ee');
  put(join(out,'separate.json'),packages);
  for(const key of Object.keys(workers)){
    const name='cawmmunity.'+key.slice(0,-2);
    const dir=key.endsWith('-A')?temp('first/'+name):temp(key);
    if(['tech11','codes14'].includes(key))oldSite(name,dir);
    if(['tech-P','codes-P'].includes(key))build(preview,name,dir);
    await pages(key,name,dir);
  }
  for(const item of ['guide','journal','matched','guideThenJournal','journalThenGuide']){
    const steps=[];
    const trial=temp(item);
    mkdirSync(trial);
    for(const name of Object.keys(workers))copyFileSync(temp(name+'.mjs'),join(trial,name+'.mjs'));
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
