import test from 'node:test';
import assert from 'node:assert/strict';
import {successive} from './photo-example.mjs';
import {encode,bytes} from './range-reader.mjs';
import {diagnose,inspectArchive} from './range-diagnose.mjs';

import {ordinary} from '../state/pieces.mjs';
import {hash,rlp,data} from '../state/trie.mjs';

function replaceField(list,key,i){
  const header=ordinary(list[1]);
  header[i]=ordinary(list[0])[i];
  list[1][key]=list[0][key];
  list[1].hash=hash(rlp(header.map(h=>data(h))));
}
const a=successive(17),other=successive(17,'b');
const prepare=({held,settings,reference,round,seal}=a)=>({
  opts:settings,round,outside:reference,receipt:seal,retained:bytes(seal),parts:()=>held
});
function check(expected,change={},base=a){
  const out=inspectArchive(()=>({...prepare(base),...change}));
  assert.deepEqual(out,{scope:'PRIVATE_DIAGNOSTIC_ONLY',matched:expected===null,
    firstIncompleteStep:expected,selectorRequested:false,receiptCreated:false,
    recoveryOutput:false,independentlyAuthenticated:false,signingEnabled:false,release:false});
}
function altered(index,edit){
  const held=a.held.slice();
  const list=held[index].toString().trim().split('\n').map(line=>JSON.parse(line));
  edit(list);
  held[index]=Buffer.concat(list.map(encode));
  return {parts:()=>held};
}

test('diagnostic requires a retained receipt, never requests a name or prints rejected inputs',()=>{
  assert.equal(diagnose([]).firstIncompleteStep,'INDEPENDENT_INPUTS');
  check(null);
  let reads=0;
  check('RETAINED_RECEIPT',{retained:bytes(other.seal),parts:()=>{reads++;return a.held}});
  assert.equal(reads,0);
  check('ORDINARY_FILES',{parts:()=>{throw Error('sensitive filesystem details')}});
  check('CHAIN_PROFILE',{parts:()=>[encode('0x1'),...a.held.slice(1)]});
});
test('lost blocks, non-increasing time, broken links, incomplete program proofs',()=>{
  check('BLOCK_COVERAGE',altered(1,x=>x.pop()));
  check('BLOCK_TIME',altered(1,x=>replaceField(x,'timestamp',11)));
  check('HEADER_LINKS',altered(1,x=>replaceField(x,'parentHash',0)));
  check('PROGRAM_PROOFS',altered(3,x=>x.pop()));
});
test('conflicting complete history matches only its own outside record',()=>{
  const prior=successive(16);
  check(null,{},prior);
  check('OUTSIDE_REFERENCE',{outside:a.reference,round:a.round},prior);
  check('BLOCK_COVERAGE',{opts:a.settings,outside:a.reference,round:a.round},prior);
  check(null,{},other);
  check('OUTSIDE_REFERENCE',{round:a.round,outside:a.reference},other);
  check('ORIGINAL_COMPARISON',{receipt:a.seal,retained:bytes(a.seal)},other);
});
test('omitted transfer, changed post and relabeled failure stop before local selection',()=>{
  check('RECEIPTS_AND_LEDGER',altered(2,x=>{
    const i=x.findIndex(batch=>Number(batch[0].blockNumber)===12);
    assert.ok(i>=0);x.splice(i,1);
  }));
  const held=a.held.slice();
  held[2]=Buffer.from(held[2].toString().replace('546865206c69676874','746865206c69676874'));
  assert.ok(!held[2].equals(a.held[2]));
  check('RECEIPTS_AND_LEDGER',{parts:()=>held});
  check('RECEIPTS_AND_LEDGER',altered(2,x=>{x.flat().find(t=>t.status==='0x0').status='0x1'}));
});
test('lost storage path and even harmless file reformatting cannot replace original custody',()=>{
  check('STORAGE_PATHS',altered(4,x=>{x[0].storageProof.pop()}));
  const held=a.held.slice();
  held[2]=Buffer.concat([held[2],Buffer.from('\n')]);
  check('ORIGINAL_COMPARISON',{parts:()=>held});
});
