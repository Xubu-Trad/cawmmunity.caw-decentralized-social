// Offline recovery for the two historical controls. The caller supplies a
// separate starting point and a checked engine installation. No transport
// member is executed or accepted as the operator's decision to trust a root.
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {existsSync,readdirSync} from 'node:fs';
import {separate} from './records.mjs';
export {separate};
import {pathToFileURL} from 'node:url';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {reproduce} from '../portable-inputs/reproduce.mjs';
import {audit,toolchain,options} from '../operator/verify.mjs';
import {list,recoverPeriods} from './periods.mjs';
import {rebuild,directory,persist} from './rebuild.mjs';
import {child,derive} from './neighbor.mjs';
export {child};
import {supply} from './sibling.mjs';
import {matchReplay,bindOperator} from './bind.mjs';
import {splitReview,checkReview,diagnostic} from './review.mjs';
import {limits,sha} from './references.mjs';

const extra='12333044/sibling-'+child+'.json';
const pass='PASS_WITHIN_SCOPE';
const record=(file,data)=>({file,bytes:data.length,sha256:sha(data)});

export async function restore({start,source,observer,destination,proofs=null,archiveOnly=false,batch=false,review=[]},note=()=>{}){
  const stages={headersAndPayloads:'NOT_RUN',parentState:'NOT_RUN',
    retainedExecution:'NOT_RUN',priorOperatorCheck:'NOT_RUN'};
  const out={result:'INCOMPLETE',scope:'TWO_FIXED_SEPOLIA_BLOCKS',stages,readOnly:true,
    acquisitionNetwork:false,signingEnabled:false,publicCawDeploymentVerified:false,
    upstreamStatelessWitnessRequired:true,directReaderProfile:'files',
    archiveCustodyEstablished:false,independentOperatorAcceptance:'NOT_ESTABLISHED',
    currentCheckpointUsable:false,...limits};
  const paths=proofs!==null;
  out.upstreamStatelessWitnessRequired=!paths;
  out.assembly=paths?'proof-records':'pinned-witness';
  let phase='historical selection';
  const step=s=>{phase=s;note(s);};
  try{
    list(start);
    assert.equal(typeof archiveOnly,'boolean');
    assert.equal(typeof batch,'boolean');
    assert(!(archiveOnly || batch) || !paths);
    assert(!batch || !archiveOnly);
    out.selectedHistoricalRoot=start;
    step('source and workspace');
    if(paths)assert(Array.isArray(proofs) && proofs.length>0 && proofs.length<=4);
    [source,destination]=separate(source,destination,...(observer?[observer]:[]),...(proofs||[]));
    assert(Array.isArray(review) && (observer || !review.length));
    if(observer){
      step('operator binary review');
      out.reviewedBinarySha256=await checkReview(resolve(observer),review);
      step('source and workspace');
    }
    directory(source);
    const blocks=join(source,'blocks'),raw=proofs||join(source,'witness');
    const assembled=join(destination,paths?'from-proofs':'assembled');
    const periods=join(destination,'periods');
    const missing=batch?join(destination,'derived.json'):join(source,'supplement.json');
    directory(destination,true);
    step('reference search and proof assembly');
    let state=await rebuild(blocks,raw,assembled);
    out.assemblyAttempts=[state];
    Object.assign(stages,{headersAndPayloads:state.stages.headersAndPayloads,parentState:state.stages.parentState});
    if(batch && (state.status==='INPUTS_ONLY' || state.firstUnavailable?.commitment===child)){
      step('reconstruct a3 from the separate batch member');
      assert(readdirSync(source).every(k=>['SHA256SUMS','blocks','periods','witness','neighbor.json'].includes(k)),
        'keep external proofs and operator reports out of this source');
      out.firstUnavailable={stage:phase,record:'neighbor.json'};
      const {bytes,evidence}=derive(source);
      if(existsSync(missing))assert.ok(snapshot(missing).equals(bytes));
      else persist(missing,bytes);
      out.neighbor=evidence;
      delete out.firstUnavailable;
    }
    if(state.status==='INCOMPLETE'){
      out.firstUnavailable=state.firstUnavailable;
      if(paths || state.firstUnavailable.commitment!==child || state.firstUnavailable.record!==extra)return out;
      step('complete the one missing deletion path');
      out.supplement=await supply(12333044,assembled,'--file',missing);
      if(out.supplement.status!=='SUPPLEMENT_VERIFIED')return out;
      step('validate all retained records');
      const resumed=await rebuild(blocks,raw,assembled);
      out.assemblyAttempts.push(resumed);
      state=resumed;
      if(state.status!=='INPUTS_ONLY'){
        out.firstUnavailable=state.firstUnavailable;
        return out;
      }
      delete out.firstUnavailable;
    }
    assert.equal(state.status,'INPUTS_ONLY');
    if(!paths){
      // A prior run may have assembled this folder from another packet.
      step('match the offline supplement');
      const supplied=snapshot(missing);
      assert.deepEqual(decode(supplied),decode(snapshot(join(assembled,extra))));
      out.supplementFile=record(batch?'derived.json':'supplement.json',supplied);
      if(batch)assert.equal(out.neighbor.proofSha256,out.supplementFile.sha256);
    }
    stages.parentState='VERIFIED_INPUTS';
    stages.retainedExecution='INCOMPLETE';
    step('bootstrap and committee data');
    const store=join(source,'periods');
    directory(store);
    for(const {file,expected} of list(start)){
      out.firstUnavailable={stage:phase,record:'periods/'+file};
      const rec=snapshot(join(store,file));
      assert.equal(sha(rec),expected);
    }
    delete out.firstUnavailable;
    const recovered=await recoverPeriods(start,periods,[store]);
    out.history={status:recovered.status,records:recovered.completed,
      retained:recovered.attempts.filter(a=>a.source==='retained'&&a.status==='MATCH').length};
    if(recovered.status!=='LOCKED_HISTORY_INPUTS_ONLY'){
      out.firstUnavailable={stage:phase,record:recovered.firstUnavailable};
      return out;
    }
    if(!observer){
      stages.retainedExecution='NOT_RUN';
      out.result='INPUTS_ONLY';
      return out;
    }
    step('observer and engine installation');
    directory(resolve(observer));
    const engine=toolchain();
    step('two-block replay');
    const run=await reproduce(periods,resolve(observer),assembled,'files',review,step);
    assert.equal(run.checks.length,2);
    for(const {gas} of run.checks)assert.equal(gas.binarySha256,out.reviewedBinarySha256);
    step('bind both executions and individual receipts');
    out.blocks=matchReplay(start,state,run,out.assembly);
    out.matches=run.recovery.matches;
    out.archives=run.recovery.attempts;
    out.history.proof=run.recovery.proof;
    out.checks=run.checks.map(({account,gas,refused})=>({engines:account.engines,
      observer:gas.observer,binarySha256:gas.binarySha256,refused}));
    out.counts=out.blocks.reduce((n,{receipts:r})=>({
      transactions:n.transactions+r.matched,successful:n.successful+r.successful,
      reverted:n.reverted+r.reverted,logs:n.logs+r.logs}),
      {transactions:0,successful:0,reverted:0,logs:0});
    out.executionVerified=true;
    stages.retainedExecution='VERIFIED_HISTORICAL_ONLY';
    // The ordinary and archive-only routes need no retained
    // provider receipts or reference control. Do not claim their comparison.
    if(paths || archiveOnly || batch){
      out.result='HISTORICAL_REPLAY_ONLY';
      return out;
    }
    stages.priorOperatorCheck='INCOMPLETE';
    step('cross-check prior operator observations');
    const obs=join(source,'observations');
    directory(obs);
    for(const who of ['panda','publicnode','tenderly','thirdweb']){
      directory(join(obs,who));directory(join(obs,'state',who));
    }
    const args=options(['--historical',start,periods,obs,join(assembled,'12332195'),
      out.blocks[0].inputSha256,join(source,'control.ssz')]);
    const result=await audit({...args,engine});
    step('bind overlapping operator case without double counting');
    out.operator=bindOperator(start,out.blocks,result);
    stages.priorOperatorCheck='VERIFIED_WITH_GAPS';
    if(result.sourceCoverage==='PRESENT')stages.priorOperatorCheck='VERIFIED_HISTORICAL_ONLY';
    out.result=pass;
  }catch(error){
    out.firstUnavailable??={stage:phase,kind:error.code==='ENOENT'?'missing':'rejected'};
    note(phase,error);
  }
  return out;
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [mode,start,source,destination,...args]=process.argv.slice(2);
  const paths=['--path-inputs','--path-replay'].includes(mode);
  const archiveOnly=mode==='--archive-replay';
  const batch=['--batch-inputs','--batch-replay'].includes(mode);
  const replay=archiveOnly||['--batch-replay','--historical','--path-replay'].includes(mode);
  let split;
  try{split=splitReview(args,replay)}
  catch(error){console.error('INCOMPLETE.',diagnostic(error));process.exitCode=1}
  const rest=split?.paths||[];
  const observer=replay?rest.shift():null;
  const proofs=paths?rest:null;
  if(!split||!start||!source||!destination||(!paths && !archiveOnly && !batch && !['--inputs','--historical'].includes(mode))
    ||(replay&&!observer)||(paths?rest.length<1||rest.length>4:rest.length!==0)){
    console.error('Use --inputs ROOT STORE WORK or --archive-replay/--historical ROOT STORE WORK OBSERVER');
    console.error('For the batch route use --batch-inputs ROOT STORE WORK or --batch-replay ROOT STORE WORK OBSERVER');
    console.error('For ordinary proofs use --path-inputs ROOT STORE WORK SET... or --path-replay ROOT STORE WORK OBSERVER SET...');
    console.error('Observer replay only. Optional last arguments: --operator-reviewed-binary SHA256');
    process.exitCode=1;
  }else{
    const result=await restore({start,source,destination,observer,proofs,archiveOnly,batch,review:split.review},
      (stage,error)=>console.error(...(error?['Stopped',stage,diagnostic(error)]:['Checking',stage])));
    console.log(JSON.stringify(result,null,2));
    const expected=replay?(paths||archiveOnly||batch?'HISTORICAL_REPLAY_ONLY':pass):'INPUTS_ONLY';
    if(result.result!==expected)process.exitCode=2;
  }
}
