import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {compute,counts,checkSeries,generate,indexRoot} from './series.mjs';

const read=(filename,expected)=>{
  const data=readFileSync(new URL(filename,import.meta.url));
  if(expected)assert.equal(createHash('sha256').update(data).digest('hex'),expected);
  return JSON.parse(data);
};
const original=read('checked-peer.json','d5d8616959ef6436d0c61bc761eabb8e6ddf677fee458fbc06f55edece29d34a').archive.controls.boundaryAnswers;
const replacement=read('controls.json','6060c514bca4da0b4c199601ad3906deca3f47e135b94440922645d6a7a51d7a').localBoundaryRoots;
const measured=compute();
test('three series in isolation, two pinned comparison tables',()=>{
  const verdict=checkSeries(measured,original,replacement);
  assert.deepEqual({measured,verdict},read('series.json'));
  assert.equal(generate('original',0),'0x00');
  assert.equal(generate('original',1),'0x4956');
  for(const n of counts)assert.notEqual(measured.original[n],measured.additional[n]);
});
test('changed expectations in either attributed table are refused',()=>{
  for(const n of counts){
    const bad='0x'+'00'.repeat(32);
    assert.throws(()=>checkSeries(measured,{...original,[n]:bad},replacement),/comparison/);
    assert.throws(()=>checkSeries(measured,original,{...replacement,[n]:bad}),/comparison/);
  }
  assert.throws(()=>checkSeries(measured,{...original,99:'x'},replacement),/reference/);
});
test('only complete, bounded vectors are accepted',()=>{
  for(const bad of [[],['0x'],['0xff','0xg0'],Array(1),['0x'+'01'.repeat(257)],Array(4097).fill('0x00')])
    assert.throws(()=>indexRoot(bad));
  for(const i of [-1,1.5,4097])assert.throws(()=>generate('original',i),/index/);
  assert.throws(()=>generate('other',0),/series/);
});
