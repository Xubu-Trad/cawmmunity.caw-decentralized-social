// A strict, disconnected renewal. Never accept caller-chosen slot/root
// substitutions in place of the two captures, or a stored success report.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {clock,open,recover,timely} from './collect.mjs';
import {compare} from './observers.mjs';
import {verifyOrigin} from './follow.mjs';
import {lineage} from './lineage.mjs';
import {renew} from './renew.mjs';

// Order is deliberate. Recompute both outside observations, the early signed
// tip, the target and the connecting parents before opening any retained chain.
export async function start(mode,inputs,fresh){
  assert((mode==='current'||mode==='historical')&&inputs.length===8&&fresh.length===10,
    'exact observer and source pairs required');
  const [a,pa,b,pb,first,early,parents,pin]=inputs;
  const [config,id,path,decision,,,,,last,seal]=fresh;
  const observed=await compare([mode,a,pa,b,pb,...fresh.slice(0,8),first,early]);
  const initial=open(first,early),target=open(last,seal);
  const historical=mode==='historical';
  const point=await recover(open(path,decision),open(config,id,4096),clock(),historical);
  const head=await verifyOrigin(point,target,clock(),historical);
  assert(target.at>=initial.at&&
    head.signatureSlot>=Number(initial.tip.data.signature_slot),'signed observation order');
  assert(observed.slot===point.slot&&observed.root===point.root&&
    observed.executionHash===point.hash&&observed.executionHeight===point.height&&
    observed.exactFinalizedSlot===point.finalized,'different external observation');
  const pathChecked=lineage(open(parents,pin,131072),observed,head);
  const when=clock();
  if(!historical){
    assert(when>=observed.checkedAt&&when>=target.at,'clock rollback before history');
    timely(point.slot,point.at,when);
  }
  return {observed,point,head,parents:pin,pathChecked,seal,when};
}

export function finish(mode,check,replay,now){
  const {observed,point,head,parents,pathChecked,seal,when}=check;
  const {accepted}=replay;
  const current=mode==='current';
  const scope=current?'RECENT_RELATIVE_TO_EXTERNAL_PINS':'HISTORICAL_ONLY';
  assert((current||mode==='historical')&&replay.schema==='caw/sepolia/external-renewal/1'&&
    replay.network===11155111&&replay.currentChecks===current&&accepted.network===replay.network&&
    replay.scope===scope&&accepted.scope===scope&&accepted.callerRootAlsoMatched===true&&
    observed.scope===(current?'PRE_ARCHIVE_RELATIVE_TO_OBSERVER_PINS':'HISTORICAL_ONLY'),
    'no observer downgrade');
  assert(accepted.originPolicy===observed.originPolicy&&accepted.observation===observed.origin&&
    accepted.headerPolicy===observed.headerPolicy&&accepted.header===observed.header&&
    accepted.beaconProof===seal,'changed policy or observation');
  assert.deepStrictEqual(accepted.point,point,'wrong starting checkpoint');
  assert.deepStrictEqual(accepted.head,head,'wrong signed head');
  assert(Number.isSafeInteger(now)&&now>=when,'clock rollback');
  if(current){
    assert(when>=observed.checkedAt&&accepted.checkedAt>=when&&now>=accepted.checkedAt&&
      observed.expires===point.expires,'comparison clock');
    timely(point.slot,point.at,now);
  }
  return {schema:'caw/sepolia/observed-renewal/1',scope,network:11155111,
    observations:observed.observations,earlyProof:observed.earlyProof,
    firstFinalizedRoot:observed.exactFinalizedRoot,parents,pathChecked,
    ...(current?{checkedAt:now,secondsRemaining:point.expires-now}:{}),
    renewal:replay,observerIdentitiesProved:false,independentOperationProved:false,
    independentCustody:false,offlineProofOfTLS:false,initialTrustEstablished:false,
    fundedDeployment:false,publicTransactions:false,signingEnabled:false};
}

export async function observedRenewal(args){
  const [mode,...rest]=args;
  const witnesses=rest.splice(0,8),previous=rest.splice(0,14),fresh=rest.splice(0,10);
  const check=await start(mode,witnesses,fresh);
  const {slot,root}=check.observed;
  const replay=await renew([mode,...previous,...fresh,String(slot),root,...rest]);
  return finish(mode,check,replay,clock());
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  observedRenewal(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check observer pins, signed ancestry, previous receipt, time and continuation.');
    process.exitCode=2;
  });
}
