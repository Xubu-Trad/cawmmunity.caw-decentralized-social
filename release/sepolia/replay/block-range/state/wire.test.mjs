import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {measure} from './wire-check.mjs';

const w=measure();
test('the published byte ledger reproduces from the five invented examples',()=>{
  const bytes=readFileSync(new URL('results/holdings/wire.json',import.meta.url),'utf8');
  assert.equal(bytes,JSON.stringify(w,null,2)+'\n');
  assert.equal(w.status,'INCOMPLETE_HISTORY');
  assert.equal(w.checkedPublications,0);
  assert.equal(w.externalCustody,'NOT_RUN');
  assert.equal(w.independentCheckpoint,'NOT_RUN');
  assert.equal(w.networkPerformanceMeasured,false);
  assert.equal(w.positiveExamples,4);
  assert.equal(w.zeroExamples,1);
  assert.equal(w.verified,120);
  assert.equal(w.prematureReadsRejected,188);
  assert.equal(w.comparisons,30);
  assert.equal(w.equalPackedPairs,28);
});

function check(example,rounds,request,response,packed) {
  const dbl=x=>[x,x];
  assert.deepEqual(example.difference,{rounds:dbl(rounds),requestBytes:dbl(request),
    responseBytes:dbl(response),totalBytes:dbl(request+response),packedBytes:dbl(packed)});
}

test('fresh requests and missing pool replies have opposite tradeoffs',()=>{
  const {fresh,poolLost,onlyStake}=w.cases;
  check(fresh.positive,1,214,802,0);
  check(fresh.zero,0,-138,-753,-753);
  check(poolLost.positive,-1,-214,-802,0);
  check(poolLost.zero,0,138,753,753);
  check(onlyStake.positive,0,0,0,0);
  assert.deepEqual(onlyStake.positive.ordinary.rounds,[2,2]);
  assert.deepEqual(onlyStake.positive.ordinary.totalBytes,[14744,16461]);
  check(onlyStake.zero,0,0,0,0);
  assert.deepEqual(fresh.zero.ordinary.totalBytes,[9972,9972]);
  assert.deepEqual(fresh.zero.alternative.totalBytes,[9081,9081]);
});

test('existing evidence can eliminate an exchange or the whole request',()=>{
  for(const name of ['metadataLost','oneBaseLost','openingHeld']){
    for(const scenario of Object.values(w.cases[name]))check(scenario,0,0,0,0);
  }
  for(const key of ['ordinary','alternative']){
    const known=w.cases.openingHeld;
    assert.deepEqual(known.positive[key].rounds,[1,1]);
    for(const n of ['requestBytes','responseBytes','totalBytes','rounds']){
      assert.deepEqual(known.zero[key][n],[0,0]);
    }
    assert.deepEqual(known.zero[key].packedBytes,[8219,8219]);
  }
});

test('no selectors, URLs or private inputs can be supplied through the command',()=>{
  const file=fileURLToPath(new URL('wire-check.mjs',import.meta.url));
  const child=spawnSync(process.execPath,[file,'example-to-refuse'],{encoding:'utf8'});
  assert.equal(child.status,2);
  assert.equal(child.stdout,'');
  assert.equal(child.stderr,'Use only the built-in invented examples. No inputs accepted.\n');
});
