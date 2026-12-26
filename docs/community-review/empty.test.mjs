import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compare,options,report} from './empty.mjs';

const fees={post:[5000,0],like:[2000,1600],reCAW:[4000,2000],follow:[30000,24000]};
const state=r=>[r.charged,r.balance,r.direct,r.distributed,r.accepted,r.nextActionNonce,r.carry];
test('refuse and return all leave exactly the same name balances, action and nonce',()=>{
  for(const [a,[cost]] of Object.entries(fees)){
    const opts={available:BigInt(cost),prior:17n};
    const r=compare(a,'refuse',opts),t=compare(a,'return-all',opts);
    assert.deepEqual(state(r),['0',String(cost),'0','0',false,'17','0']);
    assert.deepEqual(state(r),state(t));
    assert.deepEqual([r.staged,r.returned,t.staged,t.returned],['0','0',String(cost),String(cost)]);
  }
});
test('returning only a pool share can make a post free or pay the recipient anyway',()=>{
  for(const [a,[fee,direct]] of Object.entries(fees)){
    const r=compare(a,'return-pool-only');
    assert.deepEqual(state(r),[String(direct),String(30000-direct),String(direct),'0',true,'1','0']);
    assert.equal(+r.returned,fee-direct);
  }
});
test('owner exclusion, zero pool requirement, insufficient funds and normal allocation',()=>{
  let permutations=0;
  for(const [a,[cost,appendix]] of Object.entries(fees))
    for(const stake of [0n,1n])for(const shared of [false,true])
    for(const policy of ['by-owner','by-name'])for(const allocation of ['appendix','direct'])
    for(const rule of options)for(const offset of [-1,0,1]){
      const available=BigInt(cost+offset);
      const d=allocation==='direct'&&['like','reCAW'].includes(a)?cost:appendix;
      const q=compare(a,rule,{available,stake,shared,policy,allocation,prior:5n});
      const enough=offset>=0;
      const settled=d===cost||stake>0n&&(!shared||policy==='by-name');
      const ok=enough&&(settled||rule==='return-pool-only');
      const charged=ok?(settled?cost:d):0;
      assert.deepEqual(state(q),[String(charged),String(available-BigInt(charged)),
        String(ok?d:0),String(ok&&settled?cost-d:0),ok,ok?'6':'5','0']);
      if(!enough)assert.equal(q.outcome,'insufficient');
      permutations++;
    }
  assert.equal(permutations,576);
});
test('high nonce, malformed amounts and unknown readings fail closed',()=>{
  const last=2n**256n-1n;
  assert.throws(()=>compare('post','refuse',{stake:1n,prior:last}));
  assert.equal(compare('post','refuse',{prior:last}).nextActionNonce,String(last));
  for(const o of [{policy:'skip'},{stake:-1n},{available:1},{available:last+1n},
    {allocation:'burn'},{prior:-1n},{shared:'yes'}])assert.throws(()=>compare('post','refuse',o));
  assert.throws(()=>compare('tip','refuse'));
  assert.throws(()=>compare('like','later'));
});
test('public numbers match the executable comparison',()=>{
  const r=report();
  assert.equal(r.contractChanged||r.communityDecision||r.publicTransactions,false);
  assert.equal(JSON.stringify(r,null,2)+'\n',readFileSync(new URL('empty.json',import.meta.url),'utf8'));
});
