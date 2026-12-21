// Long offline integration only. Use with replay-renewal.sh operator-fixture.
// Reuse the observed public data to simulate the local responses, never a node report.
import assert from 'node:assert/strict';
import {mkdtempDisposableSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {store,encode} from './collect.mjs';
import {file,record} from './operator-fixture.mjs';
import {compare} from './operator.mjs';

const work=mkdtempDisposableSync(join(tmpdir(),'simulated-local-'));
try{
  const local=join(work.path,'explicit-fixture.json');
  const pin=store(local,encode(record));
  const x=await compare(['historical',local,pin,file('renewal/short.json'),
    'e31e77f686cf0fa7da7a65835cb1ad59e8c4fb56225a16c1937dd1afa66c116b',...process.argv.slice(2)]);
  assert(x.scope==='HISTORICAL_ONLY'&&x.checked.callerRootAlsoMatched&&x.checked.head.height===12379371);
  assert(!x.nodeOwnershipProved&&!x.initialTrustEstablished&&!x.independentOperationProved);
  console.log(JSON.stringify({scope:'SIMULATED_LOCAL_RESPONSES_ONLY',
    realOperatorNodeTested:false,start:x.checked.point.slot,firstSigned:x.localSignedSlot,
    signed:x.checked.head.signedSlot,executionBlock:x.checked.head.height,checkpoints:x.checked.checkpoints,
    independentOperationProved:false,initialTrustEstablished:false,publicFinalityForCAW:false},null,2));
}finally{work.remove()}
