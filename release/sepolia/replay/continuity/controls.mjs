import assert from 'node:assert/strict';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';
import {word} from '../../observer/state.mjs';
import {advance,pages} from './reconcile.mjs';

export function proofControls(geth,queries){
  const [first,last]=geth.views;
  const node=i=>geth.nodes[i];
  const i=last.rows.findIndex(([,a,slots])=>a && slots.some(([,v])=>BigInt(v)>0n));
  assert.ok(i>=0);
  const all=pages(last,queries[i],i,node);
  const {proof,request}=all.find(x=>x.proof.storageProof.some(s=>s.proof.length));
  assert.ok(inspectEthereumStateProof(proof,request).proofVerified);
  const refused=[];
  const change=(label,mutation)=>{
    const p=structuredClone(proof),r=structuredClone(request);
    mutation(p,r);
    assert.throws(()=>inspectEthereumStateProof(p,r));
    refused.push(label);
  };
  change('parent root for post-state',(_,r)=>{r.stateRoot=first.root});
  change('missing account node',p=>p.accountProof.pop());
  change('missing storage node',p=>p.storageProof.find(x=>x.proof.length).proof.pop());
  change('balance plus one',p=>{p.balance='0x'+(BigInt(p.balance)+1n).toString(16)});
  change('nonce plus one',p=>{p.nonce='0x'+(BigInt(p.nonce)+1n).toString(16)});
  change('changed word',p=>{const s=p.storageProof[0];s.value='0x'+(BigInt(s.value)^1n).toString(16)});
  return {refused};
}

export function continuityControls(seen,block,rows){
  if(!seen.accounts.size)return [];
  const [before]=rows;
  const i=before.findIndex(([a])=>seen.accounts.get(a)?.block===block-1);
  const j=before.findIndex(([a,,pairs])=>pairs.some(([k])=>seen.words.get(a)?.get(k)?.block===block-1));
  assert.ok(i>=0 && j>=0);
  const changed=structuredClone(rows);
  changed[0][i][1]=before[i][1]?null:['0','0',word(0),word(0)];
  assert.throws(()=>advance(structuredClone(seen),block,changed),/account continuity/);
  const drift=structuredClone(rows);
  const [addr,,words]=drift[0][j];
  const w=words.find(([k])=>seen.words.get(addr)?.get(k)?.block===block-1);
  w[1]=word(BigInt(w[1])^1n);
  assert.throws(()=>advance(structuredClone(seen),block,drift),/word continuity/);
  assert.throws(()=>advance(structuredClone(seen),block+1,rows),/nonconsecutive/);
  return ['wrong existence','changed carried word','skipped block'];
}
