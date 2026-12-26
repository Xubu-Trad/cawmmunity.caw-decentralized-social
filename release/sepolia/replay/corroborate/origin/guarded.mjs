// Combine an outside agreement with the entire long path. A previous
// externally pinned decision has veto power only. It cannot replace replay.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {open,digest,hash,encode,clock,stamp} from './collect.mjs';
import {checkStart} from './interval.mjs';
import {joined} from './joined.mjs';

const current='CURRENT_RELATIVE_TO_OUTSIDE_PINS',past='HISTORICAL_ONLY';
const schema='caw/sepolia/held-continuation/1';
const network=11155111;

export function predecessor(held,receipt,receiptPin,previous,pin){
  const error=held.uncertaintySeconds;
  assert(digest(receiptPin)&&receipt.network===network&&
    receipt.scope==='RECENT_RELATIVE_TO_EXTERNAL_PINS'&&receipt.head.signedSlot<held.first.slot&&
    Number.isSafeInteger(receipt.checkedAt)&&receipt.checkedAt+error<held.firstBegan-error,
    'prior must precede both observations');
  if(previous===null){
    assert(pin==='-'&&held.prior===receiptPin,'missing previous operator decision');
    return;
  }
  assert(digest(pin)&&hash(encode(previous))===pin&&pin===held.prior&&previous.schema===schema&&previous.scope===current&&
    previous.network===network&&previous.operatorPolicy===held.policy&&
    previous.nextReceipt===receiptPin&&previous.checkpoint===receipt.latest.checkpoint&&
    previous.index===receipt.checkpoints&&previous.signedSlot===receipt.head.signedSlot&&
    previous.signedRoot===receipt.head.signedRoot&&previous.height===receipt.head.height&&
    previous.execution===receipt.head.head&&previous.expires===receipt.point.expires&&
    Number.isSafeInteger(previous.checkedAt)&&previous.checkedAt>=receipt.checkedAt&&
    previous.checkedAt+error<previous.expires&&previous.checkedAt+error<held.firstBegan-error,
    'stale predecessor, operator change or alternate history');
}

export function tie(start,replay,receiptPin,done){
  const live=start.scope===current;
  const {initial:i,renewal:r}=replay;
  const {accepted:a}=r;
  const {held:h}=start;
  assert(start.schema==='caw/sepolia/observed-handoff/1'&&start.network===network&&
    (live||start.scope===past)&&replay.schema==='caw/sepolia/combined-checkpoints/1'&&
    replay.network===network&&replay.scope===(live?'RECENT_RELATIVE_TO_PRIOR_AND_CURRENT_PINS':past)&&
    r.currentChecks===live&&r.previousReceipt===receiptPin,'wrong mode, chain or prior receipt');
  assert(i.uncertaintySeconds===h.uncertaintySeconds&&i.inputs.prior===receiptPin&&
    digest(i.inputs.anchor)&&i.inputs.policyPin===start.policy&&i.inputs.headerPin===start.headerPolicy&&
    i.inputs.observation===start.origin&&i.inputs.header===start.header&&
    i.inputs.beaconProof===start.firstProof&&i.inputs.parents===start.firstPath&&
    i.verifiedByEarlierCommitteePath&&i.earlierBeaconAndExecutionProved&&
    a.latest.gethPeriods===Math.floor(a.head.signatureSlot/8192)-1102&&
    a.latest.index===a.checkpoints&&a.latest.signedRoot===a.head.signedRoot&&
    a.latest.signedSlot===a.head.signedSlot&&a.head.signedSlot>start.head.signedSlot&&
    a.latest.checkpoint!==r.previousCheckpoint,'different proof or continuation');
  assert.deepEqual(i.point,start.point,'different start');
  assert.deepEqual(i.head,start.head,'different signature');
  assert.deepEqual(a.point,start.point,'different accepted root');
  assert.deepEqual(i.path,start.forward,'different ancestors');
  const remaining=h.expires-done-h.uncertaintySeconds;
  if(live)assert([done,replay.checkedAt,start.checkedAt].every(Number.isSafeInteger)&&
    start.checkedAt<=replay.checkedAt&&replay.checkedAt<=done&&h.expires===stamp(h.held.slot)+3600&&
    remaining>0,'outside hold expired');
  return {schema,scope:start.scope,network,operatorPolicy:h.policy,reservation:start.reservation,
    predecessor:h.prior,previousReceipt:receiptPin,observations:[h.earlier,h.later],
    shared:h.held,earlierCommittee:start.earlier,transition:start.transition,
    earlierLinks:start.earlierLinks,signedLinks:replay.path.parentLinks,
    rotationsFromEarlier:start.rotations,rotationsFromPrevious:i.additionalCommitteeTransitions,
    signedSlot:a.head.signedSlot,signedRoot:a.head.signedRoot,
    height:a.head.height,execution:a.head.head,index:a.checkpoints,checkpoint:a.latest.checkpoint,
    firstSignedSlot:i.head.signedSlot,firstSignedRoot:i.head.signedRoot,
    ...(live?{checkedAt:done,expires:h.expires,remainingWithMargin:remaining,
      nextReceipt:hash(encode(a))}:{}),
    previousAndOutsideInputsReplayed:true,initialTrustEstablished:false,
    independentCustody:false,observerIdentitiesProved:false,signingEnabled:false,
    publicTransactions:false,fundedDeployment:false};
}

export async function check(args){
  const [previous,pin,...rest]=args;
  assert(rest[26]==='--history'&&rest[0]===rest[28]&&rest[27]==='sample','complete joined replay');
  const start=await checkStart(rest.slice(0,26));
  const history=rest.slice(27);
  const old=history[7],receiptPin=history[8];
  const receipt=open(join(old,'when-recent.json'),receiptPin,16384);
  predecessor(start.held,receipt,receiptPin,previous==='-'?null:open(previous,pin,16384),pin);
  const result=await joined(history);
  const decision=tie(start,result,receiptPin,clock());
  // Stable encoding for the next independently retained input. The operator
  // must keep BOTH new pins outside the archive in a trusted location.
  return {decision,receipt:result.renewal.accepted};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const {decision,receipt}=await check(process.argv.slice(2));
    console.log(JSON.stringify({decision,receipt,decisionPin:hash(encode(decision))},null,2));
  }catch{
    console.error('INCOMPLETE. Keep the earlier decision and receipt. Check the raw evidence and time.');
    process.exitCode=2;
  }
}
