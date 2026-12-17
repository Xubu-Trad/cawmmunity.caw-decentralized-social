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

function inputs(){
  const flags={standardPlanChanged:false,independentOperator:false,publicActivation:false};
  return [
    fake(),
    {...flags,scope:'ACCESS_LIST_WRITE_EXPERIMENT_ONLY',results:structuredClone(baseline.storage)},
    {...flags,scope:'HISTORICAL_EXECUTION_SUBSETS_ONLY',blocks:structuredClone(baseline.subsets),
      disagreements:0,binary:sources.binary}
  ];
}

test('WD-27 first diagnostic on mask 4 and all seven variable masks remain visible',()=>{
  const [h,s,d]=inputs();
  assert.deepEqual(compareReport(h,s,d).alternativeFirstMissing,[]);
  const expected=[];
  for(const [i,masks] of [[0,[4,0]],[1,[12,9,4,1,0]]]){
    const {block,plan,rows}=d.blocks[i];
    for(const m of masks){
      const r=rows.find(x=>x.mask===m),prior=r.missing;
      // The reviewer gave the first concrete alternative. Generate other
      // permissible choices from the actual plan for testing only.
      r.missing=plan.find((p,j)=>p.path!==prior&&!(m&(1<<j))).path;
      if(i===0&&m===4)assert.deepEqual([prior,r.missing],['ffa','966b8']);
      expected.push({block,mask:m,reference:prior,reported:r.missing});
    }
  }
  for(const item of h.checks)item.binarySha256='1'.repeat(64);
  d.binary='1'.repeat(64);
  const prior=structuredClone(d),answer=compareReport(h,s,d);
  assert.equal(answer.sameBinary,false);
  assert.equal(answer.scope,'OBSERVATION_COMPARISON_ONLY');
  assert.deepEqual(answer.alternativeFirstMissing,expected);
  assert.deepEqual(d,prior);
  for(const k of Object.keys(limits))assert.equal(answer[k],false);
});

test('every path for all 24 rows must be actually omitted in a rejected case',()=>{
  const [h,s,d]=inputs();
  let tested=0,ok=0;
  for(const {rows,plan} of d.blocks)for(const row of rows){
    const prior=row.missing;
    for(const [index,{path}] of plan.entries()){
      row.missing=path;tested++;
      if(!row.geth&&!(row.mask&(1<<index))){
        compareReport(h,s,d);ok++;
      }else assert.throws(()=>compareReport(h,s,d));
    }
    delete row.missing;
    if(!row.geth){
      assert.throws(()=>compareReport(h,s,d));
      row.missing=prior;
    }
  }
  assert.deepEqual([tested,ok],[88,43]);
});

test('an alternate missing node cannot excuse a changed plan, hash, receipt or verdict',()=>{
  for(const mutate of [
    (row,b)=>{b.plan.reverse()},r=>{r.inputSha256='0'.repeat(64)},r=>{r.included=[]},
    r=>{r.mask=2},r=>{r.missing='bogus'},r=>{r.missing=null},r=>{r.missing=['966b8']},
    r=>{r.geth=true},r=>{r.eels=true},r=>{r.ethrex=true},r=>{r.receipts={}},
    (r,b)=>{b.rows[0].receipts.orderedSha256='0'.repeat(64)},(r,b)=>{b.rows.pop()},
    (r,b)=>{b.rows[0].extra='x'},(r,b)=>{b.hash='0x00'},(r,b)=>{b.requestRoot='0x00'}
  ]){
    const [h,s,d]=inputs();
    const b=d.blocks[0],row=b.rows.find(x=>x.mask===4);
    row.missing='966b8';
    mutate(row,b);
    assert.throws(()=>compareReport(h,s,d));
  }
});
