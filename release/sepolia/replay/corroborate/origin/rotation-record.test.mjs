// Regression against accidentally shipping the earlier 16-stop report.
// This checks consistency only. Run rotation-example.sh to redo proof work.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {signatureObserved} from '../witness.mjs';
import {stamp} from './collect.mjs';

const read=name=>JSON.parse(readFileSync(new URL('./rotation-five/'+name+'.json',import.meta.url)));
const long=read('long'),short=read('trace'),prior=read('prior');
function agree(a,b,c){
  for(const r of [a,b,c]){
    assert.equal(r.scope,'HISTORICAL_ONLY');
    assert.equal(r.network,11155111);
    assert.equal(r.initialTrustEstablished,false);
    assert.equal(r.independentCustody,false);
    assert.equal(r.publicTransactions,false);
  }
  assert.equal(a.checkpoints,18);
  assert.equal(a.checked.length,4);
  assert.equal(b.linkedPeriods,5);
  assert.equal(b.path.length,5);
  assert.equal(b.finalized,11880544);
  assert.equal(b.height,12417332);
  assert.equal(b.root,'0xfe42cd84e74b49c4b98b94f3177506cf3b2dbd075c67aa2d264125ed778b1317');
  for(const [i,left] of a.checked.entries()){
    const right=b.path[i+1];
    for(const field of ['slot','root','signatureSlot','participants','execution','rotations','storage'])
      assert.equal(left[field],right[field],field);
    assert.equal(left.pin,right.checkpoint);
  }
  assert.equal(a.latest.slot,b.finalized);
  assert.equal(a.latest.header,b.hash);
  assert.equal(a.latest.stateRoot,b.stateRoot);
  assert.equal(a.latest.height,b.height);
  assert.equal(a.latest.proofSha256,b.path.at(-1).storage);
  assert.equal(c.terminalSlot,b.finalized);
  assert.equal(c.terminalRoot,b.root);
  assert.equal(c.terminalSignature,b.path.at(-1).signatureSlot);
  assert.equal(c.expiresExclusive,b.expiresExclusive);
  assert.equal(c.priorSlot,b.path.at(-2).slot);
  assert.equal(c.priorRoot,b.path.at(-2).root);
  assert.equal(c.priorSignature,b.path.at(-2).signatureSlot);
  assert.equal(c.stateRoot,b.stateRoot);
  assert.equal(c.hash,b.hash);
  assert.equal(c.countsAsAdditionalConfirmation,false);
}
test('both historical paths and the earlier receipt end on the same 18th observation',()=>{
  agree(long,short,prior);
  assert.throws(()=>agree({...long,checkpoints:16,checked:long.checked.slice(0,2)},short,prior));
  assert.throws(()=>agree(long,short,{...prior,countsAsAdditionalConfirmation:true}));
  const swapped=structuredClone(long);
  swapped.checked[2].storage=long.checked[3].storage;
  assert.throws(()=>agree(swapped,short,prior));
});

test('the unmodified public traces straddle the declared 15 second signature margin',()=>{
  for(const [path,age,eligible] of [
    ['reopened/short',14,false],['rotation-five/earlier',110,true],['rotation-five/later',5,false]
  ]){
    const frame=JSON.parse(readFileSync(new URL('./'+path+'/follow.json',import.meta.url)));
    const slot=Number(frame.tip.data.signature_slot);
    assert.equal(frame.at-stamp(slot),age);
    assert.equal(signatureObserved(slot,frame.at,15),eligible);
  }
  for(const row of short.path){
    const at=stamp(row.slot)+row.recordedAgeSeconds;
    assert.equal(signatureObserved(row.signatureSlot,at,short.uncertaintySeconds),true);
  }
});
