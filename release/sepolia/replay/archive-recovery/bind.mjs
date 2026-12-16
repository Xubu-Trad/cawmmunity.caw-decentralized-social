// Cross-check *fresh in-process* results from the two existing readers.
// No command takes saved verifier reports, outcome labels or hashes as proof.
import assert from 'node:assert/strict';
import {blocks} from '../portable-inputs/ancestry.mjs';
import {sameObservation} from '../portable-inputs/reproduce.mjs';
import {anchor} from '../onboard/history.mjs';
import {fixtures} from '../independent/fixtures.mjs';

const positive='PASS_WITHIN_SCOPE';
const engines=['Geth','EELS'];
const counts=[105,117];
function off(object,...keys){
  for(const name of keys)assert.equal(object[name],false,name);
}

export function matchReplay(start,assembly,run,mode='pinned-witness'){
  assert(['proof-records','pinned-witness'].includes(mode));
  assert.equal(assembly.assembly,mode);
  assert.equal(start,anchor);
  assert.equal(assembly.status,'INPUTS_ONLY');
  assert.equal(assembly.stages.parentState,'VERIFIED_INPUTS');
  const refs=assembly.references;
  assert.equal(refs.status,'REFERENCES_ONLY');
  assert.equal(run.result,positive);
  assert.equal(run.readOnly,true);
  off(run,'initialTrustEstablished','operatorIndependenceEstablished','signingEnabled','publicCawDeploymentVerified');
  const replay=run.recovery;
  assert.equal(replay.result,positive);
  assert.equal(replay.profile,'files');
  off(replay,'startingTrustEstablished','operatorIndependenceEstablished','providerReceiptInput',
    'transactionReferenceInput','publicCawDeploymentVerified','deploymentEnabled','signingEnabled','resubmitted');
  assert.deepEqual(replay.attempts.map(a=>a.result),['INCOMPLETE',positive]);
  assert.equal(replay.proof.result,positive);
  const chain=replay.proof.chain;
  assert.equal(chain.Source,start);
  assert.equal(chain.Start,9032384);
  assert.equal(chain.Rotations,338);
  for(const list of [replay.blocks,refs.scope,assembly.blocks,run.checks])
    assert.equal(list.length,blocks.length);
  assert.equal(replay.matches.length,2);
  assert.equal(refs.results.length,2);
  for(const [i,record] of replay.matches.entries()){
    const {request,block,index,transaction,status,gasUsed}=record;
    assert.deepEqual({request,block,index,transaction},refs.results[i]);
    assert.deepEqual([request,block,index,status,gasUsed],
      [i,12333044,i===0?0:76,i===0?'SUCCESS':'REVERTED',i===0?150436:91032]);
  }
  return blocks.map(({number,hash},i)=>{
    const found=refs.scope[i],made=assembly.blocks[i],r=replay.blocks[i];
    const {gas,account}=run.checks[i];
    sameObservation(r,account,gas);
    assert.equal(chain.targets[number],hash);
    for(const row of [r,found,made])assert.equal(row.block,number);
    assert.equal(found.hash,hash);
    assert.equal(r.hash,hash);
    assert.equal(r.transactionsRoot,found.root);
    assert.equal(r.blockGas,found.headerGas);
    assert.equal(r.transactions,counts[i]);
    assert.equal(found.transactions,r.transactions);
    assert.equal(r.success+r.reverted,r.transactions);
    assert.equal(found.accounts,r.accounts);
    if(mode==='pinned-witness'){
      assert.equal(made.witnessSha256,fixtures[number].digest);
    }else{
      assert.equal(made.witnessSha256,undefined);
      assert(made.sources.length>0 && made.sources.length<=4);
      assert.equal(made.sources.reduce((sum,row)=>sum+row.read,0),made.created-made.newHeaders);
      assert.equal(made.created+made.retained,4+made.proofs+made.codes+made.supplements);
    }
    assert.equal(run.checks[i].rejectedMismatchedInput,true);
    assert.equal(run.checks[i].rejectedReversedRoots,true);
    assert.equal(run.checks[i].refused.withoutSiblings,'MISSING_COMMITTED_CHILD');
    assert.equal(run.checks[i].refused.matched,i===0?0:2);
    for(const [source,field] of [['inputSha256','sszSha256'],['requestRoot','requestRoot'],
      ['accounts','accounts'],['storageWords','words'],['parentRoot','parentRoot'],
      ['proofs','proofResponses'],['supplements','supplementalResponses'],['codes','uniqueCodes'],
      ['usedNodes','uniqueNodes']])assert.equal(made[source],r[field],source);
    assert.equal(gas.provider,'files');
    assert.deepEqual(gas.orderedReceiptsAndGas,engines);
    assert.equal(gas.extraPayloadOnly,'Ethrex');
    assert.equal(gas.missingParentRejected,true);
    assert.equal(gas.missingStateRejected,true);
    const receipts=gas.observation.receipts;
    const {executionGas,stateGas,cumulativeGas,blockGas}=receipts;
    assert.equal(Math.max(Number(executionGas),Number(stateGas)),r.blockGas);
    assert.equal(String(r.receiptGas),cumulativeGas);
    assert.equal(String(r.blockGas),blockGas);
    assert.equal(receipts.countsByType.reduce((a,b)=>a+b,0),counts[i]);
    return {block:number,hash,transactions:r.transactions,transactionsRoot:r.transactionsRoot,
      stateRoot:r.stateRoot,receiptsRoot:r.receiptsRoot,requestRoot:r.requestRoot,
      inputSha256:r.sszSha256,parentRoot:r.parentRoot,prestateProofs:r.proofResponses,
      balancesAndStorage:account.report,receipts,executionCheck:gas.extraPayloadOnly,
      receiptEngines:gas.orderedReceiptsAndGas};
  });
}

// The earlier operator case overlaps block zero. Never add its 105 receipts
// to the two-block total. Preserve incomplete observations individually.
export function bindOperator(start,rows,operator){
  assert.equal(start,anchor);
  assert.equal(operator.result,positive);
  assert.equal(operator.point.root,start);
  assert.equal(operator.point.chain,11155111);
  assert.equal(operator.point.slot,9032384);
  off(operator.point,'externallyAuthenticated','usableForCurrentState');
  off(operator,'initialTrustEstablished','independentlyOperated','archiveCustodyEstablished',
    'publicCawDeploymentVerified','deploymentEnabled','signingEnabled');
  assert.equal(operator.rotations,338);
  assert.equal(operator.rawReceiptsCompared,true);
  assert.equal(operator.distinctBlocks,1);
  assert.equal(operator.distinctReceipts,counts[0]);
  const first=rows[0],block=operator.outcome;
  assert.equal(operator.witnessSha256,first.inputSha256);
  assert.equal(first.block,blocks[0].number);
  for(const k of ['block','hash','transactions','transactionsRoot','stateRoot','requestRoot','receiptsRoot'])
    assert.equal(block[k],first[k],k);
  assert.deepEqual(block.receiptEngines,engines);
  assert.deepEqual(block.attempts,['INCOMPLETE',positive]);
  assert.deepEqual(block.anchors.map(pair=>pair[1]),[first.parentRoot,first.stateRoot]);
  for(const k of ['matched','successful','reverted','logs','executionGas','stateGas','cumulativeGas',
    'blockGas','countsByType','orderedSha256','consensusReceiptsVerified'])
    assert.deepEqual(block.receipts[k],first.receipts[k],k);
  const sources=operator.observations;
  assert.equal(sources.length,4);
  assert.deepEqual(sources.map(x=>x.source).sort(),['panda','publicnode','tenderly','thirdweb']);
  for(const entry of sources){
    assert.equal(entry.rawReceiptComparison,true);
    assert.equal(entry.receipts,first.transactions);
    assert.equal(entry.orderedSha256,first.receipts.orderedSha256);
    assert.equal(entry.status,entry.missing.length?'INCOMPLETE':'INPUTS_PRESENT');
  }
  const complete=sources.filter(x=>x.status==='INPUTS_PRESENT').length;
  assert(complete>=2);
  assert.equal(operator.sourceCoverage,complete===sources.length?'PRESENT':'INCOMPLETE');
  return {block:first.block,retainedObservations:true,historyAndStateComplete:complete,
    observations:sources,uniqueAdditionalReceipts:0,sourceCoverage:operator.sourceCoverage,
    route:operator.sharedPath,control:operator.retainedControl,comparison:operator.comparison};
}
