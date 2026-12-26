// Two separate questions after a relay timeout. A wallet answering "no"
// now cannot retract an earlier receipt. A "yes" cannot authorize a retry.
// This module exercises fixed local scenarios only. No signer or transport.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {handoff} from './handoff.mjs';
import {index} from './wallet-pipe.mjs';

const zero='0x'+'0'.repeat(64);
const yes='0x1626ba7e'+'0'.repeat(56);
const tag='0x0000000000000000000000000000000000003303';
const other='0x0000000000000000000000000000000000004404';
const kind=new Map([[20,'contract'],[22,'delegated'],[33,'delegated']]);
export const variants=Object.freeze(['unchanged','shorter','revoked','different-caller',
  'different-delegate','other-review','missing','expired','return']);
function pin(v){
  return createHash('sha256').update(JSON.stringify(['local-window/1',v])).digest('hex');
}

// These are *made-up* wallet policies over the existing post review ID.
// The fixture's real signature, caller policy and chain state are never inferred.
function windowFor(term,variant,step){
  assert(variants.includes(variant)&&Number.isSafeInteger(step)&&step>=0&&step<=2);
  const delegated=term.scope.kind==='delegated';
  assert(delegated||variant!=='different-delegate','no delegate on this wallet');
  const last=term.scope.terms.Deadline;
  const first=term.earliest;
  const now=[first,first+1,variant==='expired'?last:first+2][step];
  const finished=step===2;
  const actor=term.scope.target.toLowerCase();
  const caller=finished&&variant==='different-caller'?other:actor;
  const implementation=delegated?(variant==='different-delegate'&&finished?other:tag):null;
  // A change can be invisible in the last read alone.
  const clipped=(step===1&&variant==='return')||(finished&&variant==='revoked');
  const expiry=clipped?now:finished&&variant==='shorter'?last-1:last;
  const owner=term.scope.existing.Owners[0].toLowerCase();
  const review=term.review;
  const demanded=finished&&variant==='other-review'?pin(['different action',review]):review;
  const words=[String(expiry),actor,'0x'+demanded];
  // If delegated, the target stores the opposite answer. The wallet's
  // storage must determine the result even when the bytecode lives elsewhere.
  const valid=expiry>now&&actor===caller&&demanded===review;
  const decoy=delegated?[valid?'0':String(last+1),caller,'0x'+review]:null;
  const block=pin([term.transaction,step,now,owner,implementation,words,decoy]);
  return {step,block,now,owner,implementation,caller,review,words,decoy};
}
function model(c){
  const [until,actor,review]=c.words;
  const output=BigInt(c.now)<BigInt(until)&&c.caller===actor&&'0x'+c.review===review?yes:zero;
  return {block:c.block,now:c.now,owner:c.owner,implementation:c.implementation,
    caller:c.caller,review:c.review,output};
}
function reconsider(states,observations,end){
  assert(Array.isArray(observations)&&observations.length===3,'all policy samples');
  const reasons=new Set();
  for(let i=0;i<states.length;i++){
    const c=states[i],sample=observations[i];
    if(sample===null){reasons.add('MISSING_READ');continue}
    assert.deepEqual(sample,model(c),'different context, reply or wallet policy');
    if(sample.output!==yes)reasons.add('CURRENT_OR_PRIOR_REFUSAL');
    if(c.implementation!==states[0].implementation)reasons.add('DELEGATE_CHANGED');
    if(c.caller!==states[0].caller)reasons.add('CALLER_CHANGED');
    if(c.words[2]!==states[0].words[2])reasons.add('DIFFERENT_REVIEW');
    if(c.words[0]!==states[0].words[0])reasons.add('WALLET_WINDOW_CHANGED');
    if(c.now>=end)reasons.add('POST_EXPIRED');
  }
  return {advice:reasons.size?'REVIEW_AGAIN':'REQUIRES_FRESH_EXECUTION',reasons:[...reasons],
    requestStatusOnly:true,maySubmit:false,maySign:false,mayConnect:false};
}
export function policyCheck(read){
  const app=handoff(read),list=index(read('wallet-pipes.json'));
  function controls(i,variant){
    assert(kind.has(i),'outside three archived readings');
    const e=list.find(row=>row.index===i),q=app.review(e.tx);
    assert(q.scope.chain===31337&&q.review===e.review&&q.scope.kind===kind.get(i));
    const contexts=[0,1,2].map(step=>windowFor(q,variant,step));
    const samples=contexts.map((ctx,n)=>n===1&&variant==='missing'?null:model(ctx));
    return {q,contexts,samples};
  }
  function status(i,variant,held,prior){
    const {q,contexts}=controls(i,variant);
    const now=contexts[2].now;
    const initial=app.query(app.start(q.transaction),q,q.earliest,'first','timeout');
    // Reopen the actual timeout record. A replacement may not substitute a
    // new payer, price or quote, even when the latest policy test succeeds.
    assert.deepEqual(prior,initial.record,'wrong timeout');
    const after=app.inspect(prior,held,now);
    const replacement=app.query(after,q,now,'other','hash');
    const settled=app.reopen(replacement,now,'wallet/'+i+'/original',0);
    const {screen}=settled;
    return {scope:'ARCHIVED_RECEIPT_PLUS_SYNTHETIC_POLICY',q,
      replacement:replacement.screen,screen,publicFunds:false,independentOperator:false};
  }
  function begin(i,variant){
    const {q,samples,contexts}=controls(i,variant);
    const {record,held}=app.query(app.start(q.transaction),q,q.earliest,'first','timeout');
    return {record,held,contexts,samples};
  }
  function resume(i,variant,samples,held,prior){
    const view=status(i,variant,held,prior);
    const {contexts,q}=controls(i,variant);
    if(variant==='missing')assert(samples?.[1]===null,'gap cannot be filled by a different run');
    return {...view,policy:reconsider(contexts,samples,q.scope.terms.Deadline)};
  }
  return {begin,resume,status};
}
