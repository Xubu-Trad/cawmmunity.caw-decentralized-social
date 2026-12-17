import assert from 'node:assert/strict';
import test from 'node:test';
import {select} from './fill.mjs';
import {keccak256Hex as hash} from '../../../../reference/keccak256.mjs';

const one={nodes:['0x1234','0xabcd'],code:['0x9012']};
const two={nodes:['0x5678'],code:['0xcdab']};
const request=(kind,raw)=>({kind,hash:hash(raw)});

test('one hash exports just its bytes, without trusting a label',()=>{
  const wanted=[request('node','0x5678'),request('code','0x9012')];
  const x=select([one,two,one],wanted);
  assert.deepEqual(x,{part:{nodes:['0x5678'],code:['0x9012']},bytes:4,remaining:[]});
  assert.deepEqual(select([two,one],wanted.slice().reverse()),x);
});

test('unavailable or wrong type stays explicit even if another entry matches',()=>{
  const wanted=[request('node','0x9012'),request('node','0xabcd'),request('code','0x1234')];
  const x=select([one],wanted);
  assert.deepEqual(x.remaining,[wanted[0],wanted[2]]);
  assert.deepEqual(x.part,{nodes:['0xabcd'],code:[]});
  assert.equal(select([two],wanted).bytes,0);
});

test('duplicate requests, bad hashes, overlarge lists and inappropriate record kinds fail',()=>{
  const r=request('node','0xabcd');
  for(const bad of [[],[r,r],[{...r,kind:'url'}],[{...r,hash:'0x00'}],new Array(65).fill(r)]){
    assert.throws(()=>select([one],bad));
  }
  assert.throws(()=>select([{...one,other:[]}],[r]));
  const values=Array.from({length:8},(_,i)=>'0x'+String(i).padStart(2,'0').repeat(65536));
  assert.throws(()=>select([{nodes:[],code:values}],values.map(v=>request('code',v))));
});
