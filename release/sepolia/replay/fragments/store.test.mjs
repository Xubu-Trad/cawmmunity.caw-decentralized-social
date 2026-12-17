import test from 'node:test';
import assert from 'node:assert/strict';
import {openFragments,MissingPiece} from './store.mjs';
import {basis} from '../block-range/parts/evidence.mjs';
import {keccak256Hex as hash} from '../../../../reference/keccak256.mjs';

const word=n=>'0x'+n.toString(16).padStart(64,'0');
const zero=word(0),tip=word(2),address='0x'+'12'.repeat(20);
const root=hash('0x80');
const roots={TestCaw:word(1),CawUsernameRegistration:word(3),FundedNames:word(4),FundedWallet:word(5)};
const prior={height:97,contractsMatched:0,contractRoots:roots,gethStorageRoots:{...roots,TestCaw:word(6)}};
const terminal={height:170,contractsMatched:4,contractRoots:roots,gethStorageRoots:roots,head:tip};
const answer={Verified:terminal,FullWorldState:false,AuthorityRecovered:false,PublicFinality:false};
const earlier={EarlierAccountProof:false,WorldStateProved:false,Derived:prior,At:97};
test('reconstruction is distinct even when storage roots coincide',()=>{
  const e=basis({...answer,Earlier:earlier},97,170,tip);
  assert.deepEqual(e.differentAtSelection,['TestCaw']);
  assert.deepEqual(e.differentAtEnd,[]);
  assert.equal(e.directProofAtSelection,false);
  assert.equal(e.accountProofHeight,170);
  assert.equal(basis(answer,170,170,tip).directProofAtSelection,true);
  for(const bad of [{At:96},{WorldStateProved:true},{EarlierAccountProof:true},
     {Derived:{...prior,contractsMatched:4}},{Derived:{...prior,gethStorageRoots:{}}}])
    assert.throws(()=>basis({...answer,Earlier:{...earlier,...bad}},97,170,tip));
  assert.throws(()=>basis({...answer,AuthorityRecovered:true},170,170,tip));
  assert.throws(()=>basis(answer,170,170,zero));
});
test('proved absence versus unretained information',()=>{
  const p=openFragments([{nodes:[],code:[]}]);
  assert.equal(p.read(root,address,[zero]).exists,false);
  assert.throws(()=>p.read(zero,address),e=>e instanceof MissingPiece&&e.kind==='node'&&e.hash===zero);
  assert.throws(()=>p.read(root,address,[zero,zero]));
  assert.throws(()=>p.read(root,address,Array(17).fill(zero)));
  assert.throws(()=>p.read(root,'nightjar'));
  assert.throws(()=>p.read('0x',address));
});
test('strict inputs, ignored provider labels, invalid nodes and size caps',()=>{
  const pool=openFragments([{nodes:['0xff'],code:[]}]);
  assert.throws(()=>pool.read(hash('0xff'),address));
  assert.equal(pool.read(root,address).exists,false);
  for(const parts of [[],[{code:['0x'],nodes:[]}],[{nodes:[],code:[],root}],
    [{nodes:Array(1025).fill('0xab'),code:[]}],[{nodes:['0x'+'ab'.repeat(1025)],code:[]}],
    Array(17).fill({nodes:[],code:[]})])assert.throws(()=>openFragments(parts));
});
