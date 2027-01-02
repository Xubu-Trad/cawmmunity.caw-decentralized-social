// Post-capture software checks. The saved public fixtures confer no trust.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {decode} from '../../independent/anchor.mjs';
import {tree} from '../../beacon/header.mjs';
import {checkHeaders,publicHeaders} from './direct-headers.mjs';
import {gethRows,sameHistory} from './direct-history.mjs';

const read=name=>decode(readFileSync(new URL('direct-example/'+name+'.json',import.meta.url)));
const {earlier,return:later}=read('measurements').later;
const one=read('publicnode'),two=read('lodestar');
const flip=v=>v.slice(0,-1)+(v.endsWith('1')?'2':'1');

test('Geth derives four ordered checkpoint rows from both execution proofs even when storage entries arrive in a different order',()=>{
  const reversed=structuredClone(two);
  reversed.proof.storageProof.reverse();
  sameHistory(earlier,later,one,reversed);
  assert.equal(later.anchors[1].root,earlier.end.root);
  assert.deepEqual(later.anchors.map(a=>a.slot),[11918080,11918048,11918016,11917984]);
});

test('a matching earlier root alone cannot substitute for account proof, timestamps or neighboring rows',()=>{
  for(const change of [
    p=>p.storageProof.pop(),
    p=>p.storageProof[6]=p.storageProof[0],
    p=>p.storageProof[0].value=p.storageProof[2].value,
    p=>p.storageProof[1].value=p.storageProof[3].value,
    p=>p.storageProof[5].proof=p.storageProof[7].proof,
    p=>p.storageProof[1].key=p.storageProof[3].key,
    p=>p.storageProof[0].key='0x4000',
    p=>p.accountProof.pop(),
    p=>p.address=flip(p.address),
    p=>p.codeHash=flip(p.codeHash),
    p=>p.storageHash=flip(p.storageHash),
    p=>p.balance=flip(p.balance),
    p=>p.nonce=flip(p.nonce),
    p=>delete p.nonce]){
    const copy=structuredClone(one);
    change(copy.proof);
    assert.throws(()=>gethRows(copy,later.end),String(change));
  }
});

test('the signed checkpoint and execution parent must identify the same state in both implementations',()=>{
  for(const change of [
    p=>p.execution.stateRoot=flip(p.execution.stateRoot),
    p=>p.execution.parentBeaconBlockRoot=flip(p.execution.parentBeaconBlockRoot),
    p=>p.preceding.data.header.message.body_root=flip(p.preceding.data.header.message.body_root),
    p=>p.update.data.finalized_header.beacon.parent_root=flip(p.update.data.finalized_header.beacon.parent_root)]){
    const copy=structuredClone(two);
    change(copy);
    assert.throws(()=>gethRows(copy,later.end),String(change));
  }
  assert.throws(()=>gethRows(one,earlier.end));
  const wrong=structuredClone(later);
  wrong.anchors[2].root=flip(wrong.anchors[2].root);
  assert.throws(()=>sameHistory(earlier,wrong,one,two),/history readers disagree/);
  assert.throws(()=>sameHistory(earlier,{...later,changes:[]},one,two));
  assert.throws(()=>sameHistory(earlier,{...later,anchors:later.anchors.slice(0,3)},one,two));
});

test('supplementary headers confirm all four actual parent slots, with no new current result or trust',()=>{
  const observed=publicHeaders();
  assert.throws(()=>checkHeaders(later,observed));
  const old={...later,scope:'HISTORICAL_ONLY',checkedAt:null};
  const answer=checkHeaders(old,observed);
  assert.deepEqual(answer.slots,[11918080,11918048,11918016,11917984]);
  assert.equal(answer.headersChecked,8);
  assert.equal(answer.externalConfirmations,0);
  assert.equal(answer.releaseEnabled,false);
  for(const change of [
    r=>r.publicnode.pop(),r=>r.lodestar.reverse(),
    r=>r.lodestar[0].execution_optimistic=true,r=>r.publicnode[3].finalized=false,
    r=>r.publicnode[3].data.canonical=false,r=>r.lodestar[2].data.header.message.proposer_index='1',
    r=>r.chain=1,r=>r.executionBlock--]){
    const copy=structuredClone(observed);change(copy);
    assert.throws(()=>checkHeaders(old,copy),String(change));
  }
});

test('both sources agreeing on a valid header root cannot place an earlier block in a skipped slot',()=>{
  const observed=publicHeaders(),anchors=structuredClone(later.anchors);
  for(const rows of [observed.publicnode,observed.lodestar]){
    const row=rows[2].data,m=row.header.message;
    m.slot=String(anchors[2].slot-1);
    row.root=tree(m);
    anchors[2].root=row.root;
  }
  assert.throws(()=>checkHeaders({...later,scope:'HISTORICAL_ONLY',checkedAt:null,anchors},observed),
    /wrong slot in historical row/);
});
