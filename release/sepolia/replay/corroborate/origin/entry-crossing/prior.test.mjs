// Negative controls use copies of public data only. Never write user state.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {files,checkPrevious} from './prior.mjs';

test('historical return has both distinct starting records',async()=>{
  const r=await checkPrevious();
  assert.deepEqual([r.scope,r.from,r.slot,r.execution,r.votes,r.announced],
    ['HISTORICAL_ONLY',11886592,11887936,12424282,485,1798389882]);
  assert.equal(r.root,'0x603c9be0fabd4b4561e0a1c7e95fc55f7cd5a33f9cc2bbbe3a32b01075acf154');
  assert.equal(r.extraInitialTrust,false);
  assert.equal(r.independentCustody,false);
});
test('using the new bootstrap as its own predecessor fails',async()=>{
  const [,point,after]=files();
  await assert.rejects(checkPrevious([after,point,after]));
});
test('a later point cannot keep the old bootstrap',async()=>{
  const [before,point]=files();
  await assert.rejects(checkPrevious([before,point,before]),{code:'ERR_ASSERTION'});
});
test('a changed observation fails even if the parsed fields agree',async()=>{
  const [before,point,after]=files();
  await assert.rejects(checkPrevious([before,Buffer.concat([point,Buffer.from(' ')]),after]),
    /outside fingerprint/);
});
