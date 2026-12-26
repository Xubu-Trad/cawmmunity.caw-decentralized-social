import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {exercise,decodeReport} from './pipe-review.mjs';
import {index,request,carry} from './wallet-pipe.mjs';

const read=n=>readFileSync(new URL('./'+n,import.meta.url));
const table=read('wallet-pipes.json');
const prior=exercise(read);
test('every disclosed scope is exact before the response, including rejection at the deadline',()=>{
  const {summary,scenarios}=prior;
  assert.equal(summary.scope,'PRIOR_MEASUREMENTS_ONLY');
  assert.deepEqual(summary.byKind,{external:4,contract:1,delegated:9});
  assert.deepEqual([summary.cases,summary.settled,summary.reverted,summary.secondCopy],[112,48,64,28]);
  assert.equal(summary.forcedDespiteReview,16);
  assert.equal(summary.comparisonsWithProvidedRows,0);
  assert.equal(summary.mayRetry,false);assert.equal(summary.maySubmit,false);
  assert.equal(summary.initialWalletGasResolved,false);
  for(const s of scenarios){
    const q=s.recordedReview,t=s.chargesAndEffects;
    assert.equal(s.beforeEvidence,'UNKNOWN');
    const charges=s.byAddress.wallets.find(x=>x.chargedNameHolder);
    const payer=s.byAddress.wallets.find(x=>x.networkPayer);
    assert.notEqual(payer.address,charges.address);
    assert.equal(payer.networkWeiPaid,t.NativeWei);
    assert.equal(charges.networkWeiPaid,'0');
    if(s.i===22){
      assert.deepEqual(charges.names,[1,2]);
      assert.equal(charges.localTokenChange,'-3333333333333333333334');
      assert.equal(s.byAddress.sameHolderCreditAtoms,'1666666666666666666666');
    }
    if(s.i===20){
      assert.deepEqual(charges.names,[1]);
      assert.equal(charges.localTokenChange,'-5000000000000000000000');
    }
    assert.equal(t.Attempt,q.transaction);
    assert.equal(t.Payer,q.primary.payer.toLowerCase());
    assert.equal(q.scope.terms.Deadline,1800003601);
    assert.equal(q.scope.terms.Action,'post from ID 1');
    assert.equal(q.scope.quoted.recipients.length,2);
    assert.equal(t.At,s.mode==='lost'?q.earliest:q.scope.terms.Deadline-1);
    assert(BigInt(t.NativeWei)>0n&&BigInt(t.NativeWei)<=BigInt(q.primary.capWei));
    assert.equal(s.requiresAnotherReview,[23,37].includes(s.i));
    if(t.Outcome==='REVERTED'){
      assert.equal(t.Charge,'0');
      assert.deepEqual(t.After.Credits,q.scope.existing.Credits);
      assert.deepEqual(t.After.Nonces,q.scope.existing.Nonces);
    }else{
      assert.equal(t.Charge,q.scope.quoted.atoms);
      assert.deepEqual([t.ID2,t.ID3],q.scope.quoted.recipients.map(v=>v.atoms));
      assert.equal(t.Dust,q.scope.quoted.dust);
    }
  }
});
test('the receiver refuses unknown, changed, early or stale attempts without taking a different request',()=>{
  const entries=index(table);
  assert.throws(()=>index(table.subarray(1)));
  assert.throws(()=>index(Buffer.from(table.toString().replace('17','18'))));
  let reads=0;
  const fake=()=>{reads++;return Buffer.from([2,1,2,3])};
  for(const q of entries){
    assert.deepEqual(request(table,q.review,q.end-1),q);
    assert.throws(()=>carry(table,'pass',q.review,q.at-1,fake));
    assert.throws(()=>carry(table,'pass',q.review,q.end,fake));
    assert.throws(()=>carry(table,'pass',q.tx,q.at,fake));
    assert.throws(()=>carry(table,'another',q.review,q.at,fake));
    assert.deepEqual(carry(table,'refuse',q.review,q.at,fake),{code:20});
    const before=reads;
    for(const mode of ['silent','empty','lost','pass'])assert.throws(()=>carry(table,mode,q.review,q.at,fake));
    assert.equal(reads-before,4);
  }
  assert.equal(reads,56);
});
test('reconcile complete local rows and reject ambiguous, truncated or altered results',()=>{
  // Serialized prior expectations check the parser. They are deliberately
  // not presented as execution of the two new transports.
  const line=Buffer.from('PIPE '+JSON.stringify(prior.trials)+'\n');
  const rows=decodeReport(line);
  assert.equal(exercise(read,rows).summary.comparisonsWithProvidedRows,112);
  assert.throws(()=>decodeReport(Buffer.concat([line,line])));
  assert.throws(()=>decodeReport(Buffer.alloc(256*1024+1)));
  assert.throws(()=>decodeReport(line.subarray(0,500)));
  assert.throws(()=>exercise(read,rows.slice(0,-1)));
  for(const change of [r=>r.First='go',r=>r.Failure='lost',r=>r.Copies++,
    r=>r.Trial.NativeWei='0',r=>r.Trial.ID3='0',r=>r.Trial.Gas++,
    r=>r.Trial.After.Credits.reverse(),r=>r.Trial.Attempt=rows[8].Trial.Attempt,
    r=>r.Trial.Payer=rows[8].Trial.Attempt]){
    const tampered=structuredClone(rows);change(tampered[0]);
    assert.throws(()=>exercise(read,tampered));
  }
});
