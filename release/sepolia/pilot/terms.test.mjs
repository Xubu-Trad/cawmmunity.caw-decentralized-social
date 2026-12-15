import test from 'node:test';
import assert from 'node:assert/strict';
import {compare} from './terms.mjs';

const terms={credit:79900n,stake:100n,direct:1600n,earned:5000n};

test('an unchanged total can still move a different amount of credit',()=>{
  for(const d of [1n,-1n,100n,-35000n]){
    const x=compare(terms,{...terms,credit:terms.credit+d,stake:terms.stake-d});
    assert.equal(x.bothTotals,true);
    assert.equal(x.receiverComponentFloors,false);
    assert.equal(x.bothComponents,false);
    assert.equal(x.creditDelta,d);
    assert.equal(x.stakeDelta,-d);
  }
});

test('opposite interests and whole-number comparisons down to one unit',()=>{
  const base={...terms,credit:(1n<<123n)+1n};
  for(const delta of [1n,-1n]){
    const x=compare(base,{...base,credit:base.credit+delta});
    assert.equal(x.receiverTotalFloor,delta>0n);
    assert.equal(x.senderTotalCap,delta<0n);
    assert.equal(x.bothTotals,false);
    assert.equal(x.delta,delta);
  }
  assert.throws(()=>compare(base,{...base,credit:5}));
  assert.throws(()=>compare(base,{...base,stake:-1n}));
  assert.throws(()=>compare(base,{...base,earned:undefined}));
});

test('earnings are history, never an extra transferable balance',()=>{
  const x=compare(terms,{...terms,earned:terms.earned+5000n});
  assert.equal(x.bothComponents,true);
  assert.equal(x.delta,0n);
  assert.equal(x.sameHistory,false);
});
