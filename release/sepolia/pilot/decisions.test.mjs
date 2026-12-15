import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {checkThree,modelReactions,decisions} from './decisions.mjs';
test('all retained transcripts agree with the primary-source arithmetic, without closing any decision',()=>{
  const r=decisions();
  assert.equal(r.localRuns,3);
  assert.equal(r.decisions.filter(x=>x.status==='OPEN').length,14);
  assert.equal(r.acceptance.filter(x=>x.publicStatus==='NOT_RUN').length,12);
  assert.equal(r.alternatives.filter(x=>!x.modelOnly).length,1);
  assert.deepEqual(r.alternatives.map(a=>a.withdraw),[114300,114500,115300,115500,110700,110500,109700,109500]);
});
test('direct credit to an NFT and external payment to its author travel differently',()=>{
  const inside=modelReactions(true,true),outside=modelReactions(true,true,true);
  assert.equal(inside.withdraw-outside.withdraw,6000);
  assert.equal(inside.remaining,outside.remaining);
  assert.equal(outside.withdraw+outside.remaining+outside.external,240000);
});
for(const [label,change] of [
  ['stake counted twice',x=>x.wholeTestTokens[5][2]+=100],
  ['extra withdrawal',x=>x.B.paidToC+=1],
  ['missing revert',x=>x.quote[28].ok=true],
  ['missing root',x=>x.matchingStateRoots--],
  ['public inference',x=>x.publicAcceptance='PASS']
])test('reject '+label,()=>{
  const t=JSON.parse(readFileSync(new URL('./results/three1.json',import.meta.url)));
  change(t);
  assert.throws(()=>checkThree(t));
});
