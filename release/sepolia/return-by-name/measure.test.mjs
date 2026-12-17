import assert from 'node:assert/strict';
import test from 'node:test';
import {checkedDigests,measurementSha256} from './measure.mjs';

// These objects are format controls, never a substitute for a measured history.
test('file representation, observed fields and comparison stay distinct',()=>{
  const initial={z:0,b:[3,{a:2,b:true}],a:'tCAW × 10^-18'};
  const ref=JSON.stringify(initial,null,2)+'\n';
  const printed=checkedDigests(initial,ref);
  const compact=checkedDigests({b:[3,{b:true,a:2}],z:0,a:initial.a},JSON.stringify(initial));
  assert.notEqual(printed.fixtureSha256,compact.fixtureSha256);
  assert.equal(printed.measuredNormalizedSha256,compact.measuredNormalizedSha256);
  assert.equal(printed.expectedNormalizedSha256,printed.measuredNormalizedSha256);
  for(const changed of [{...initial,z:1},{...initial,b:[...initial.b].reverse()},{...initial,b:[3,{a:2,b:false}]}]){
    assert.notEqual(printed.measuredNormalizedSha256,measurementSha256(changed));
    assert.throws(()=>checkedDigests(changed,ref));
  }
});
test('avoid JSON coercions and ambiguous numbers',()=>{
  for(const v of [NaN,undefined,-0,Infinity,2**53,1.2,1n,Array(2)])
    assert.throws(()=>measurementSha256({v}));
});
