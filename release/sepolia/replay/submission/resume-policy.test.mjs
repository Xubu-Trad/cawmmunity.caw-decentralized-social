import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {policyCheck} from './resume-policy.mjs';
import {rehearse} from './policy-rehearsal.mjs';

const read=n=>readFileSync(new URL('./'+n,import.meta.url));
const client=policyCheck(read);
const report=rehearse(read);
const terminals=new Map([[20,['SETTLED','183119171472076']],
  [22,['SETTLED','181003382232768']],[33,['REVERTED','100116904114143']]]);

test('a hash alone never settles, revocation cannot erase a held receipt',()=>{
  assert.equal(report.views.length,26);
  assert.equal(report.probes.length,75);
  assert.equal(report.probes.filter(p=>p.implementation).length,52);
  assert.equal(report.probes.filter(p=>p.output.startsWith('0x1626ba7e')).length,60);
  for(const view of report.views){
    const {index:i,label,heldReceipt:r,policy:p}=view;
    assert.deepEqual([r.outcome,r.paidWei],terminals.get(i));
    assert.equal(view.trialDebitAtoms,i===33?'0':'5000000000000000000000');
    assert.deepEqual(view.creditedAtoms,i===33?['0','0']:
      ['1666666666666666666666','3333333333333333333333']);
    assert.equal(view.remainderAtoms,i===33?'0':'1');
    assert.equal(view.afterTimeout,label==='expired'?'EXPIRED_STILL_UNKNOWN':'WAITING_FOR_EVIDENCE');
    assert.equal(p.advice,label==='unchanged'?'REQUIRES_FRESH_EXECUTION':'REVIEW_AGAIN');
    assert(p.requestStatusOnly&&!p.maySign&&!p.mayConnect&&!p.maySubmit);
    assert.equal(p.reasons.length===0,label==='unchanged');
  }
});

test('the same wallet and same final output can hide a changed policy',()=>{
  for(const i of terminals.keys()){
    for(const [label,reason] of [['return','CURRENT_OR_PRIOR_REFUSAL'],['shorter','WALLET_WINDOW_CHANGED'],
        ['different-caller','CALLER_CHANGED'],['other-review','DIFFERENT_REVIEW'],
        ['expired','POST_EXPIRED'],['missing','MISSING_READ'],['different-delegate','DELEGATE_CHANGED']]){
      if(i===20&&label==='different-delegate')continue;
      const {record,held,samples,contexts}=client.begin(i,label);
      const {policy}=client.resume(i,label,samples,held,record);
      assert(policy.reasons.includes(reason));
      assert.equal(contexts[0].owner,contexts[2].owner);
      if(['return','shorter','different-delegate'].includes(label)){
        assert.equal(samples[0].output,samples[2].output);
        if(label==='return')assert.notEqual(samples[0].output,samples[1].output);
      }
    }
  }
});

test('a retained response, wrong caller or different target cannot fill a missing fresh read',()=>{
  for(const i of terminals.keys()){
    const {record,held,samples}=client.begin(i,'revoked');
    const check=(results,h=held,r=record)=>client.resume(i,'revoked',results,h,r);
    assert.throws(()=>check(samples.with(2,samples[0])));
    assert.throws(()=>check(samples.slice(0,2)));
    for(const key of Object.keys(samples[2])){
      const changed=structuredClone(samples);
      changed[2][key]='different';
      assert.throws(()=>check(changed));
    }
    assert.throws(()=>check(samples,held,{}));
    assert.throws(()=>check(samples,'a'.repeat(64)));
    assert.throws(()=>check(samples.with(1,{...samples[1],signature:'unexpected'})));
    const missing=check(samples.with(2,null));
    assert(missing.policy.reasons.includes('MISSING_READ'));
    assert.equal(missing.screen.selected.outcome,terminals.get(i)[0]);
    // A bad wallet response is not needed to inspect a settled charge.
    assert.equal(client.status(i,'revoked',held,record).screen.selected.paidWei,terminals.get(i)[1]);
  }
  const good=client.begin(22,'unchanged');
  assert.throws(()=>client.resume(22,'missing',good.samples,good.held,good.record));
  assert.throws(()=>client.begin(17,'unchanged'));
  assert.throws(()=>client.begin(20,'different-delegate'));
  assert.throws(()=>client.begin(22,'online'));
});

test('a cold reader can replace the service but cannot replace the payer or the review',()=>{
  const first=client.begin(22,'return');
  const cold=policyCheck(read),record=JSON.parse(JSON.stringify(first.record));
  const {screen,replacement,q}=cold.resume(22,'return',first.samples,first.held,record);
  assert.equal(replacement.selected.payer,q.primary.payer);
  assert.equal(replacement.selected.paidWei,null);
  assert.equal(screen.selected.payer,q.primary.payer);
  assert.equal(screen.selected.transaction,q.transaction);
  assert(!replacement.mayResend&&!screen.mayResend&&!screen.finalityProved);
  assert.throws(()=>cold.status(33,'return',first.held,record));
  assert.throws(()=>cold.status(20,'return',first.held,record));
  assert.throws(()=>cold.status(22,'return',first.held,{...record,events:[]}));
});
