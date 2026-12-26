// Requires cached Go modules and offline execution. Treat missing readers,
// network isolation failures and absent fixtures as incomplete runs.
import assert from 'node:assert/strict';
import test from 'node:test';
import {example} from './standing-fixture.mjs';
import {verifyStanding} from './standing-verify.mjs';

test('both readers check all three historical confirmations and original root occupancy',async()=>{
  const {input,now}=example();
  const result=await verifyStanding(input,now,false);
  assert.equal(result.scope,'HELD_ORIGIN_REPLAY_ONLY');
  assert.deepEqual(result.slots,[11840384,11843488,11843776]);
  assert.deepEqual(result.signatures,[11840450,11843553,11843849]);
  assert.deepEqual([result.historyCopies,result.beaconRoots,result.executionBlocks],[2,3,1]);
  assert.equal(result.readersAgree,true);
  for(const key of ['independentCustody','initialTrustEstablished','sourceIdentityVerified',
    'externalClockAuthenticated','builderOutageProved','publicTransactions','signingEnabled','release'])
    assert.equal(result[key],false);
});
