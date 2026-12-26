// Node 24, no network. See WALLET-DELIVERY.md for the two-engine run.
import test from 'node:test';
import assert from 'node:assert/strict';
import {snapshot,compare} from './retry-guard.mjs';

const address=n=>'0x'+String(n).repeat(40);
const hash=n=>'0x'+String(n).repeat(64);
const sample=()=>{
  const p={Kind:'delegated',Owner:address(1),Epoch:'3',ActionNonce:'1',AuthorityNonce:'7',
    RuntimeHash:hash(4),Target:address(3),TargetRuntimeHash:hash(5)};
  const l={Credits:['5000000000000000000000','0','0'],Stakes:['0','1','2'],Owners:[p.Owner,address(2),address(5)],
    Epochs:['3','1','2'],Nonces:['1','2','0'],Dust:'0',Messages:'1',Total:'5000000000000000000000'};
  const state={Policy:p,Ledger:l,EnvelopeSender:address(4),EnvelopeSenderNonce:'8',EnvelopeSenderWei:'500'};
  const plan={Chain:31337,Probe:address(6),AttemptHash:hash(8),CalldataHash:hash(9),MaxNativeWei:'300',
    NativePayer:address(4),NativeNonce:'8',Terms:{Action:'post from ID 1',Text:'fixture',OwnerEpoch:'3',
      ActionNonce:'1',ValidAfter:30,Deadline:100,PoolCommitment:hash(7)}};
  const saved=snapshot(plan,state,30);
  const check=(at=31)=>compare(saved.quotation,saved.pin,plan,state,at);
  return {plan,state,p,l,saved,check};
};
test('a match requires simulation and the quoted cost conserves units',()=>{
  const {check}=sample();
  const result=check(99);
  assert.equal(result.decision,'REQUIRES_SIMULATION');
  assert.equal(result.maySend,false);
  assert.equal(result.signingEnabled,false);
  assert.equal(result.publicFunds,false);
  const d=result.reviewed;
  assert.deepEqual(d.recipients.map(x=>x.amount),['1666666666666666666666','3333333333333333333333']);
  assert.equal(d.dust,'1');
  assert.equal(d.recipients.reduce((n,x)=>n+BigInt(x.amount),BigInt(d.dust)),BigInt(d.charge));
  assert.deepEqual(check(100).reasons,['TIME_WINDOW']);
  assert.throws(()=>check(29),/backwards/);
});
test('the second service cannot substitute its own quote or a cheaper or different transaction',()=>{
  for(const change of [
    x=>x.plan.AttemptHash=hash(1),x=>x.plan.CalldataHash=hash(2),
    x=>x.plan.Probe=address(5),x=>x.plan.NativeNonce='9',x=>x.plan.Terms.Deadline++,
    x=>x.plan.Terms.PoolCommitment=hash(3),x=>x.plan.Terms.Text='copy',
    x=>x.plan.NativePayer=address(8),x=>x.plan.MaxNativeWei='299'
  ]){
    const x=sample();change(x);
    assert(x.check().reasons.includes('ENVELOPE_OR_TERMS'));
  }
  for(const change of [
    x=>x.saved.quotation.state.Policy.Target=address(6),x=>x.saved.quotation.at++,
    x=>x.saved.quotation.distribution.recipients[0].amount='1',
    x=>x.saved.pin='0'.repeat(64)
  ]){
    const x=sample();change(x);
    assert.throws(()=>x.check(),/changed prior/);
  }
});
test('check authority, payer and allocation separately even when owner and code are unchanged',()=>{
  for(const [reason,change] of Object.entries({
    AUTHORITY_NONCE:x=>x.p.AuthorityNonce='8',DELEGATION_TARGET:x=>x.p.Target=address(2),
    OWNER_CODE:x=>x.p.RuntimeHash=hash(6),DELEGATION_CODE:x=>x.p.TargetRuntimeHash=hash(1),
    OWNERSHIP_PERIOD:x=>x.l.Epochs[0]=x.p.Epoch='5',ACTION_NONCE:x=>x.l.Nonces[0]=x.p.ActionNonce='2',
    OWNER_OR_KIND:x=>x.l.Owners[0]=x.p.Owner=address(2),
    ACCOUNT_OR_PAYEES:x=>x.l.Owners[1]=address(9),
    PAYER:x=>x.state.EnvelopeSender=address(9),PAYER_NONCE:x=>x.state.EnvelopeSenderNonce='11',
    GAS_BUDGET:x=>x.state.EnvelopeSenderWei='299',PAYER_BALANCE_CHANGED:x=>x.state.EnvelopeSenderWei='700',
    INSUFFICIENT_CREDIT:x=>x.l.Total=x.l.Credits[0]='4999999999999999999999'
  })){
    const x=sample();change(x);
    assert.equal(x.check().decision,'REVIEW_AGAIN');
    assert(x.check().reasons.includes(reason),reason);
    assert.equal(x.check().maySend,false);
  }
  const x=sample(); x.l.Stakes[1]='8';
  assert(x.check().reasons.includes('ACCOUNT_OR_PAYEES'));
});
test('refuse incomplete, inconsistent and invalid reviews',()=>{
  for(const change of [
    x=>x.p.Epoch='99',x=>x.p.RuntimeHash='',x=>delete x.p.Target,
    x=>x.state.EnvelopeSenderWei='-7',x=>x.state.EnvelopeSenderNonce=4,
    x=>x.l.Stakes[0]='01',x=>x.l.Total='777',x=>delete x.l.Owners[0],
    x=>x.plan.Terms.ValidAfter=x.plan.Terms.Deadline,x=>x.plan.Chain=1,
    x=>x.plan.Terms.Text='\ud800',x=>x.plan.Terms.Text='x'.repeat(421),
    x=>x.plan.send=true,x=>x.state.unexpected=null
  ]){
    const x=sample();change(x);
    assert.throws(()=>x.check());
  }
  const x=sample();x.l.Stakes=['0','0','0'];
  assert.throws(()=>snapshot(x.plan,x.state,0));
});
