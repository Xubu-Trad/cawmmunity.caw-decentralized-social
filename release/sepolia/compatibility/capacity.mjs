// Historical and counterfactual arithmetic only. Never infer inclusion,
// spending authority, or an actual split from the max in a block header.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const cap=16777216, max=4294967295;
function amount(n,bound=Number.MAX_SAFE_INTEGER) {
  assert(Number.isSafeInteger(n) && n>=0 && n<=bound,'gas quantity');
  return n;
}
function demands(limit,used,limits){
  assert(amount(limit)>0);
  amount(used,limit);
  assert(Array.isArray(limits)&&limits.length>0&&limits.length<=64);
  let execution=0,state=0;
  for(const n of limits){
    assert(amount(n,max)>0);
    execution=amount(execution+Math.min(n,cap));
    state=amount(state+n);
  }
  return {execution,state};
}

// All proposed limits are reserved together without using any future refund.
// For a sequence this is deliberately conservative, never an admission test.
export function classify(limit,used,limits) {
  const reservation=demands(limit,used,limits), left=limit-used;
  const {execution,state}=reservation;
  // used=max(e,s). (used,used) minimizes both remainders. Since
  // execution <= state, (used,0) is the most accommodating split.
  const classification=state<=left?'ALL_SPLITS':
    state<=limit&&execution<=left?'DEPENDS_ON_SPLIT':'NO_SPLIT';
  return {reservation,scalarRemainder:left,classification};
}
export function exact(limit,used,limits,executionUsed,stateUsed){
  const {execution,state}=demands(limit,used,limits);
  assert.equal(Math.max(amount(executionUsed,limit),amount(stateUsed,limit)),used,'inconsistent gas buckets');
  const executionLeft=limit-executionUsed,stateLeft=limit-stateUsed;
  return {executionLeft,stateLeft,room:execution<=executionLeft&&state<=stateLeft};
}
function record(file,digest) {
  const input=readFileSync(new URL(file,import.meta.url));
  assert.equal(createHash('sha256').update(input).digest('hex'),digest);
  return JSON.parse(input);
}
export function compare(){
  const fixed=record('expected.json','297e8311f5a2f053f697e82050bcb42523e0fac250f15556c66f83455399f93f');
  const sample=record('headers.json','f5d957775555de91403afb83e81909c9bfffd2fc40d9e02c6ae5b762cd02e5b9');
  const {regularCap,totalCap,headerGasLimit,headerGasUsed,allFourReservation}=fixed.observedRules;
  assert.equal(regularCap,cap);
  assert.equal(totalCap,max);
  assert.equal(fixed.spendingApprovedWei,'0');
  const limits=fixed.creations.map(v=>v.Limit);
  assert.equal(limits.length,4);
  assert.equal(limits.reduce((a,b)=>a+b),allFourReservation);
  const {block,gasLimit,gasUsed}=sample.aligned[0].summary;
  const plans=[{block,limit:gasLimit,used:gasUsed},{block:fixed.block,limit:headerGasLimit,used:headerGasUsed}];
  const cases=plans.flatMap(({block,limit,used})=>[
    ...limits.map((n,i)=>({role:fixed.creations[i].Role,limits:[n]})),
    {role:'all four without credits',limits}
  ].map(({role,limits})=>({
    block,role,limit,used,limits,...classify(limit,used,limits),
    syntheticExecutionHeavy:exact(limit,used,limits,used,0),
    syntheticStateHeavy:exact(limit,used,limits,0,used),
    syntheticBothFull:exact(limit,used,limits,used,used)
  })));
  return {scope:'RESERVATION_ARITHMETIC',cases,actualHistoricalSplit:false,
    transactionInclusionProven:false,signingEnabled:false,approvedWei:'0'};
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)
  console.log(JSON.stringify(compare(),null,2));
