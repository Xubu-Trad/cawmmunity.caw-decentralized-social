// Run both steps here. The public entry point takes no saved verdict or receipt.
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {finality,match,reference} from './checkpoint.mjs';
import {run} from './run.mjs';

let phase='input';
try{
  const [history,branch,observer,samples,funding,archive,payloads,...args]=process.argv.slice(2);
  assert.ok(payloads,'Expected periods, proof or -, #85 checkout, both input directories, batch and payloads or -');
  phase='historical finality';
  const checked=await finality(resolve(history),branch==='-'?reference:resolve(branch));
  phase='execution';
  const replay=await run(resolve(observer),samples==='-'?null:resolve(samples),funding==='-'?null:resolve(funding),resolve(archive),
    payloads==='-'?null:resolve(payloads),args,(n,step)=>{
      phase=n+' / '+step;
      console.error(phase);
    });
  phase='joining execution to history';
  assert.equal(checked.result,'PASS_WITHIN_SCOPE');
  assert.equal(replay.result,'PASS_WITHIN_SCOPE');
  match(checked.linked.blocks,replay.checks);
  console.log(JSON.stringify({
    result:'PASS_WITHIN_SCOPE',scope:'FIXED_HISTORICAL_SEPOLIA_BRANCH_AND_REPLAY',
    currentTrustEstablished:false,operatorIndependenceEstablished:false,
    publicCawVerified:false,walletInteraction:false,deploymentEnabled:false,checked,replay
  },null,2));
}catch{
  console.error('INCOMPLETE at '+phase);
  process.exitCode=1;
}
