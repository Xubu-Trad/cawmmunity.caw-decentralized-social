import assert from 'node:assert/strict';
import test from 'node:test';
import {checkedDigests,measurementSha256,MeasurementFailure} from './measure.mjs';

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

test('12 failures retain only the measured identity',()=>{
  const measured={count:17,labels:['trial-marker',true]};
  const fingerprint=measurementSha256(measured);
  const badRefs=['','{','["broken"', '{"count":-0}', '{"count":0.1}', '{"count":9007199254740993}'];
  const different=['null','false','[]','"reference-marker"','{}',
    JSON.stringify({...measured,count:18})];
  for(const ref of [...badRefs,...different]){
    const reason=badRefs.includes(ref)?'REFERENCE_INVALID':'MEASUREMENT_MISMATCH';
    assert.throws(()=>checkedDigests(measured,ref),e=>{
      assert(e instanceof MeasurementFailure);
      assert.deepEqual({...e},{code:reason,measuredNormalizedSha256:fingerprint});
      assert.equal(e.message,'INCOMPLETE '+reason+' measuredNormalizedSha256='+fingerprint);
      assert.equal(e.cause,undefined);
      assert.doesNotMatch(e.stack,/trial-marker|reference-marker/);
      return true;
    });
  }
});
test('failure before a valid measurement cannot borrow a digest from the reference',()=>{
  assert.throws(()=>checkedDigests({n:NaN},'{"n":1}'),e=>
    !(e instanceof MeasurementFailure)&&!Object.hasOwn(e,'measuredNormalizedSha256'));
});
test('order supplementary-plane keys by UTF-16 code units at every level',()=>{
  const hi='\u{10000}',bmp='\ue000';
  const v={[bmp]:0,[hi]:{[bmp]:1,[hi]:'nested'}};
  // Explicit order from an independent UTF-16 byte comparison.
  const normalized='{"'+hi+'":{"'+hi+'":"nested","'+bmp+'":1},"'+bmp+'":0}\n';
  const ref=checkedDigests(v,normalized);
  assert.equal(ref.fixtureSha256,ref.measuredNormalizedSha256);
});
