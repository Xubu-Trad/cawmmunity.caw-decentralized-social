import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {compareReport} from './compare.mjs';
import {limits} from './references.mjs';

const baseline=JSON.parse(readFileSync(new URL('./observed.json',import.meta.url)));
const {historical,sources}=baseline;
const fake=()=>structuredClone({
  ...limits,result:'HISTORICAL_REPLAY_ONLY',scope:'TWO_FIXED_SEPOLIA_BLOCKS',
  currentCheckpointUsable:false,publicCawDeploymentVerified:false,signingEnabled:false,
  executionVerified:true,acquisitionNetwork:false,readOnly:true,
  history:{records:35,proof:{chain:historical.chain}},
  stages:{parentState:'VERIFIED_INPUTS',retainedExecution:'VERIFIED_HISTORICAL_ONLY'},
  checks:historical.blocks.map(()=>({observer:sources.observer,binarySha256:sources.binary})),
  blocks:historical.blocks,matches:historical.matches,counts:historical.counts,
  neighbor:sources.donorDerivation[0]
});

test('copying an observation provides no execution or independent operator credit',()=>{
  const copy=fake();
  const result=compareReport(copy);
  assert.equal(result.scope,'OBSERVATION_COMPARISON_ONLY');
  for(const key of Object.keys(limits))assert.equal(result[key],false);
  for(const item of copy.checks)item.binarySha256='1'.repeat(64);
  assert.equal(compareReport(copy).sameBinary,false);
});

test('report comparison rejects changes in outcomes, historical links, account data and scope',()=>{
  for(const change of [
    r=>{r.matches.reverse()},r=>{r.matches[0].gasUsed++},
    r=>{r.history.proof.chain.Rotations--},r=>{r.blocks[0].balancesAndStorage.accounts++},
    r=>{r.blocks[1].receipts.orderedSha256=r.blocks[0].receipts.orderedSha256},
    r=>{r.neighbor.path='a2'},r=>{r.stages.parentState='INCOMPLETE'},
    r=>{r.neighbor.providerProofInput=true},r=>{r.checks.pop()},
    r=>{r.initialTrustEstablished=true},r=>{r.fundedAccountVerified=true},
    r=>{r.currentCheckpointUsable=true},r=>{r.publicActivation=true}
  ]){
    const item=fake();
    change(item);
    assert.throws(()=>compareReport(item));
  }
});

test('compare all experimental masks together, including negative verdicts',()=>{
  const flags={standardPlanChanged:false,independentOperator:false,publicActivation:false};
  const storage={...flags,scope:'ACCESS_LIST_WRITE_EXPERIMENT_ONLY',results:structuredClone(baseline.storage)};
  const run={...flags,scope:'HISTORICAL_EXECUTION_SUBSETS_ONLY',blocks:structuredClone(baseline.subsets),
    disagreements:0,binary:sources.binary};
  assert.throws(()=>compareReport(fake(),storage));
  assert.ok(compareReport(fake(),storage,run).matched.includes('execution matrix'));
  const mutation=structuredClone(run);
  mutation.blocks[0].rows.at(-1).ethrex=true;
  assert.throws(()=>compareReport(fake(),storage,mutation));
  storage.results[0].all.byMask[0]['after-each-index']='MATCH';
  assert.throws(()=>compareReport(fake(),storage,run));
});
