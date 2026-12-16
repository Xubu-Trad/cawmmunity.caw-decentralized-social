// Offline reproduction of the *shape* of the partial stop in #96.
// A second operator can use their own 39 records. A successful rehearsal
// does not attest who collected them and does not run transaction execution.
import assert from 'node:assert/strict';
import {existsSync,mkdirSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {snapshot} from '../independent/acquire.mjs';
import {restore,separate} from './recover.mjs';
import {directory,persist} from './rebuild.mjs';
import {json,limits,sha} from './references.mjs';

const block='12332195';
const next=block+'/proof-37-0.json';
const digest=(folder,name)=>sha(snapshot(join(folder,block,name)));
const state=(start,source,proofs,destination)=>restore({start,source,proofs,destination});
const checks=Object.keys(limits);
function closed(data){
  for(const field of checks)assert.equal(data[field],false,field);
  assert.equal(data.upstreamStatelessWitnessRequired,false);
  assert.equal(data.acquisitionNetwork,false);
  assert.equal(data.stages.retainedExecution,'NOT_RUN');
}

export async function rehearse({start,source,partial,copies,output},notify=()=>{}){
  assert(copies.length>0 && copies.length<=3);
  const [base,earlier,out,...later]=separate(source,partial,output,...copies);
  for(const root of [base,earlier,...later])directory(root);
  assert(!existsSync(out));
  const sub=join(earlier,block);
  directory(sub);
  const names=readdirSync(sub).filter(name=>/^proof-[0-9]{1,3}-[0-9]{1,5}\.json$/.test(name)).sort();
  assert.equal(names.length,39);
  const prior=names.map(name=>[name,digest(earlier,name)]);
  const work=join(out,'resume'),assembled=join(work,'from-proofs');
  const evidence={result:'INCOMPLETE',...limits,readOnly:true,signed:false,network:false,
    retainedCount:prior.length,retainedIndexSha256:sha(json(prior))};
  mkdirSync(out,{mode:0o700});
  notify('partial records');
  const first=await state(start,base,[earlier],work);
  persist(join(out,'first.json'),json(first));
  closed(first);
  assert.equal(first.result,'INCOMPLETE');
  assert.equal(first.stages.headersAndPayloads,'REFERENCES_ONLY');
  assert.equal(first.stages.parentState,'INCOMPLETE');
  assert.deepEqual(first.firstUnavailable,{stage:'proof paths',record:next,kind:'record'});
  evidence.firstUnavailable=first.firstUnavailable;
  const retained=()=>assert.deepEqual(names.map(name=>[name,digest(assembled,name)]),prior);
  retained();
  notify('control with a changed first record');
  const broken=join(out,'changed');
  mkdirSync(broken,{mode:0o700});
  mkdirSync(join(broken,block),{mode:0o700});
  const key='proof-0-0.json';
  const proof=JSON.parse(snapshot(join(sub,key)));
  proof.balance=proof.balance==='0x0'?'0x1':'0x0';
  persist(join(broken,block,key),json(proof));
  const fault=await state(start,base,[broken,earlier],join(out,'control'));
  closed(fault);
  assert.equal(fault.result,'INCOMPLETE');
  assert.deepEqual(fault.firstUnavailable,
    {stage:'proof paths',record:block+'/'+key,kind:'rejected',sourceIndex:0});
  evidence.invalidFirstSource=fault.firstUnavailable;
  notify('verified continuation from ordinary proof sets');
  const result=await state(start,base,[earlier,...later],work);
  persist(join(out,'second.json'),json(result));
  closed(result);
  assert.equal(result.result,'INPUTS_ONLY');
  assert.equal(result.stages.parentState,'VERIFIED_INPUTS');
  assert.equal(result.history.records,35);
  const [{blocks}]=result.assemblyAttempts;
  assert.deepEqual(blocks.map(b=>[b.block,b.retained,b.created]),[[12332195,43,495],[12333044,0,641]]);
  retained();
  assert.deepEqual(names.map(name=>[name,digest(earlier,name)]),prior);
  evidence.blocks=blocks;
  evidence.history=result.history;
  evidence.result='PROOF_RESUMPTION_ONLY';
  return evidence;
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [start,source,output,partial,...copies]=process.argv.slice(2);
  if(!partial||!copies.length||copies.length>3){
    console.error('Use ROOT CORE NEW_WORK PARTIAL_39 ADDITIONAL_SET...');
    process.exitCode=1;
  }else{
    try{
      const result=await rehearse({start,source,output,partial,copies},s=>console.error('Checking',s));
      console.log(JSON.stringify(result,null,2));
    }catch{
      console.log(JSON.stringify({result:'INCOMPLETE',...limits,stage:'proof resumption'}));
      console.error('Keep the observed first.json or second.json, if present. Use a fresh output directory for a new trial.');
      process.exitCode=2;
    }
  }
}
