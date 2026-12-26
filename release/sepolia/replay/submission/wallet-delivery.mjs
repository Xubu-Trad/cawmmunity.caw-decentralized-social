// Rerun against the exact two-reader comparison printed by wallet_observe.py.
// A copied or edited summary cannot authorize a retry.
import {compare,snapshot} from './retry-guard.mjs';
import {lstatSync,readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
const file=process.argv[2];
const info=lstatSync(file);
assert(info.isFile() && info.size===78551,'comparison length');
const bytes=readFileSync(file);
const input=createHash('sha256').update(bytes).digest('hex');
assert.equal(input,'a2d5cdc40f9f81aa0d379af46206c00090831792c02d11da0d3acbf558f46211');
const {Archive,Readings,Posts,Trials}=JSON.parse(bytes);
assert.equal(Archive,'cca343fbef9277600215f910663b9bf367d5ed47303820a8c7039874187af7b4');
assert.equal(Readings.length,26);
assert.equal(Posts.length,14);
assert.equal(Trials.length,56);
const stateAt=i=>{
  const {Label,Index,...state}=Readings[i-17];
  assert.equal(i,Index);
  return state;
};
function make(p,i){
  return {Chain:31337,Probe:'0x3d0a43ff23d9d05f9a01d99947551a5e3756396b',
    NativePayer:p.NativePayer,NativeNonce:stateAt(i).EnvelopeSenderNonce,
    CalldataHash:p.CalldataHash,AttemptHash:p.AttemptHash,MaxNativeWei:p.MaxNativeWei,Terms:p.Terms};
}
const tests = Posts.map((post,j)=>{
  const i=Readings.find(x=>x.Label===post.Label).Index;
  const fresh=stateAt(i), plan=make(post,i);
  const {quotation,pin}=snapshot(plan,fresh,post.InclusionTime);
  const expiry=post.Terms.Deadline;
  const cases=[post.InclusionTime,expiry-1,expiry,expiry+1].map((at,k)=>{
    const q=compare(quotation,pin,plan,fresh,at),forced=Trials[4*j+k];
    assert.equal(q.maySend,false);
    assert.equal(forced.Index,i);
    assert.equal(forced.At,at);
    assert.equal(forced.Attempt,plan.AttemptHash);
    assert.equal(forced.Payer,plan.NativePayer);
    assert.equal(forced.Duplicate,'REJECTED_OLD_NATIVE_NONCE');
    assert(BigInt(forced.NativeWei)>0n&&BigInt(forced.NativeWei)<=BigInt(q.maxNativeWei));
    assert.equal(q.reasons.includes('TIME_WINDOW'),at>=expiry);
    if(k<2){
      assert.equal(forced.Outcome,post.Outcome);
      assert.equal(forced.Gas,post.GasUsed);
      assert.equal(forced.NativeWei,post.NativeWei);
      assert.deepEqual(forced.After,post.After);
    }else assert.equal(forced.Outcome,'REVERTED');
    if(forced.Outcome==='SETTLED'){
      assert.equal(q.decision,'REQUIRES_SIMULATION');
      const d=q.reviewed;
      assert.deepEqual([forced.Charge,forced.ID2,forced.ID3,forced.Dust],
        [d.charge,...d.recipients.map(x=>x.amount),d.dust]);
    }else{
      assert.deepEqual(forced.After,post.Before);
      assert.deepEqual([forced.Charge,forced.ID2,forced.ID3,forced.Dust],['0','0','0','0']);
    }
    return {decision:q.decision,outcome:forced.Outcome,gas:forced.Gas,wei:forced.NativeWei};
  });
  return {index:i,case:post.Label,action:plan.Terms.Action,wallet:fresh.Policy.Kind,
    call:plan.CalldataHash,payer:plan.NativePayer,maxWei:plan.MaxNativeWei,
    creditBefore:post.Before.Credits[0],creditAfter:post.After.Credits[0],
    applied:[post.TestCharge,post.ToID2,post.ToID3,post.Dust],cases};
});
const changes=[
  [19,20,'OWNER_OR_KIND'],[22,23,'ACTION_NONCE'],[29,30,'DELEGATION_TARGET'],
  [32,33,'DELEGATION_CODE'],[35,37,'OWNERSHIP_PERIOD']
].map(([before,after,why])=>{
  const p=Posts.find(p=>p.Label===Readings[after-17].Label);
  // Counterfactual: substitute only a prior account/wallet view from
  // the same fixture branch. Hold the gas payer and exact request fixed.
  // This is not a claim about when a user reviewed the historical request.
  const a=stateAt(before),b=stateAt(after);
  const prior={...b,Ledger:a.Ledger,Policy:a.Policy};
  const plan=make(p,after);
  const {quotation,pin}=snapshot(plan,prior,p.InclusionTime);
  const {decision,reasons}=compare(quotation,pin,plan,b,p.InclusionTime);
  assert.equal(decision,'REVIEW_AGAIN');
  assert(reasons.includes(why));
  return {before,after,originalExecution:p.Outcome,sameOwner:a.Policy.Owner===b.Policy.Owner,
    sameTargetCode:a.Policy.Target&&b.Policy.Target?a.Policy.TargetRuntimeHash===b.Policy.TargetRuntimeHash:null,reasons};
});
console.log(JSON.stringify({scope:'PINNED_LOCAL_WALLET_CONTROLS',input,archive:Archive,receiptMatch:'42/43',
  uncertainty:'INITIAL_AUTHORITY_PRESTATE',executions:Trials.length,
  repeatedEnvelopesRejected:Trials.length,publicTransactions:false,signingEnabled:false,
  appliedColumns:['ID1 charge','ID2 credit','ID3 credit','remainder'],
  caseOrder:['original','deadline - 1','deadline','deadline + 1'],tests,changes},null,2));
