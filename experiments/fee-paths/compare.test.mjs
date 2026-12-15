import test from 'node:test';
import assert from 'node:assert/strict';
import {alternatives,charges,firstPost,quote,registration,split,units} from './compare.mjs';
import {register,social,rejectText} from './client.mjs';

test('tiers, exact prices and invalid names pass through the actual encoder',()=>{
  for(let n=1;n<=66;n++){
    const name='w'.repeat(n),amount=quote(name);
    assert.equal(register(name,amount),n<=64);
    if(n>=8)assert.equal(amount,units(1_000_000));
  }
  assert.throws(()=>register('w',1n),/registration price/);
  for(const text of ['','White','ｗ','و','\u202Eaa','a.','name\n']){
    assert.throws(()=>quote(text));
    assert.equal(register(text,1n),false);
  }
});
test('a supply change, a transfer and a refusal have distinct effects',()=>{
  const q=quote('ripple12');
  const options=registration(q);
  assert.deepEqual(options.map(row=>[row.sinkGain,row.zeroGain,row.supplyDelta]),[
    [q,0n,0n],[0n,0n,0n],[0n,q,0n],[0n,0n,-q]]);
  for(const row of options)assert.equal(row.payerDebit,row.sinkGain+row.zeroGain-row.supplyDelta);
  for(const n of [0,-1n,0n,1])assert.throws(()=>registration(n));
});
test('each author choice conserves payment and assigns ownership only once',()=>{
  for(const [op,amounts] of [['like',[1700,2000,100,0]],['recaw',[2500,4000,500,0]]]){
    const rows=alternatives(op);
    assert.deepEqual(rows.map(x=>x.currentName),amounts.map(units));
    assert.deepEqual(rows.map(x=>x.formerWriterWallet),[0n,0n,charges[op].direct,charges[op].gross]);
    for(const row of rows){
      assert.equal(row.payerDebit,row.currentName+row.formerWriterWallet+row.otherStakeShare);
      assert.equal(row.pool,row.authorStakeShare+row.otherStakeShare);
    }
  }
  assert.throws(()=>alternatives('follow'));
  const [no,maybe]=firstPost();
  assert.equal(no.debit,0n);
  assert.equal(maybe.scope,'ARITHMETIC_ONLY');
  assert.equal(maybe.earmarked,charges.publish.gross);
});
test('repeated rounding, payer exclusion and integer conservation',()=>{
  for(const amount of [1n,400n,charges.publish.gross,2n**127n-1n]){
    for(const [a,b] of [[0n,1n],[1n,2n],[3n,7n],[5n,0n]]){
      let carry,first=0n;
      for(let i=1n;i<=11n;i++){
        const {shares,next}=split(amount,a,b,carry);
        first+=shares[0];
        assert.equal(shares[0]+shares[1],amount);
        assert.equal(first,i*amount*a/(a+b));
        carry=next;
        assert.deepEqual(split(amount,a+1n,b,carry),split(amount,a+1n,b));
      }
    }
  }
  assert.throws(()=>split(1n,0n,0n));
  assert.throws(()=>split(1n,1n,1n,{left:1n,right:1n,carry:2n}));
});
test('Unicode is counted by scalar and preserved before any authorization',()=>{
  const encode=body=>social('publish','birch',{body});
  assert.notEqual(encode('n\u0303'),encode('ñ'));
  assert.notEqual(encode(' '),encode('\t'));
  for(const text of ['ガ'.repeat(420),'🪶'.repeat(420),'ن'.repeat(420),'🐦‍⬛'.repeat(140)]){
    assert.equal([...text].length,420);
    assert.match(encode(text),/^0x[0-9a-f]{64}$/);
    rejectText('birch',text+'a');
  }
  for(const text of ['','\ud801','\udf01'])rejectText('birch',text);
});
