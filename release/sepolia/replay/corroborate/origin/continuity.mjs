// Give an older independently retained checkpoint an explicit veto.
// Two routes must verify the same signed finality. The earlier beacon
// and execution anchors must both also be present in the resulting state.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
import {open,stamp,clock,timely,recover,digest,beacon,encode,store} from './collect.mjs';
import {verifyOrigin,reader} from './follow.mjs';
import {match} from './header.mjs';
import {lineage} from './lineage.mjs';
import {compare} from './observers.mjs';
import {rotate} from '../witness.mjs';
import {word,proveSlots} from '../../../observer/state.mjs';
import {fields} from '../../beacon/header.mjs';

const beaconHistory=['0x000f3df6d732807ef1319fb7b8bb8522d0beac02',
  '0xf57acd40259872606d76197ef052f3d35588dadf919ee1f0e3cb9b62d3f4b02c'];
const executionHistory=['0x0000f90827f1c53a10cb7a02335b175320002935',
  '0x6e49e66782037c0555897870e29fa5e552daf4719552131a0abce779daec0a5d'];
const schema='caw/sepolia/earlier-anchors/1';
const period=slot=>Math.floor(slot/8192);
const uint=n=>Number.isSafeInteger(n)&&n>0;
const record=(folder,name,sha,size)=>open(join(folder,name+'.json'),sha,size);

export function advance(prior,point,signed,checkedAt){
  assert([prior.signedSlot,prior.signatureSlot,prior.height,point.slot,point.height,
    point.finalized,point.at,checkedAt,signed.finalizedSlot,signed.signatureSlot,signed.executionBlock].every(uint),
    'bounded heights and clock');
  assert([prior.signedRoot,prior.head,point.root,point.hash,signed.finalizedBeaconRoot,
    signed.executionHash,signed.stateRoot].every(beacon),'root encoding');
  // Require one exact initial observation. A later update needs a new
  // comparison, never an automatic substitution for the first signed head.
  assert(point.at>checkedAt&&point.slot>prior.signedSlot&&point.height>prior.height&&
    point.root!==prior.signedRoot&&point.hash!==prior.head&&
    point.finalized===signed.finalizedSlot&&signed.signatureSlot>prior.signatureSlot&&
    signed.executionBlock===point.height&&signed.executionHash===point.hash&&
    signed.stateRoot===point.stateRoot,'old or competing observations');
  assert(signed.finalizedSlot-prior.signedSlot<=8191&&
    signed.executionBlock-prior.height<=8191,'outside both history windows');
}

export async function proveEarlier(prior,signed,request){
  // This profile requires an occupied slot immediately after the old beacon
  // block. Never guess a replacement timestamp or retry against another root.
  const time=stamp(prior.signedSlot+1),i=time%8191;
  const key=word(prior.height%8191);
  const at=await proveSlots(signed,request,...beaconHistory,[word(i),word(i+8191)]);
  assert.equal(at(word(i)),BigInt(time),'wrong beacon ring timestamp');
  assert.equal(word(at(word(i+8191))),prior.signedRoot,'different beacon ancestor');
  const el=await proveSlots(signed,request,...executionHistory,[key]);
  assert.equal(word(el(key)),prior.head,'different execution ancestor');
}

export async function anchors(prior,signed,data,since,when){
  assert(fields(data,'schema network at proof')&&data.schema===schema&&data.network===11155111&&
    uint(data.at)&&data.at>=since&&data.at<=when&&Array.isArray(data.proof)&&
    data.proof.length===2,'anchor packet');
  let index=0;
  await proveEarlier(prior,signed,async()=>data.proof[index++]);
  assert.equal(index,2);
}

export function freshness(point,since,at,when,error){
  assert([point.at,since,at,when].every(uint)&&since>=point.at&&at>=since&&when>=at&&
    Number.isSafeInteger(error)&&error>=0&&error<=60,'clock order or uncertainty');
  timely(point.slot,point.at,at+error);
  timely(point.slot,point.at,when+error);
  return stamp(point.slot)+3600-when-error;
}

// Signed heights in a report alone cannot establish this. Reopen all five
// inputs for each path and verify the earlier receipt against its own pins.
async function loadPair(dir,pins,transport,header,when,historical){
  const selected=record(dir,'origin',pins.observation);
  const checkpoint=await recover(selected,transport,when,historical);
  const outside=record(dir,'header',pins.header,16384);
  const fields=match(checkpoint,transport,header,outside,when,historical);
  const end=record(dir,pins.proofName,pins.beaconProof);
  assert.deepEqual(end.start.data.header.beacon,fields,'different beacon header');
  assert(outside.at<=end.at,'header must precede the signature check');
  const head=await verifyOrigin(checkpoint,end,when,historical);
  return {selected,checkpoint,end,head};
}

export async function priorHead(dir,pin,network,pk,source,hk,when){
  const receipt=record(dir,'when-recent',pin,16384);
  assert(receipt.schema==='caw/sepolia/independent-origin-check/1'&&receipt.network===11155111&&
    receipt.scope==='RECENT_RELATIVE_TO_EXTERNAL_PINS'&&receipt.originPolicy===pk&&receipt.headerPolicy===hk&&
    uint(receipt.checkedAt)&&receipt.checkedAt<=when,'prior source policy or receipt');
  const {checkpoint,end,head}=await loadPair(dir,{...receipt,proofName:'later'},network,source,when,true);
  assert.deepEqual(receipt.point,checkpoint,'prior point mismatch');
  assert.deepEqual(receipt.head,head,'prior signed history mismatch');
  timely(checkpoint.slot,checkpoint.at,receipt.checkedAt);
  assert(receipt.secondsRemaining===checkpoint.expires-receipt.checkedAt&&
    receipt.checkedAt>=end.at&&receipt.latest.signedRoot===head.signedRoot&&
    receipt.latest.signedSlot===head.signedSlot&&receipt.latest.signatureSlot===head.signatureSlot&&
    receipt.latest.observedAt<=receipt.checkedAt,'earlier observation');
  return {receipt,checkpoint,end,head};
}

export function throughPrevious(earlier,newer,steps){
  const from=period(earlier.checkpoint.slot),to=period(newer.head.signatureSlot);
  assert(Array.isArray(steps)&&to>=from&&to-from<=1&&steps.length===to-from,
    'missing or superfluous committee transition');
  const {active,rotations}=rotate(earlier.checkpoint,earlier.end.start,steps,newer.end.at);
  assert.equal(active.period,to,'wrong committee');
  const signed=active.verify(newer.end.tip,newer.end.execution,newer.end.at);
  advance(earlier.head,newer.checkpoint,signed,earlier.receipt.checkedAt);
  assert(newer.head.signedRoot===signed.finalizedBeaconRoot&&newer.head.participants===signed.participants&&
    newer.head.signatureSlot===signed.signatureSlot&&newer.head.head===signed.executionHash&&
    newer.head.height===signed.executionBlock,'histories disagree');
  return {signed,rotations};
}

export async function continuity(argv){
  const [command,scope,uncertainty,policyFile,policyPin,headerFile,headerPin,old,prior,dir,
    observation,header,beaconProof,parents,transition,anchor,...peers]=argv;
  const online=command==='--collect',observed=command==='observers';
  const historical=scope==='historical';
  assert((online||observed||command==='sample')&&(scope==='current'||historical)&&
    !(online&&historical)&&/^(0|[1-9]|[1-5][0-9]|60)$/.test(uncertainty)&&
    argv.length===(observed?20:16)&&[policyPin,headerPin,prior,observation,header,beaconProof,parents].every(digest),
    'separate previous receipt, exact proof inputs, uncertainty and policy');
  const when=clock(),error=Number(uncertainty);
  const network=open(policyFile,policyPin,4096),source=open(headerFile,headerPin,4096);
  const earlier=await priorHead(old,prior,network,policyPin,source,headerPin,when);
  const fresh=[policyFile,policyPin,join(dir,'origin.json'),observation,headerFile,headerPin,
    join(dir,'header.json'),header,join(dir,'short.json'),beaconProof];
  // The observer mode has no switch allowing a missing source. A two-provider
  // collection alone never yields a two-observer result.
  const observedPair=observed?await compare([scope,...peers,...fresh]):null;
  const newer=await loadPair(dir,{observation,header,beaconProof,proofName:'short'},network,source,when,historical);
  const {checkpoint:point,head}=newer;
  assert(newer.selected.began>earlier.receipt.checkedAt,'new observation began too early');
  const steps=transition==='-'?[]:record(dir,'transition',transition);
  const {signed,rotations}=throughPrevious(earlier,newer,steps);
  const path=lineage(record(dir,'parents',parents,131072),{...point,
    exactFinalizedSlot:point.finalized,exactFinalizedRoot:head.signedRoot},head);
  if(observed){
    assert(observedPair.root===point.root&&observedPair.slot===point.slot&&
      observedPair.exactFinalizedRoot===head.signedRoot&&observedPair.executionHash===point.hash,
      'outside observer disagreement');
    const [a,pa,b,pb]=peers;
    for(const sample of [open(a,pa,65536),open(b,pb,65536)]){
      assert(sample.began-error>earlier.receipt.checkedAt&&
        sample.at+error<newer.selected.began-error,'overlapping observation windows');
    }
  }
  let held;
  if(online){
    assert(anchor==='-'&&transition!=='','explicit new observation');
    const proof=[];
    await proveEarlier(earlier.head,signed,async(method,args)=>{
      const result=await reader(method,args);
      proof.push(result);return result;
    });
    held={schema,network:11155111,at:clock(),proof};
  }else held=record(dir,'carry',anchor);
  await anchors(earlier.head,signed,held,newer.end.at,clock());
  const done=clock();
  assert(done>=when&&held.at<=done,'clock rollback');
  const left=freshness(point,newer.end.at,held.at,historical?held.at:done,error);
  const seal=online?store(join(dir,'carry.json'),encode(held)):anchor;
  return {schema:'caw/sepolia/checkpoint-continuity/1',network:11155111,
    scope:historical?'HISTORICAL_ONLY':'RECENT_RELATIVE_TO_PRIOR_AND_CURRENT_PINS',
    inputs:{policyPin,headerPin,prior,observation,header,beaconProof,parents,transition,anchor:seal},
    observers:observedPair?.observations??[],uncertaintySeconds:error,previous:earlier.head,
    olderWindowExpired:point.at>earlier.checkpoint.expires,point,head,path,
    verifiedByEarlierCommitteePath:true,additionalCommitteeTransitions:rotations.length,
    earlierBeaconAndExecutionProved:true,archiveSummaryUsedForFinality:false,
    ...(historical?{}:{checkedAt:done,secondsRemainingWithMargin:left}),
    initialTrustEstablished:false,observerIdentitiesProved:false,independentCustody:false,
    independentOperationProved:false,fundedDeployment:false,publicTransactions:false,signingEnabled:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  continuity(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check old and current proofs, separate pins, time, rotations and both histories.');
    process.exitCode=2;
  });
}
