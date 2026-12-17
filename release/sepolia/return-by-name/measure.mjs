// The producer here is check.mjs. Only use internal plain result objects.
// Keep object key order out of the observation, preserve every array position.
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';

const digest=input=>createHash('sha256').update(input).digest('hex');
function ordered(x){
  if(x===null||typeof x==='boolean'||typeof x==='string')return JSON.stringify(x);
  if(typeof x==='number'){
    assert(Number.isSafeInteger(x)&&!Object.is(x,-0),'measurement number');
    return JSON.stringify(x);
  }
  if(Array.isArray(x)){
    assert.equal(Object.keys(x).length,x.length);
    return '['+Array.from(x,ordered).join(',')+']';
  }
  assert(typeof x==='object'&&Object.getPrototypeOf(x)===Object.prototype,'measurement fields');
  return '{'+Object.keys(x).sort().map(k=>JSON.stringify(k)+':'+ordered(x[k])).join(',')+'}';
}
export function measurementSha256(data){
  return digest(ordered(data)+'\n');
}
// Failure is still terminal. Record only a digest of the stable aggregate,
// never the observed fields, decoded expectation or an assertion diff.
export class MeasurementFailure extends Error {
  constructor(code,measuredNormalizedSha256){
    super('INCOMPLETE '+code+' measuredNormalizedSha256='+measuredNormalizedSha256);
    this.code=code;
    this.measuredNormalizedSha256=measuredNormalizedSha256;
  }
}
export function checkedDigests(stable,reference){
  // Hash the actual observation before decoding the stored expectation.
  const measuredNormalizedSha256=measurementSha256(stable);
  let stage='REFERENCE_INVALID';
  try{
    const expected=JSON.parse(reference);
    const expectedNormalizedSha256=measurementSha256(expected);
    const fixtureSha256=digest(reference);
    stage='MEASUREMENT_MISMATCH';
    assert.deepEqual(stable,expected);
    assert.equal(measuredNormalizedSha256,expectedNormalizedSha256);
    return {fixtureSha256,measuredNormalizedSha256,expectedNormalizedSha256};
  }catch{
    throw new MeasurementFailure(stage,measuredNormalizedSha256);
  }
}
