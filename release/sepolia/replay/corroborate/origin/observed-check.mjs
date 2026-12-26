// Full disconnected integration. Both node inputs are generated from the
// same public data. Never print this fixture as externally observed evidence.
import assert from 'node:assert/strict';
import {mkdtempDisposableSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {store,encode} from './collect.mjs';
import {record,file} from './operator-fixture.mjs';
import {observedRenewal} from './observed.mjs';

const scratch=mkdtempDisposableSync(join(tmpdir(),'observed-replay-'));
try{
  const make=(name,delta)=>{
    const path=join(scratch.path,name);
    const sample={...record,began:record.began+delta,at:record.at+delta};
    return [path,store(path,encode(sample))];
  };
  const inputs=[...make('first',0),...make('second',1),
    file('renewal/short.json'),'e31e77f686cf0fa7da7a65835cb1ad59e8c4fb56225a16c1937dd1afa66c116b'];
  const result=await observedRenewal(['historical',...inputs,...process.argv.slice(2)]);
  const x=result.renewal.accepted;
  assert(result.scope==='HISTORICAL_ONLY'&&x.callerRootAlsoMatched&&x.checkpoints===10&&
    x.latest.gethPeriods===343&&x.head.height===12379371&&result.pathChecked.observedSlot===11839680);
  assert(!result.initialTrustEstablished&&!result.observerIdentitiesProved&&
    !result.independentCustody&&!result.signingEnabled&&!('secondsRemaining' in result));
  console.log(JSON.stringify({scope:'HISTORICAL_WITH_SIMULATED_OBSERVERS',
    realOperatorNodesTested:false,referencePinsIndependent:false,result},null,2));
}finally{scratch.remove()}
