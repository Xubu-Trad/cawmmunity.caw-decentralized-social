// Planning extra EIP-1186 paths for storage deletion on two fixed Sepolia controls.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {word} from '../../observer/state.mjs';

const {keccak256,decodeRlp}=createRequire(
  new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');

// A parent proof for a deleted key can leave its surviving sibling opaque.
// If only one child remains, the trie must fold the branch into that child.
// Enumerate the branch directions the deletion can reach, ignoring empty
// entries, inline children and descendants already present in another proof.
export function branches(address,writes,storageProof,records){
  const deleted=new Set(writes.filter(x=>x[1].at(-1)?.[1]==='0x')
    .map(x=>word(x[0]==='0x'?0:x[0])));
  for(const entry of storageProof){
    const key=word(entry.key);
    if(entry.value==='0x0' || !deleted.has(key))continue;
    const path=keccak256(key).slice(2);
    let index=0;
    for(const encoded of entry.proof){
      const node=decodeRlp(encoded);
      if(node.length===2){
        const compact=node[0].slice(2);
        const tag=parseInt(compact[0],16);
        if(tag>=2)break;
        const consumed=compact.slice(tag===1?1:2);
        assert.ok(consumed.length && path.startsWith(consumed,index));
        index+=consumed.length;
        continue;
      }
      assert.ok(node.length===17 && index<64 && node[16]==='0x');
      const prefix=path.slice(0,index),id=address+'-'+prefix;
      if(!records.has(id))records.set(id,{address,prefix,unset:new Set(),children:node.slice(0,16)});
      const item=records.get(id);
      assert.deepEqual(item.children,node.slice(0,16));
      item.unset.add(parseInt(path[index++],16));
    }
  }
}

export function needed(records,state){
  const known=new Set([...state].map(x=>keccak256(x)));
  const out=[];
  for(const {address,prefix,unset,children} of records.values()){
    const remaining=children.flatMap((hash,i)=>hash==='0x' || unset.has(i)?[]:[{hash,i}]);
    if(remaining.length!==1)continue;
    const [{hash,i}]=remaining;
    if(Array.isArray(hash) || known.has(hash))continue;
    assert.match(hash,/^0x[a-f0-9]{64}$/);
    out.push({address,hash,path:prefix+i.toString(16)});
  }
  assert.ok(out.length<=32,'supplement budget');
  return out.sort((a,b)=>a.hash<b.hash?-1:a.hash===b.hash?0:1);
}

// For these seven paths we publish ordinary integer storage indices. Computing
// their directions is local and constant work in the reader. These indices are
// query hints only. They grant no trust in the returned path or its provider.
// The complete proof and the selected node hash are checked separately.
const indices=new Map([
  ['6c',231],
  ['a3',386],
  ['ffa',2173],
  ['ad0',2361],
  ['a59d',27199],
  ['f2410',750170],
  ['966b8',1344938]
]);

export function pathKeys(plan,hints=indices){
  assert.ok(Array.isArray(plan) && plan.length<=32);
  return plan.map(item=>{
    assert.match(item.path,/^[0-9a-f]{1,5}$/);
    const index=hints.get(item.path);
    assert.ok(Number.isSafeInteger(index) && index>=0,'unavailable supplemental path');
    const key=word(index);
    assert.ok(keccak256(key).slice(2).startsWith(item.path),'wrong query direction');
    return {...item,key};
  });
}
