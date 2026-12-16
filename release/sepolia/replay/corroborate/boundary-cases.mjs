// Verify a real observation once. Require each independent implementation
// to reject each contradictory input on its own, without a fingerprint shortcut.
import assert from 'node:assert/strict';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {windowProof} from './window.mjs';
import {validateBoundary,boundaryInput} from './boundary.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {createHash} from 'node:crypto';
const [file,digest,target,locator,...args]=process.argv.slice(2);
const accepted=await windowProof(['verify',...args]);
const raw=snapshot(file);
assert.equal(createHash('sha256').update(raw).digest('hex'),digest);
const record=decode(raw);
const b=Number(target),at=Number(locator);
const answer=await validateBoundary(accepted,b,at,record);
const input=boundaryInput(accepted,b,at,record);
const tmp=mkdtempSync(join(tmpdir(),'rings-'));
const binary=join(tmp,'verify');
const tests=[];
const path=x=>fileURLToPath(new URL(x,import.meta.url));
const inspect=v=>spawnSync(binary,['--boundary'],{input:JSON.stringify(v),encoding:'utf8',timeout:15000,maxBuffer:65536});
const flip=(x,k)=>x[k]=x[k].slice(0,-1)+(x[k].endsWith('1')?'0':'1');
async function reject(label,fn){
  const value=structuredClone(input);
  fn(value);
  assert.notDeepEqual(value,input,label);
  const trial=inspect(value);
  assert.equal(trial.status,1,label);
  assert.equal(trial.stdout,'',label);
  assert.match(trial.stderr,/^INCOMPLETE\./,label);
  const {state,checkpoint,boundary,at,before,after,sources}=value;
  // Rebuild all the labels too, so only the mathematical relationships can refuse it.
  await assert.rejects(validateBoundary({...accepted,slot:checkpoint,stateRoot:state},boundary,at,
    {...record,boundary,at,before,after,sources}),undefined,label);
  tests.push(label);
}
try{
  execFileSync('go',['build','-mod=readonly','-o',binary,path('lineage.go')],{
    cwd:path('../geth/'),timeout:180000,env:{...process.env,GOTOOLCHAIN:'local',GOWORK:'off',GOFLAGS:'',CGO_ENABLED:'0',GOPROXY:'off'}});
  const run=inspect(input);
  assert.equal(run.status,0,run.stderr);
  assert.deepEqual(JSON.parse(run.stdout),answer);
  await reject('unrelated state',v=>flip(v,'state'));
  await reject('outside ring',v=>v.checkpoint=v.boundary+8192);
  await reject('wrong epoch',v=>v.boundary-=32);
  await reject('nonboundary',v=>v.boundary--);
  await reject('substituted time',v=>v.at++);
  await reject('missing response',v=>v.sources.pop());
  await reject('same source twice',v=>v.sources[1]=v.sources[0]);
  await reject('reordered headers',v=>[v.before,v.after]=[v.after,v.before]);
  for(const key of ['before','after']){
    for(const field of ['parent_root','body_root','state_root'])await reject(key+' '+field,v=>flip(v[key],field));
    for(const field of ['slot','proposer_index'])await reject(key+' '+field,v=>v[key][field]=String(Number(v[key][field])+1));
  }
  for(const [i,source] of record.sources.entries()){
    const r=v=>v.sources[i].roots;
    const name=source.provider+' ';
    for(const key of ['address','storageHash','codeHash'])await reject(name+key,v=>flip(r(v),key));
    await reject(name+'account proof',v=>flip(r(v).accountProof,0));
    await reject(name+'missing branch',v=>r(v).storageProof.shift());
    for(const j of [0,1]){
      const s=v=>r(v).storageProof[j];
      for(const field of ['key','value'])await reject(name+field+j,v=>flip(s(v),field));
      await reject(name+'branch '+j,v=>flip(s(v).proof,0));
    }
  }
  console.log(JSON.stringify({scope:'FINALIZED_ANCESTOR_ONLY',anchor:accepted.slot,boundary:b,at,
    ...answer,packetSha256:digest,refusedByBoth:tests.length,tests},null,2));
}finally{rmSync(tmp,{recursive:true,force:true})}
