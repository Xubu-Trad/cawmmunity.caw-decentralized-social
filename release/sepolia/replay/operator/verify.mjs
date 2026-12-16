// Operator rehearsal for this one historical Sepolia case. No HTTP or wallet input.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {join,resolve} from 'node:path';
import {mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {tmpdir} from 'node:os';
import {HEIGHT,bindEngine,ordered,readProvider,sources,links} from './compare.mjs';
import {full,inputs} from '../checkpoint-cases/r02/proof.mjs';
import {compareControl} from '../checkpoint-cases/r02/recover.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {pinned,enroll} from '../onboard/checkpoint.mjs';
import {anchor} from '../onboard/history.mjs';
import {restore} from '../onboard/recover.mjs';
import {rebuild} from '../onboard/account.mjs';
import {unpack,materialize} from '../onboard/stateless.mjs';
import {sha,execute} from '../diverse/engines.mjs';
import {requestRoot} from '../diverse/request.mjs';
import {fromGeth,fromEels,compare} from '../receipts/compare.mjs';
import {readEels,compare as accountComparison} from '../accounts/reads.mjs';
import {census} from '../portable-inputs/prestate.mjs';
import {serialize} from '../portable-inputs/serialize.mjs';
import {plan} from '../portable-inputs/plan.mjs';
const {keccak256,decodeRlp}=createRequire(new URL('../../browser/package.json',import.meta.url))('ethers');

const block=HEIGHT;
const previous='12ee99a151bb96ca27ecf26e8e7959a1daa717cb1c83fb233f2576f62956ed73';
const expectedRequest='0x5a8e4afb5e0f212fbbb69e30b7befb20ee5213848cddb3dad0363061f953e79f';
const save=(path,bytes)=>writeFileSync(path,bytes,{mode:0o600,flag:'wx'});
const fresh=label=>mkdtempSync(join(tmpdir(),label));

// Observation only. No automatic fallback from an absent, mismatched or stale
// external trust choice to a bundled root, and no current-head or release mode.
export function selection(mode,root,slot,time){
  assert.equal(mode,'--historical');
  assert.equal(root,anchor,'different historical checkpoint');
  assert.equal(slot,9032384);
  assert.equal(time,1797205661);
  return {chain:11155111,root,slot,time,kind:'historical observation',
    externallyAuthenticated:false,usableForCurrentState:false};
}

export function witnessMatch(a,b,execution){
  assert.equal(requestRoot(a),expectedRequest);
  assert.equal(requestRoot(b),expectedRequest);
  assert.ok(a.subarray(18,2+a.readUInt32LE(6)).equals(b.subarray(18,2+b.readUInt32LE(6))),
    'execution request differs');
  const primary=unpack(a,execution),control=unpack(b,execution);
  assert.deepEqual(primary.body,control.body);
  assert.deepEqual(primary.witness.headers,control.witness.headers);
  const match={executionRequest:true,parentHeader:true,body:true};
  for(const name of ['state','codes']){
    const x=primary.witness[name],y=control.witness[name];
    // Check full bytes, multiplicity and ordering separately. Do not reorder
    // transaction bytes, withdrawals, receipts, logs or the actual VM input.
    assert.equal(new Set(x).size,x.length);
    assert.deepEqual([...x].sort(),[...y].sort());
    match[name]={entries:x.length,sameElements:true,sameOrder:x.every((item,i)=>item===y[i])};
  }
  return match;
}

export async function assemble(dir,expected) {
  assert.match(expected,/^[0-9a-f]{64}$/);
  const info=await plan(block,dir);
  assert.equal(info.status,'PASS_WITHIN_SCOPE','missing witness responses');
  assert.deepEqual(info.requests,[]);
  assert.equal(info.requestRoot,expectedRequest);
  assert.equal(info.inputSha256,expected);
  const checked=await census(block,'files',dir);
  const doc=decode(snapshot(join(dir,'payload.json')));
  const assembled=serialize(checked,doc);
  assert.equal(sha(assembled.input),expected);
  return {raw:assembled.input,stats:checked.stats};
}

export async function audit({mode,root,periods,observations,witness,expected,retained,engine}){
  const point=selection(mode,root,9032384,inputs().tipRecord.at);
  const {raw,stats}=await assemble(witness,expected);
  // Keep the old strict check intact. Rebuild the new SSZ from actual RPC and
  // beacon response files before opening the previously retained control.
  const old=snapshot(retained,16*1048576);
  assert.equal(sha(old),previous);
  const independentData=sources.map(name=>readProvider(observations,name));
  const covered=independentData.filter(p=>p.coverage.status==='INPUTS_PRESENT');
  assert.ok(covered.length>=2,'two complete proof paths required');
  const {data}=await links(covered[0],covered[1]);
  const history=await full(periods,data);
  assert.ok(history.longHistoryChecked);
  const {plan:route,pairs,bootstrap,tipRecord:{at,update,execution}}=data;
  const comparison=witnessMatch(raw,old,execution);
  const {body,witness:state}=unpack(raw,execution);
  const parent=state.headers.at(-1);
  assert.equal(keccak256(parent),execution.parentHash);
  const anchors=[[execution.parentHash,decodeRlp(parent)[3]],[execution.hash,execution.stateRoot]];
  assert.equal(stats.parentRoot,anchors[0][1]);
  const observationsChecked=independentData.map(provider=>{
    assert.deepEqual(provider.anchors,anchors);
    const receiptCheck=ordered(provider.data.block,body.transactions,provider.data.receipts);
    return {provider,receiptCheck};
  });
  const work=fresh('caw-operator-');
  try{
    const path=name=>join(work,name);
    const file=path('history.json'),receipt=path('observer.json'),proof=path('finality.json');
    const input=path('observed.ssz'),archive=path('reconstructed');
    save(file,JSON.stringify({...route,proofs:[...route.proofs,pairs[0]]}));
    save(proof,JSON.stringify({at,bootstrap,execution,update}));
    save(input,raw);
    const enrolled=await enroll(file,history.tip.beacon,receipt,'observe');
    assert.equal(enrolled.execution,history.tip.execution);
    const fingerprint=enrolled.receiptSha256;
    const built=await materialize(file,receipt,fingerprint,proof,input,expected,archive);
    assert.equal(built.hash,history.executionHash);
    assert.equal(built.block,block);
    assert.equal(built.startingRoot,history.startingRoot);
    assert.ok(built.receiptsReconstructed&&built.executionReplayed);
    const geth=fromGeth(archive,built.hash);
    const rust=execute(raw,{binary:engine.binary,binarySha256:engine.binarySha256});
    const eels=fromEels(raw,engine.eels,work);
    const receipts=compare(raw,execution,geth,eels,rust);
    assert.equal(receipts.successful,built.successful);
    assert.equal(receipts.reverted,built.reverted);
    const recovery=await restore({file,receipt,fingerprint,block,archives:[path('absent'),archive]});
    assert.equal(recovery.mode,'observe');
    assert.equal(recovery.kind,'beacon');
    assert.equal(recovery.hash,built.hash);
    assert.ok(recovery.executionReplayed&&recovery.externalTrustRequired);
    const tape=await pinned(file,receipt,fingerprint,link=>rebuild(archive,link,null,null));
    const bytes=snapshot(join(archive,'beacon-reads.json'));
    assert.equal(sha(bytes),tape.transcriptSha256);
    assert.equal(tape.transcriptSha256,recovery.transcriptSha256);
    assert.deepEqual(tape.summary,recovery.summary);
    const rows=decode(bytes);
    const answer=readEels({...engine.eels,work,rows,anchors,file:input});
    const accounts=accountComparison(rows,anchors,answer,rust);
    const observationsReport=observationsChecked.map(({provider,receiptCheck})=>{
      const result=bindEngine(receiptCheck,geth,eels,receipts);
      if(provider.rows){
        const actual=accountComparison(provider.rows,anchors,answer,rust);
        assert.deepEqual(actual,accounts);
      }
      return {...provider.coverage,...result,accountResults:provider.rows?accounts.orderedSha256:null};
    });
    const {stateRoot,hash,transactionsRoot,receiptsRoot,transactions}=built;
    const {attempts,summary,transcriptSha256}=recovery;
    const outcome={block,hash,transactions,stateRoot,transactionsRoot,receiptsRoot,
      attempts,summary,transcriptSha256,anchors,accounts,receipts,
      engines:['Geth','EELS','Ethrex'],receiptEngines:['Geth','EELS'],...rust};
    compareControl(outcome);
    return {result:'PASS_WITHIN_SCOPE',scope:'R02_HISTORICAL_SOURCED_REPLAY',point,
      sourceCoverage:covered.length===sources.length?'PRESENT':'INCOMPLETE',
      observations:observationsReport,rawReceiptsCompared:true,distinctBlocks:1,
      distinctReceipts:transactions,proofRoutes:2,sharedPath:history.route,
      linkedToStart:history.startingRoot,signatureParticipants:history.participants,
      rotations:history.rotations,retainedControl:previous,witnessSha256:expected,
      comparison,prestate:stats,outcome,
      independentlyOperated:false,archiveCustodyEstablished:false,initialTrustEstablished:false,
      publicCawDeploymentVerified:false,deploymentEnabled:false,signingEnabled:false};
  }finally{
    rmSync(work,{recursive:true,force:true});
  }
}

export function toolchain(env=process.env){
  const {CAW_ETHREX:binary,CAW_ETHREX_SHA256:binarySha256,CAW_EELS_SOURCE:source,CAW_EELS_PYTHON:python}=env;
  assert.ok(binary && source && python);
  assert.match(binarySha256||'',/^[a-f0-9]{64}$/);
  return {binary,binarySha256,eels:{source,python}};
}

export function options(args){
  const [mode,root,periods,observations,witness,expected,retained,...extra]=args;
  assert.ok(periods&&observations&&witness&&retained&&!extra.length);
  assert.match(expected,/^[0-9a-f]{64}$/);
  selection(mode,root,9032384,inputs().tipRecord.at);
  return {mode,root,periods:resolve(periods),observations:resolve(observations),
    witness:resolve(witness),expected,retained:resolve(retained)};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const result=await audit({...options(process.argv.slice(2)),engine:toolchain()});
    console.log(JSON.stringify(result,null,2));
  }catch{
    console.error('INCOMPLETE. Check the historical anchor, periods, response sets, witness digest, control and locked engines.');
    process.exitCode=1;
  }
}
