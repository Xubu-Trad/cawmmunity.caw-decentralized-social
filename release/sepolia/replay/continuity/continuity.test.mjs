import test from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {select,advance,pages,prove,verifyViews} from './reconcile.mjs';
import {continuityControls} from './controls.mjs';
import {word} from '../../observer/state.mjs';

const {keccak256,encodeRlp,toBeHex}=createRequire(
  new URL('../../../../integration/local-console/package.json',import.meta.url))('ethers');
const address=i=>toBeHex(i,20);
const account=(i,n=0)=>[address(i),[],Array.from({length:n},(_,j)=>toBeHex(j+1)),[],[],[]];
const visit=list=>{const v=encodeRlp(list);return select(v,keccak256(v))};
const empty=keccak256('0x80');

test('a larger block uses two bounded groups in access-list order',()=>{
  const list=Array.from({length:456},(_,i)=>account(i,2));
  const result=visit(list);
  assert.deepEqual(result.batches.map(x=>x.length),[400,56]);
  assert.deepEqual(result.queries.map(x=>x.address),list.map(x=>x[0]));
  const slots=visit(Array.from({length:7},(_,i)=>account(i,250)));
  assert.deepEqual(slots.batches.map(x=>x.length),[6,1]);
  assert.throws(()=>visit([account(0,257)]));
  assert.throws(()=>visit(Array.from({length:513},(_,i)=>account(i))));
  assert.throws(()=>visit(Array.from({length:9},(_,i)=>account(i,240))));
});

test('keys must be distinct, limited, committed and account-specific',()=>{
  assert.throws(()=>select(encodeRlp([account(0)]),word(0)));
  assert.throws(()=>visit([]));
  assert.throws(()=>visit([account(0),account(0)]));
  const a=account(1,2);
  a[1]=[['0x01',[['0x01','0x09']]]];
  assert.throws(()=>visit([a]));
  a[1]=[['0x03',[['0x01','0x09'],['0x02','0x']]]];
  const valid=visit([a]);
  assert.deepEqual(valid.writes,[[address(1),word(3),word(0)]]);
  assert.deepEqual(valid.queries[0].keys,[word(3),word(1),word(2)]);
});

test('absence requires valid proofs including every zero on every page',()=>{
  const selection=visit([account(1,17),account(2)]);
  const rows=selection.queries.map(({address,keys})=>[address,null,keys.map(k=>[k,word(0)])]);
  const proofs=selection.queries.map(q=>[[],q.keys.map(()=>[])]);
  const view={root:empty,rows,proofs};
  const node=()=>assert.fail('no nodes for an empty root');
  const series=pages(view,selection.queries[0],0,node);
  assert.deepEqual(series.map(x=>x.request.storageKeys.length),[8,8,1]);
  const ans=prove(view,selection.queries,node);
  assert.equal(ans.n,4);
  assert.deepEqual(ans.rows,rows);
  for(const change of [
    v=>{v.root=word(99)},v=>{v.rows[0][2][16][1]=word(1)},
    v=>{v.rows[0][1]=['1','0',word(0),word(0)]},v=>v.proofs[0][1].pop(),
    v=>v.rows.reverse(),v=>v.rows.pop(),v=>v.proofs[0][0].push(0)
  ]){
    const wrong=structuredClone(view);
    change(wrong);
    assert.throws(()=>prove(wrong,selection.queries,node));
  }
  assert.throws(()=>verifyViews([empty,empty],selection,
    {views:[view,view],nodes:['0x00']},{batches:[2],anchors:[empty,empty],rows:[rows,rows]}));
});

test('two adjacent reads must match before and after values including a carried zero',()=>{
  const seen={accounts:new Map(),words:new Map(),next:1};
  const answer=(v,k)=>[[address(1),[String(v),'0',word(1),word(2)],[[word(4),word(k)]]]];
  const live=[answer(5,0),answer(8,12)];
  advance(seen,1,[answer(3,13),live[0]]);
  assert.equal(continuityControls(seen,2,live).length,3);
  assert.throws(()=>advance(seen,2,[answer(6,0),live[1]]),/account continuity/);
  assert.throws(()=>advance(seen,2,[answer(5,1),live[1]]),/word continuity/);
  assert.equal(seen.next,2);
  const counts=advance(seen,2,live);
  assert.equal(counts.adjacent,1);
  assert.equal(counts.adjacentWords,1);
});

test('an intervening account gap is distinct from deletion',()=>{
  const seen={accounts:new Map(),words:new Map(),next:11};
  const observed=[[address(1),['5','0',word(1),word(2)],[[word(3),word(8)]]]];
  const unrelated=[[address(2),null,[]]];
  advance(seen,11,[observed,observed]);
  advance(seen,12,[unrelated,unrelated]);
  const changed=structuredClone(observed);changed[0][2][0][1]=word(9);
  assert.throws(()=>advance(seen,13,[changed,changed]),/word continuity/);
  const gone=[[address(1),null,[]]];
  const links=advance(seen,13,[observed,gone]);
  assert.equal(links.words,1);
  assert.equal(links.adjacentWords,0);
  assert.equal(seen.words.get(address(1)).size,0);
  assert.throws(()=>advance(seen,14,[observed,observed]),/account continuity/);
});
