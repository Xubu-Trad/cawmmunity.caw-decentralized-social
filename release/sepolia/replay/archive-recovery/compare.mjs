// A *post-run* regression comparison. This module does not execute blocks.
// A matching file (even one copied verbatim) confers no verification credit.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {snapshot} from '../independent/acquire.mjs';
import {decode} from '../independent/anchor.mjs';
import {compareOmissions} from './omissions.mjs';
import {limits} from './references.mjs';

const read=f=>JSON.parse(JSON.stringify(decode(snapshot(f,256*1024))));
const expected=read(fileURLToPath(new URL('./observed.json',import.meta.url)));

export function compareReport(report,storage,subsets){
  const {historical,sources}=expected;
  assert.equal(expected.scope,'REVIEWER_COMPARISON_ONLY');
  const local=report.result==='LOCAL_RECEIPT_REPLAY_ONLY';
  assert.ok(local || ['HISTORICAL_REPLAY_ONLY','PASS_WITHIN_SCOPE'].includes(report.result));
  assert.equal(report.scope,'TWO_FIXED_SEPOLIA_BLOCKS');
  assert.equal(report.executionVerified,true);
  assert.equal(report.readOnly,true);
  for(const key of ['acquisitionNetwork','initialTrustEstablished','currentCheckpointUsable',
    'operatorIndependenceEstablished','sourceAttributionVerified','fundedAccountVerified',
    'publicCawDeploymentVerified','publicActivation','signingEnabled'])assert.equal(report[key],false,key);
  const blocks=structuredClone(historical.blocks);
  const binaries=[];
  if(local){
    assert.equal(report.priorResultInput,false);
    assert.equal(report.providerReceiptInput,false);
    assert.equal(report.observerCheckout,false);
    assert.equal(report.independentlyTracedGasDimensions,false);
    assert.equal(report.receiptControlsRejected,10);
    binaries.push(report.binarySha256);
    for(const {receipts} of blocks){
      delete receipts.gasRowsSha256;
      delete receipts.independentlyComputedCharges;
    }
    assert.deepEqual(report.references,historical.matches.map(({request,block,index,transaction})=>
      ({request,block,index,transaction})));
  }else{
    assert.equal(report.history.records,35);
    assert.equal(report.stages.parentState,'VERIFIED_INPUTS');
    assert.equal(report.stages.retainedExecution,'VERIFIED_HISTORICAL_ONLY');
    assert.equal(report.checks.length,blocks.length);
    for(const check of report.checks){
      assert.equal(check.observer,sources.observer);
      binaries.push(check.binarySha256);
    }
    if(report.neighbor){
      const donor=sources.donorDerivation.find(d=>d.sourceBlock===report.neighbor.sourceBlock);
      assert.ok(donor);
      assert.deepEqual(report.neighbor,donor);
    }
  }
  assert.deepEqual(local?report.chain:report.history.proof.chain,historical.chain);
  assert.deepEqual(report.counts,historical.counts);
  assert.deepEqual(report.matches,historical.matches);
  assert.deepEqual(report.blocks,blocks);
  let alternativeFirstMissing;
  const checks=['history','receipts','state','references'];
  if(!local)checks.push('gas dimensions');
  assert.equal(storage===undefined,subsets===undefined);
  if(storage!==undefined){
    assert.equal(storage.scope,'ACCESS_LIST_WRITE_EXPERIMENT_ONLY');
    assert.equal(subsets.scope,'HISTORICAL_EXECUTION_SUBSETS_ONLY');
    for(const item of [storage,subsets])
      for(const field of ['independentOperator','standardPlanChanged','publicActivation'])
        assert.equal(item[field],false);
    assert.deepEqual(storage.results,expected.storage);
    assert.equal(subsets.disagreements,0);
    alternativeFirstMissing=compareOmissions(subsets.blocks,expected.subsets);
    binaries.push(subsets.binary);
    checks.push('storage matrix','execution matrix');
  }
  assert.equal(new Set(binaries).size,1);
  assert.match(binaries[0],/^[a-f0-9]{64}$/);
  return {scope:'OBSERVATION_COMPARISON_ONLY',matched:checks,sameBinary:binaries[0]===sources.binary,
    ...(alternativeFirstMissing?{alternativeFirstMissing}:{}),...limits};
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const files=process.argv.slice(2);
    assert.ok(files.length===1 || files.length===3);
    console.log(JSON.stringify(compareReport(...files.map(f=>read(resolve(f)))),null,2));
  }catch{
    console.error('INCOMPLETE. Preserve the original files and inspect the difference with observed.json.');
    process.exitCode=2;
  }
}
