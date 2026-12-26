// Questions 04 and 08. Pure comparison only. No signing, provider or contract.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {terms} from './choices.mjs';

export const options=['refuse','return-all','return-pool-only'];
const policies=['by-owner','by-name'];
const actions=['post','like','reCAW','follow'];
const valid=n=>typeof n==='bigint'&&n>=0n&&n<2n**256n;
const exact=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,typeof v==='bigint'?v.toString():v]));

// Whole CAW only. One permitted author, one direct recipient, one possible
// stake recipient, distinct names. No gas or outside ETH payment in scope.
// Name 3 may have the same owner as name 1. Name 1 is never the recipient.
// A zero amount represents an empty pool. The base proposal is refusal.
export function compare(action,rule,{available=30000n,stake=0n,shared=false,policy='by-owner',
  allocation='appendix',prior=0n}={}){
  assert(actions.includes(action)&&options.includes(rule)&&policies.includes(policy));
  assert(valid(available)&&valid(stake)&&valid(prior)&&typeof shared==='boolean');
  const quote=terms(action,allocation);
  const [price,writer,pool]=[quote.charge,quote.direct,quote.pool].map(BigInt);
  assert(price===writer+pool);
  const eligible=stake>0n&&(!shared||policy==='by-name');
  const missing=pool>0n&&!eligible;
  let outcome,staged=0n,returned=0n,direct=0n,distributed=0n,accepted=false;
  if(available<price)outcome='insufficient';
  else if(missing&&rule==='refuse')outcome='refused';
  else {
    staged=price;
    if(missing&&rule==='return-all'){
      returned=price;
      outcome='returned';
    }else{
      accepted=true;
      direct=writer;
      distributed=missing?0n:pool;
      returned=missing?pool:0n;
      outcome=missing?'partial-or-free':'settled';
    }
  }
  const balance=available-staged+returned;
  const next=prior+BigInt(accepted);
  assert(valid(balance)&&valid(next));
  assert(available===balance+direct+distributed);
  assert(staged===returned+direct+distributed);
  if(!accepted)assert(balance===available&&next===prior&&!direct&&!distributed);
  return exact({action,allocation,policy,rule,eligible,outcome,price,staged,returned,charged:available-balance,
    balance,direct,distributed,accepted,nextActionNonce:next,carry:0n});
}

// This is a proposed comparison, including a deliberately undesirable choice.
// "Returned" is only an intermediate accounting step in a single action.
// No IOU, second payment, receiver callback, admin or later release.
export function report(){
  return {scope:'ACCOUNTING_COMPARISON_ONLY',unit:'whole trial CAW',
    openingBalance:'30000',startingActionNonce:'0',gasComputed:false,
    absent:actions.flatMap(a=>options.map(rule=>compare(a,rule))),
    examples:[
      compare('like','refuse',{stake:1n,shared:true}),
      compare('like','refuse',{stake:1n,shared:true,policy:'by-name'}),
      compare('like','refuse',{allocation:'direct'}),
      compare('post','refuse',{stake:1n})],
    contractChanged:false,communityDecision:false,publicTransactions:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  console.log(JSON.stringify(report(),null,2));
