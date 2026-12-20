import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {recovered,serialize,restore} from './restore-link.mjs';

const file=k=>readFileSync(new URL('./reference-gap/'+k,import.meta.url));
const reply=file('thirdweb.json'),original=file('gap/checkpoint/pki/link.json');
const pin='e0e5b489e0d5556b4b63972573e438c0698b91c76a133e278d01be7f45009085';
const expected='da2656d7356b9476b3a08e513db945682d065ea800600838299ab2d8550f924f';
const sha=b=>createHash('sha256').update(b).digest('hex');
const change=f=>{
  const data=JSON.parse(reply);f(data);
  return Buffer.from(JSON.stringify(data)+'\n');
};

test('the two public sources differ on the wire and yield exactly the original bytes',()=>{
  assert.notDeepEqual(reply,original);
  assert.equal(sha(reply),pin);
  assert.equal(sha(original),expected);
  assert.deepEqual(recovered(reply,pin,expected),original);
  assert.deepEqual(serialize(original),original);
  assert.deepEqual(JSON.parse(original),JSON.parse(reply));
});

test('no substitute for the separately retained original and replacement pins',()=>{
  for(const [a,b] of [[expected,pin],[pin,pin],[expected,expected],['',expected],[pin,'']])
    assert.throws(()=>recovered(reply,a,b));
});

test('normalizing order cannot throw away new fields or guess missing fields',()=>{
  for(const bytes of [
    change(v=>{v.source='test'}),change(v=>{delete v.headers[1].gasUsed}),
    change(v=>{v.headers[0].metadata={}}),change(v=>{v.proofs[1].url='test'}),
    change(v=>{delete v.proofs[0].storageProof[0].proof}),change(v=>v.headers.pop()),
    change(v=>{v.proofs[0].storageProof=[]}),
    Buffer.from('{"slot":0,'+reply.toString().slice(1)),Buffer.alloc(1048577)
  ])assert.throws(()=>serialize(bytes));
});

test('changes to verified values or array order fail with a valid pin for the wrong response',()=>{
  for(const bytes of [
    change(v=>v.headers.reverse()),change(v=>v.proofs.reverse()),
    change(v=>{v.child++}),change(v=>{v.targets[0]++}),change(v=>{v.slot+=32}),
    change(v=>v.proofs.at(-1).storageProof.reverse()),
    change(v=>{v.proofs[0].storageProof[0].value='0x0'}),
    change(v=>{v.headers[0].timestamp=v.headers[1].timestamp})
  ])assert.throws(()=>recovered(bytes,sha(bytes),expected));
});

test('an incomplete proof, online mode or an archive-suggested route is never a command',async()=>{
  await assert.rejects(restore(['--online','out','https://provider.invalid']));
  await assert.rejects(restore(['--offline','out','partial',pin,'current']));
  await assert.rejects(restore(['--fetch','out','--gap','panda']));
});
