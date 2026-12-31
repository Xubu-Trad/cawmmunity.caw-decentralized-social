// Fixed prior observations and simulated times. No external reads or
// invented signatures. The old stop remains in force.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readSaved,original} from './first-evidence/replay.mjs';
import {selection,planPin,timeAllowed} from './period-1455/selection.mjs';
import {observations} from './period-1455/verify.mjs';
import {stamp} from './collect.mjs';
import {chain} from './common-window.mjs';

test('the single published period selection rejects a different stage or a late read',()=>{
  const p=selection();
  assert.equal(planPin,'99d2e8d42d84a9ee77e1c3f8c5ef5f21da468fd61f2b245662622f011cf070ae');
  assert.equal(p.chain,chain);
  assert.equal(p.slot,11919360);
  assert.equal(p.returnSlot,11919424);
  assert.equal(p.expiresExclusive,1798767705);
  assert(!p.releaseEnabled&&!p.recoveryExercise&&!p.initialTrustEstablished);
  for(const id of ['beacon','execution','proof']){
    const start=stamp(id==='beacon'?p.slot:p.returnSlot)+15;
    assert.throws(()=>timeAllowed(p,id,start-1));
    timeAllowed(p,id,start);
    timeAllowed(p,id,p.expiresExclusive-1);
    assert.throws(()=>timeAllowed(p,id,p.expiresExclusive));
  }
  assert.throws(()=>timeAllowed(p,'replacement',p.expiresExclusive-1));
});

function timing(){
  const a=readSaved('beacon'),e=readSaved('execution'),p=readSaved('selection');
  const batch={end:p.expiresExclusive-1};
  const packets=[0,1].map(()=>({schema:'caw/sepolia/window-linked-hold/1',began:e.end+31,
    update:{data:{finalized_header:{beacon:{slot:String(p.returnSlot)}}}}}));
  return [p,a,e,batch,packets];
}

test('observations stay in acquisition order, reservations and clock margins survive replay',()=>{
  const {first,witness}=observations(...timing());
  assert.equal(original().originalOutcome,'INCOMPLETE');
  assert.equal(first.root,original().first.root);
  assert.equal(witness.hash,original().later.hash);
  for(const edit of [
    ([p,a])=>p.marked=a.began-30,([p,a,e])=>a.end=e.began-30,
    ([,a])=>a.state.execution_optimistic=true,
    ([,,e])=>e.block.parentHash=e.block.hash,
    ([,,e])=>e.repeat.hash=e.repeat.parentHash,
    ([,,,b])=>b.end++,
    ([,,,,ps])=>ps[0].began--,
    ([,,,,ps])=>ps[0].schema='caw/sepolia/window-linked/1',
    ([,,,,ps])=>ps[1].update.data.finalized_header.beacon.slot='11918752'
  ]){
    const v=timing();edit(v);assert.throws(()=>observations(...v));
  }
});
