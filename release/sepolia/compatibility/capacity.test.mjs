import test from 'node:test';
import assert from 'node:assert/strict';
import {classify,exact,compare} from './capacity.mjs';

test('same header, opposite reservation decisions on the reported synthetic splits',()=>{
 const {cases,approvedWei}=compare();
 assert.equal(cases.length,10);
 const wallet=cases.find(r=>r.block===12342843 && r.role==='FundedWallet');
 assert.deepEqual(wallet.reservation,{execution:16777216,state:33704000});
 assert.equal(wallet.scalarRemainder,25185260);
 assert.equal(wallet.classification,'DEPENDS_ON_SPLIT');
 assert.equal(wallet.syntheticExecutionHeavy.room,true);
 assert.equal(wallet.syntheticStateHeavy.room,false);
 assert.equal(cases[4].classification,'NO_SPLIT');
 assert.equal(cases[9].classification,'ALL_SPLITS');
 assert.equal(cases[9].scalarRemainder-cases[9].reservation.state,676948);
 assert.equal(approvedWei,'0');
});

test('both resource boundaries include equality, refuse one extra and never grant a refund',()=>{
 const c=16777216;
 for(const v of [c-1,c,c+1,33704000,4294967295]){
   const block=3*v;
   const a=block-Math.min(v,c),b=block-v;
   assert.equal(exact(block,a,[v],a,b).room,true);
   assert.equal(exact(block,a+1,[v],a+1,b).room,false);
   assert.equal(exact(block,Math.max(a,b+1),[v],a,b+1).room,false);
   assert.equal(classify(block,b,[v]).classification,'ALL_SPLITS');
   assert.equal(classify(block,b+1,[v]).classification,v<=c?'NO_SPLIT':'DEPENDS_ON_SPLIT');
   assert.equal(classify(block,a+1,[v]).classification,'NO_SPLIT');
 }
});

test('enumerate all compatible splits at small and scaled-cap corners',()=>{
 const c=16777216;
 for(const gas of [0,1,3,7,12])for(const limit of [12,2*c,3*c])for(const parts of [[1],[7],[13],[c-1],[c+1],[2*c],[c,c+1]]){
   const values=[];
   for(let a=0;a<=gas;a++)for(let b=0;b<=gas;b++)if(Math.max(a,b)===gas){
     const ok=parts.reduce((x,n)=>x+Math.min(n,c),a)<=limit&&parts.reduce((x,n)=>x+n,b)<=limit;
     assert.equal(exact(limit,gas,parts,a,b).room,ok);
     values.push(ok);
   }
   assert.equal(classify(limit,gas,parts).classification,values.every(Boolean)?'ALL_SPLITS':values.some(Boolean)?'DEPENDS_ON_SPLIT':'NO_SPLIT');
 }
});

test('incomplete, negative or mutually inconsistent inputs are refused',()=>{
 for(const q of [0,-1,1.5,'1',2**53,NaN,2**32,null])assert.throws(()=>classify(123,55,[q]));
 for(const args of [[1,0,[]],[1,2,[1]],[1,0,Array(65).fill(1)]])assert.throws(()=>classify(...args));
 assert.throws(()=>exact(100,30,[40],31,0));
 assert.throws(()=>exact(100,30,[40],0,29));
});
