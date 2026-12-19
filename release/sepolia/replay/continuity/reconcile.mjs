// Match the executed access list, both read views and the actual parent and
// post-state trie paths. No authority is inferred from an RPC appearance.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {inspectEthereumStateProof} from '../../../../reference/ethereum-state-proof.mjs';
import {checkAnswers} from '../portable-inputs/positions.mjs';
import {word} from '../../observer/state.mjs';

const {keccak256,decodeRlp,encodeRlp,toQuantity}=createRequire(
  new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const digest=obj=>createHash('sha256').update(JSON.stringify(obj)).digest('hex');
const zero=word(0);
const asWord=raw=>{
  assert.ok(typeof raw==='string' && /^0x(?:[a-f0-9]{2}){0,32}$/.test(raw));
  return word(raw==='0x'?0:raw);
};

export function select(raw,pin){
  assert.ok(typeof raw==='string' && raw.length<=524290 && keccak256(raw)===pin,'access list digest');
  const list=decodeRlp(raw);
  assert.ok(encodeRlp(list)===raw && Array.isArray(list) && list.length && list.length<=512);
  const batches=[],accounts=new Set(),writes=[];
  let batch=[],count=0,total=0;
  for(const row of list){
    assert.ok(Array.isArray(row) && row.length===6);
    const [address,updates,reads]=row;
    assert.ok(typeof address==='string' && /^0x[0-9a-f]{40}$/.test(address) && !accounts.has(address));
    accounts.add(address);
    const keys=updates.map(pair=>{
      assert.ok(Array.isArray(pair) && pair.length===2 && pair[1].length);
      const key=asWord(pair[0]),last=pair[1].at(-1);
      assert.ok(Array.isArray(last) && last.length===2);
      writes.push([address,key,asWord(last[1])]);
      return key;
    }).concat(reads.map(asWord));
    assert.ok(keys.length<=256 && new Set(keys).size===keys.length,'storage selection');
    if(batch.length===400 || count+keys.length>1500){
      batches.push(batch);
      batch=[];count=0;
    }
    count+=keys.length;total+=keys.length;
    batch.push({address,keys});
  }
  batches.push(batch);
  assert.ok(total<=2048 && batches.length<=3);
  return {batches,writes,queries:batches.flat()};
}

// Pages have at most eight keys. The account proof must be valid on every page,
// including an account with no storage keys or a proven absence.
export function pages(view,q,i,node){
  const [address,fields,slots]=view.rows[i];
  assert.equal(address,q.address);
  assert.deepEqual(slots.map(x=>x[0]),q.keys);
  const [accountRef,storageRefs]=view.proofs[i];
  assert.equal(storageRefs.length,q.keys.length);
  const [balance,nonce,codeHash,storageHash]=fields??['0','0',zero,zero];
  const accountProof=accountRef.map(node),out=[];
  for(let j=0;j===0 || j<slots.length;j+=8){
    const selected=slots.slice(j,j+8);
    out.push({
      proof:{address,balance:toQuantity(BigInt(balance)),nonce:toQuantity(BigInt(nonce)),codeHash,storageHash,
        accountProof,storageProof:selected.map(([key,value],idx)=>({
          key,value:toQuantity(BigInt(value)),proof:storageRefs[j+idx].map(node)}))},
      request:{address,storageKeys:q.keys.slice(j,j+8),stateRoot:view.root}
    });
  }
  return out;
}
export function prove(view,queries,node){
  assert.equal(view.proofs.length,queries.length);
  assert.equal(view.rows.length,queries.length);
  let n=0;
  const rows=queries.map((q,i)=>{
    let fields;
    const words=[];
    for(const {proof,request} of pages(view,q,i,node)){
      const result=inspectEthereumStateProof(proof,request);
      assert.ok(result.proofVerified);
      const f=result.accountExists?[BigInt(result.balance).toString(),BigInt(result.nonce).toString(),
        result.codeHash,result.storageHash]:null;
      if(fields!==undefined)assert.deepEqual(f,fields);
      fields=f;
      for(const entry of result.storage)words.push([entry.key,word(entry.value)]);
      n++;
    }
    return [q.address,fields,words];
  });
  assert.deepEqual(rows,view.rows);
  return {rows,n};
}
export function verifyViews(anchors,access,geth,eels){
  const {batches,queries,writes}=access;
  assert.equal(anchors.length,2);
  assert.deepEqual(eels.batches,batches.map(x=>x.length));
  assert.deepEqual(geth.views.map(x=>x.root),anchors);
  assert.ok(geth.nodes.length>0 && geth.nodes.length<=32768);
  assert.equal(new Set(geth.nodes).size,geth.nodes.length);
  const visited=new Set();
  const node=i=>{
    assert.ok(Number.isSafeInteger(i) && i>=0 && i<geth.nodes.length,'path outside table');
    visited.add(i);
    return geth.nodes[i];
  };
  const [parent,end]=geth.views.map(view=>prove(view,queries,node));
  assert.equal(visited.size,geth.nodes.length);
  const g={anchors:geth.views.map(x=>x.root),rows:geth.views.map(x=>x.rows)};
  const report=checkAnswers(anchors,queries,parent.rows,g,eels);
  const final=new Map(end.rows.map(([a,,pairs])=>[a,new Map(pairs)]));
  for(const [address,key,value] of writes)assert.equal(final.get(address).get(key),value,'last committed write');
  return {report,nodes:visited.size,proofPages:[parent.n,end.n],writes:writes.length,
    batches:batches.map(batch=>[batch.length,batch.reduce((a,b)=>a+b.keys.length,0)])};
}

// A gap means only that the address / word did not occur in an intervening list.
// Do not enumerate missing subtrees or turn a skipped account into a zero balance.
export function advance(previous,block,rows){
  const {accounts,words}=previous;
  assert.equal(block,previous.next,'nonconsecutive observations');
  const [before,after]=rows;
  const joins=[],slots=[];
  let adjacent=0,adjacentWords=0;
  for(const [address,fields,pairs] of before){
    const prior=accounts.get(address);
    if(prior){
      assert.deepEqual(prior.fields,fields,'account continuity');
      joins.push([address,prior.block,fields]);
      if(prior.block===block-1)adjacent++;
    }
    for(const [k,v] of pairs){
      const last=words.get(address)?.get(k);
      if(!last)continue;
      assert.equal(last.value,v,'word continuity');
      slots.push([address,k,last.block,v]);
      if(last.block===block-1)adjacentWords++;
    }
  }
  // Retain only authenticated values. Forget old keys when the account disappears.
  for(const [address,fields,pairs] of after){
    accounts.set(address,{block,fields});
    if(fields===null)words.delete(address);
    if(!words.has(address))words.set(address,new Map());
    for(const [k,v] of pairs)words.get(address).set(k,{block,value:v});
  }
  previous.next++;
  return {accounts:joins.length,words:slots.length,adjacent,adjacentWords,
    observationsSha256:digest([joins,slots])};
}
