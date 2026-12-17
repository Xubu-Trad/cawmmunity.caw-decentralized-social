import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {sample,anchor,check} from './first.mjs';
import {select} from './fill.mjs';
import {openFragments,MissingPiece} from './store.mjs';
import {keccak256Hex as hash} from '../../../../reference/keccak256.mjs';

for(const n of [12332195,12333044]){
  const raw=JSON.parse(readFileSync(new URL('./first/'+n+'.json',import.meta.url)));
  const other=sample(n===12332195?12333044:12332195);
  test('parent '+(n-1)+' requires both headers, the right address and the original state path',()=>{
    const {target,proof}=sample(n);
    assert.equal(check(target,proof).rootBytes,532);
    const alternate=Object.fromEntries(Object.entries(proof).reverse());
    assert.notEqual(JSON.stringify(alternate),JSON.stringify(proof));
    assert.deepEqual(check(target,alternate),check(target,proof));
    const digest=n===12332195?'1bdcdc653aa65d5d82d14b36961405d70b46a0a2888114713ca648eaae062803':
      '50f85b3edd8e2d2fce1de4ee75022d03ec436b4fec0ab6ffd3a8b0c0bd6b6cc4';
    assert.equal(check(target,proof).normalizedProofSha256,digest);
    assert.equal(proof.accountProof.length,8);
    assert.equal(target.selector.requireCanonical,true);
    assert.equal(target.selector.blockHash,raw.parent.hash);
    assert.equal(target.stateRoot,raw.parent.stateRoot);
    assert.throws(()=>anchor(n,{...raw.child,parentHash:other.target.selector.blockHash},raw.parent));
    assert.throws(()=>anchor(n,raw.child,{...raw.parent,stateRoot:other.target.stateRoot}));
    assert.throws(()=>check(target,other.proof));
    assert.throws(()=>check(target,{...proof,balance:'0xff'}));
    assert.throws(()=>check(target,{...proof,address:'0x'+'0'.repeat(40)}));
  });
  test('parent '+(n-1)+' names each missing node and accepts only the right repair',()=>{
    const {part,target,proof}=sample(n);
    const path=parts=>openFragments(parts).proofOnly(target.stateRoot,target.address).proof;
    for(const missing of part.nodes){
      const left={nodes:part.nodes.filter(x=>x!==missing),code:[]};
      const request={kind:'node',hash:hash(missing)};
      assert.throws(()=>path([left]),e=>e instanceof MissingPiece&&e.hash===request.hash);
      const recovered=select([other.part,part],[request]);
      assert.deepEqual(recovered.part.nodes,[missing]);
      assert.deepEqual(path([recovered.part,left]),proof);
      const damaged=missing.slice(0,-1)+(missing.endsWith('0')?'1':'0');
      assert.throws(()=>path([left,{nodes:[damaged],code:[]}]),MissingPiece);
    }
  });
}
