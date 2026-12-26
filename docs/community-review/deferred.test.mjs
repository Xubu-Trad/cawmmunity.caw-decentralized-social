import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {eligible,portion,run,examples} from './deferred.mjs';
import {unit} from './timing.mjs';

const first = v=>v.rows[0];
const capture='10945273631840796019902';
test('04 / 08 — same sequence as #108 plus the #109 reserve',()=>{
  const v=examples();
  const x=first(v.noDelay);
  assert.equal(x.lateCurrent,'5970149253731343283583');
  assert.equal(x.lateWaiting,'4975124378109452736319');
  assert.equal(x.lateTotal,capture);
  assert.equal(x.direct,String(24000n*unit));
  assert.equal(x.charged,String(30000n*unit));
  assert.equal(first(v.oneBlock).lateTotal,capture);
  assert.equal(first(v.twoBlocks).lateTotal,'0');
  assert.equal(first(v.waitsOneMore).lateTotal,capture);
  assert.equal(first(v.cooldown).lateTotal,capture);
  assert.equal(v.cooldown.availableAt,14);
  assert.equal(v.cooldown.principalInCooldownAtRequest,String(20000n*unit));
});
test('a four-fee schedule can leave funds waiting forever',()=>{
  const v=examples(),x=first(v.fourSlices);
  assert.equal(x.lateTotal,'7213930348258706467663');
  assert.equal(x.balance,String(3750n*unit));
  assert.equal(v.leaves.lateQueue,x.lateWaiting);
  assert.equal(v.leaves.balance,'0');
  assert.equal(v.stays.lateQueue,'4975124378109452736320');
  assert.equal(v.earnsDuringCooldown.lateQueue,'3731343283582089552240');
  assert.equal(first(v.ineligible).executed,false);
  assert.equal(first(v.ineligible).charged,'0');
  assert.equal(v.ineligible.balance,String(5000n*unit));
});
test('each original payer is excluded from its own pool',()=>{
  const {originalPayer:x,nextPayer:y}=examples();
  assert.equal(first(x).lateWaiting,'0');
  assert.equal(first(x).lateCurrent,'5970149253731343283583');
  assert.equal(first(y).lateCurrent,'0');
  assert.equal(first(y).lateWaiting,'4975124378109452736319');
  const empty=run({earlier:0n,lateOwner:'X'});
  assert(first(empty).executed);
  assert.equal(empty.remaining,1);
  assert.equal(empty.balance,empty.waiting);
});
test('an old small deposit cannot mature a large top-up or two names under one owner',()=>{
  const a={leaf:0,owner:'a',start:2,end:null,principal:1n};
  const b={...a,start:10,principal:20000n*unit};
  const c={...a,leaf:1};
  assert.deepEqual(eligible([a,b,c],11,2,'b'),[1n,1n]);
  assert.deepEqual(eligible([a,b,c],12,2,'b'),[1n+b.principal,1n]);
  assert.deepEqual(eligible([a,b,c],12,2,'a'),[0n,0n]);
  assert.throws(()=>eligible([a,{...b,owner:'z'}],11,2,'c'));
  assert.deepEqual(eligible([{...a,end:10},{...b,owner:'z'}],11,2,'c'),[0n,0n]);
});
test('reserve conservation, even for small units and non-divisible releases',()=>{
  for(let n=1;n<=64;n++)for(let balance=1n;balance<=31n;balance++){
    let x=balance,total=0n;
    for(let k=n;k>=1;k--){
      const stopped=portion(x,k,[0n,0n]);
      assert.equal(stopped.balance,x);
      assert.equal(stopped.remaining,k);
      const p=portion(x,k,[2n,13n]);
      assert.equal(p.remaining,k-1);
      total+=p.left+p.right;
      x=p.balance;
      assert.equal(x+total,balance);
    }
    assert.equal(x,0n);
  }
});
test('entire journeys conserve every charge plus the first waiting amount',()=>{
  for(const age of [0,1,2,10])for(const slices of [1,3,4,7])
  for(const lateOwner of ['X','Y','late'])for(const earlier of [0n,100n*unit])
  for(const stay of [true,false])for(const wait of [0,1]){
    const r=run({age,slices,wait,more:8,lateOwner,earlier,stay});
    let total=BigInt(r.waiting);
    for(const f of r.rows){
      total+=BigInt(f.charged);
      if(f.executed)for(const k of ['earlyCurrent','lateCurrent','earlyWaiting','lateWaiting','direct'])
        total-=BigInt(f[k]);
      assert.equal(total,BigInt(f.balance));
    }
    assert.equal(total,BigInt(r.balance));
    assert.equal(r.operatorReceives,'0');
  }
});
test('bad timing, invalid balances and impossible slices refuse',()=>{
  for(const x of [{age:-1},{cooldown:0.5},{slices:0},{slices:65},{wait:1000000},{more:65},{earlier:0}])
    assert.throws(()=>run(x));
  assert.throws(()=>portion(1n,0,[0n,0n]));
  assert.throws(()=>portion(0n,1,[0n,0n]));
  assert.throws(()=>portion(1n,1,[1n,-1n]));
});
test('published table equals the executable comparison',()=>{
  assert.deepEqual(JSON.parse(readFileSync(new URL('./deferred.json',import.meta.url))),examples());
});
