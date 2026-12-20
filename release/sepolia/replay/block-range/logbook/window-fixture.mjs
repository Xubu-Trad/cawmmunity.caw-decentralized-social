// Fictional transfer only. Never imported by the local reader.
import {mkdtempDisposableSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import assert from 'node:assert/strict';
import {sample,seed,encode} from './adopt-fixture.mjs';
import {data,hash,mapping} from '../state/trie.mjs';
import {recover,selected} from './recover.mjs';

export async function unordered(folder){
  const fixture=sample(folder);
  const pins=fixture.options;
  const {points,...anchors}=pins;
  const all=new Map();
  for(const p of points){
    const t=mkdtempDisposableSync(join(tmpdir(),'caw-invented-'));
    try{all.set(p,(await seed(t.path,fixture,p)).rows)}
    finally{t.remove()}
  }
  const role=r=>pins.roles.findIndex(([a])=>r.address===a);
  const original=all.get(11),later=all.get(12);
  const changed=later.find(r=>role(r)===1);
  assert.notEqual(changed.storageHash,original.find(r=>role(r)===1).storageHash);
  // Addresses and slots may be returned in any order. Use the actual
  // transferred name's owner key, never the first slot in a response.
  const record=recover(fixture.files,fixture.options);
  const at=p=>selected(record,p,'mist').account;
  const ownerKey=BigInt('0x'+mapping(data(hash(Buffer.from('mist')),32),2n).toString('hex'));
  const isOwner=cell=>BigInt(cell.key)===ownerKey;
  const newOwner=changed.storageProof.find(isOwner);
  const oldOwner=original.find(r=>role(r)===1).storageProof.find(isOwner);
  assert.notEqual(oldOwner.value,newOwner.value);
  assert.equal(BigInt(oldOwner.value),BigInt(at(11).owner));
  assert.equal(BigInt(newOwner.value),BigInt(at(12).owner));
  const stale={...changed,storageProof:changed.storageProof.filter(c=>!isOwner(c))};
  const repair={...changed,storageProof:[newOwner]};
  // One account proof with one slot survives for roles zero and two at
  // height 12. Both storage tries are unchanged, although global state changed.
  const target=later.filter(r=>r===later.find(k=>k.address===r.address)).map(r=>
    role(r)===1?stale:{...r,storageProof:r.storageProof.slice(0,1)});
  assert.equal(target.length,4);
  const removed=later.flatMap(r=>r.storageProof).length-target.flatMap(r=>r.storageProof).length-1;
  assert.equal(removed,17);
  // Neither of these files corresponds to a height. The metadata is
  // misleading by construction. The account nodes are in reverse order.
  const additional=points.slice(2).flatMap(p=>all.get(p).map(r=>{
    if(role(r)!==1)return r;
    assert.equal(r.storageHash,changed.storageHash);
    assert.equal(BigInt(r.storageProof.find(isOwner).value),BigInt(newOwner.value));
    return {...r,storageProof:r.storageProof.filter(c=>!isOwner(c))};
  }));
  const raw=[...target,...original,...additional];
  const odd=raw.map((r,id)=>({jsonrpc:'2.0',id:id%2?11:12,
    result:{...r,accountProof:r.accountProof.slice().reverse()}}));
  const halves=[0,1].map(k=>encode(odd.filter((r,i)=>i%2===k).reverse()));
  return {fixture,pins,anchors,all,role,original,later,changed,repair,target,halves,removed};
}
