import {amount} from './amount.mjs';
import {test} from 'node:test';
import assert from 'node:assert/strict';
test('group whole amounts while keeping every fractional unit',()=>{
  assert.equal(amount(0n),'0');
  assert.equal(amount(1n),'0.000000000000000001');
  assert.equal(amount(2500000000000000000n),'2.5');
  assert.equal(amount(1999998800000n*10n**18n),'1,999,998,800,000');
  assert.equal(amount(1000000000000000000020n),'1,000.00000000000000002');
  for(let n=0n;n<256n;n++){
    const x=(1n<<(n+1n))-1n;
    const [a,b='']=amount(x).replaceAll(',','').split('.');
    assert.equal(BigInt(a+b.padEnd(18,'0')),x);
  }
  for(const x of [1.5,'10',-1n,1n<<256n,null])assert.throws(()=>amount(x));
});
