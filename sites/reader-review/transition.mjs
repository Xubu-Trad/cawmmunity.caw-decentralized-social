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
  'tech-A':'9985d1773da5b58e13ac9e047c64d6b4c0f66bc65af2da1a66fd17aa9e7a6aeb',
  'codes-A':'6a920af0ba699921c73a26dd2d421f9318d5a26a0c64d4cc188a7218fe763c57',
  'tech-P':'0073632b884115c935f732abef69cfb7b8d03f3322c9cfb9f3168e81cf82f060',
  'codes-P':'82dedde170004e0b19c3375b431a73a625cbbdd7f3395c129eee8e229e3985a6'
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
  assert.equal(sha(packages),'8a4a9f2b1ace9493c4b0615a080b9f0900bbd63519e11addd5701ede475d6ed8');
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
