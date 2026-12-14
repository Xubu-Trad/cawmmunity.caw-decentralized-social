import test from 'node:test';
import assert from 'node:assert/strict';
import {parseEther} from 'ethers';
import {inventory} from './assets.mjs';

const v=value=>parseEther(String(value));
const funds={credit:v(49900),stake:v(100),direct:v(24000),rewards:v(15000)};

test('only available and locked principal move, no second credit for earnings',()=>{
  const {lines}=inventory(funds,v(44900));
  assert.ok(lines[0].endsWith('50000 tCAW'));
  assert.match(lines[1],/49900 tCAW .*5000 tCAW unsettled/);
  assert.match(lines[3],/24000 tCAW direct and 15000 tCAW staking/);
});
test('one raw unit triggers review even if the owner and total are unchanged',()=>{
  const base=inventory(funds,v(44900));
  for(const other of [
    inventory({...funds,stake:funds.stake-1n,credit:funds.credit+1n},v(44900)),
    inventory(funds,v(44900)+1n),inventory({...funds,rewards:funds.rewards+1n},v(44900)),
    inventory({...funds,direct:funds.direct+1n},v(44900))
  ])assert.notEqual(base.figures,other.figures);
  assert.match(inventory({...funds,stake:1n},v(44900)).lines[2],/0\.000000000000000001 tCAW/);
});
test('deny inconsistent balances and rewards before showing a total',()=>{
  for(const bad of [-1n,funds.credit+1n,funds.credit-funds.rewards-1n])
    assert.throws(()=>inventory(funds,bad));
  assert.throws(()=>inventory({...funds,stake:-1n},v(44900)));
});
