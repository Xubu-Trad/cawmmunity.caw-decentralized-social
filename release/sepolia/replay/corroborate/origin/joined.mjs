// One offline decision over two signed heads, the old checkpoint, the raw
// execution proofs, the SSZ ancestry and the full JS / Geth continuation.
// Inputs are pinned by the caller. A receipt alone is never a source.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {clock,open} from './collect.mjs';
import {continuity,freshness} from './continuity.mjs';
import {renew} from './renew.mjs';
import {lineage} from './lineage.mjs';
import {compare} from './observers.mjs';

export function combine(first,second,parents,extended,readAt,done){
  const {head,point,inputs,observers,uncertaintySeconds}=first;
  const {accepted}=second;
  const current=first.scope==='RECENT_RELATIVE_TO_PRIOR_AND_CURRENT_PINS';
  const expected=current?'RECENT_RELATIVE_TO_EXTERNAL_PINS':'HISTORICAL_ONLY';
  assert(first.schema==='caw/sepolia/checkpoint-continuity/1'&&
    (current||first.scope==='HISTORICAL_ONLY')&&first.network===11155111&&
    second.schema==='caw/sepolia/external-renewal/1'&&
    first.network===second.network&&accepted.network===first.network&&
    first.earlierBeaconAndExecutionProved&&first.verifiedByEarlierCommitteePath&&
    second.currentChecks===current&&second.scope===expected&&accepted.scope===expected,
    'incompatible finality scope');
  assert([0,2].includes(observers.length)&&accepted.callerRootAlsoMatched===(observers.length===2)&&
    second.previousReceipt===inputs.prior&&accepted.originPolicy===inputs.policyPin&&
    accepted.headerPolicy===inputs.headerPin&&accepted.observation===inputs.observation&&
    accepted.header===inputs.header&&second.previousExpiredAtAcquisition===first.olderWindowExpired,
    'different observer or anchor evidence');
  assert.deepStrictEqual(accepted.point,point,'different selected checkpoint');
  const last=accepted.head;
  assert(last.signedSlot>head.signedSlot&&last.height>head.height&&last.signatureSlot>head.signatureSlot&&
    last.signedRoot!==head.signedRoot&&last.head!==head.head&&last.originProvedUnderLaterHead&&
    accepted.latest.priorSignedSlot===first.previous.signedSlot&&
    accepted.latest.prior===second.previousCheckpoint,'wrong first or last signed checkpoint');
  const path=lineage(parents,{...point,exactFinalizedSlot:head.signedSlot,exactFinalizedRoot:head.signedRoot},last);
  assert(Number.isSafeInteger(readAt)&&Number.isSafeInteger(done)&&done>=readAt,'clock rollback');
  if(current){
    assert(first.checkedAt<=readAt&&accepted.checkedAt>=readAt&&accepted.checkedAt<=done,'replay time');
    freshness(point,first.checkedAt,accepted.checkedAt,done,uncertaintySeconds);
  }
  return {schema:'caw/sepolia/combined-checkpoints/1',network:first.network,scope:first.scope,
    initial:first,extension:extended,path,renewal:second,...(current?{checkedAt:done,
      remainingWithMargin:point.expires-done-uncertaintySeconds}:{}),
    authenticatedIdentity:false,independentCustody:false,initialTrustEstablished:false,
    publicTransactions:false,fundedDeployment:false,signingEnabled:false};
}

// Reopen the prior observers if they were required on the previous run.
// The earlier tip can be different from that cycle's last signed head.
export async function confirmPrior(extra,saved,first,old,before){
  if(saved.callerRootAlsoMatched===false){
    assert(!extra.length,'unexpected replacement for earlier observer policy');
    return null;
  }
  assert(saved.callerRootAlsoMatched===true&&first.observers.length===2&&extra.length===6,
    'both sets of observers are required');
  const [early,parents,...peers]=extra;
  const pinned=await compare(['historical',...peers,...before.slice(0,8),join(old,'short.json'),early]);
  assert(pinned.root===saved.point.root&&pinned.slot===saved.point.slot&&
    pinned.executionHash===saved.point.hash&&pinned.exactFinalizedSlot===saved.point.finalized,
    'earlier observer policy or anchor changed');
  const path=lineage(open(join(old,'parents.json'),parents,131072),pinned,saved.head);
  const observation=open(before[2],before[3]);
  for(let i=0;i<4;i+=2){
    const x=open(peers[i],peers[i+1],65536);
    assert(x.at+first.uncertaintySeconds<observation.began-first.uncertaintySeconds,
      'earlier observer overlap');
  }
  return {observations:pinned.observations,early,parents,path};
}

export async function joined(input){
  const again=input[0]==='renew-observers';
  const extra=again?input.slice(1,7):[];
  const argv=again?input.slice(7):input;
  assert(!again||argv[0]==='observers','two new observers required');
  const mark=argv.indexOf('--');
  assert(['sample','observers'].includes(argv[0])&&mark===argv.lastIndexOf('--')&&
    mark===(argv[0]==='sample'?16:20),'strict input split');
  const first=await continuity(argv.slice(0,mark));
  const time=clock();
  const [,scope,,origins,pin,headers,key,old,receipt,next]=argv;
  const [extended,later,...chain]=argv.slice(mark+1);
  const saved=open(join(old,'when-recent.json'),receipt,16384);
  const inputs=(dir,origin,header,sig)=>[origins,pin,join(dir,'origin.json'),origin,
    headers,key,join(dir,'header.json'),header,join(dir,'later.json'),sig];
  const before=inputs(old,saved.observation,saved.header,saved.beaconProof);
  const after=inputs(next,first.inputs.observation,first.inputs.header,later);
  const pair=x=>x?[String(x.slot),x.root]:['-','-'];
  const prior=await confirmPrior(extra,saved,first,old,before);
  const parents=open(join(next,'extended.json'),extended,131072);
  const second=await renew([scope,join(old,'when-recent.json'),receipt,...before,...pair(prior?saved.point:null),
    ...after,...pair(first.observers.length===2?first.point:null),...chain]);
  const result=combine(first,second,parents,extended,time,clock());
  if(prior)result.earlierObserverEvidence=prior;
  return result;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  joined(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(()=>{
    console.error('INCOMPLETE. Recheck both histories, proof sources, observation margin and latest committee.');
    process.exitCode=2;
  });
}
