// Reopen a public root observed by a different reader. This is an extra
// veto. It cannot prove who controls a node, an account or a clock.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {fields} from '../../beacon/header.mjs';
import {word,proveSlots} from '../../../observer/state.mjs';
import {rotate} from '../witness.mjs';
import {open,digest,encode,store,stamp,clock} from './collect.mjs';
import {reader,bootstrap} from './follow.mjs';
import {matchReport} from './public-values.mjs';
import {continuity,priorHead,freshness} from './continuity.mjs';
import {joined,confirmPrior} from './joined.mjs';

const address='0x000f3df6d732807ef1319fb7b8bb8522d0beac02';
const code='0xf57acd40259872606d76197ef052f3d35588dadf919ee1f0e3cb9b62d3f4b02c';
const period=n=>Math.floor(n/8192);
const uint=n=>Number.isSafeInteger(n)&&n>0;
const file=(d,n,pin)=>open(join(d,n+'.json'),pin);

export function constraint(peer,path,old,posted,first,began){
  const result=matchReport(path,old,peer);
  const error=first.uncertaintySeconds;
  assert([posted,old.checkedAt,began,first.point.at,first.head.signedSlot,peer.slot].every(uint)&&
    Number.isSafeInteger(error)&&error>=0&&error<=60&&first.network===11155111&&
    uint(old.head.signatureSlot)&&old.head.signatureSlot>peer.finalized&&
    posted-error>stamp(old.head.signatureSlot)&&posted+error<began-error&&began<=first.point.at&&
    first.point.slot>peer.finalized&&first.head.signedSlot-peer.slot<=8191&&
    period(old.point.slot)===period(peer.slot)&&period(peer.slot)===period(old.head.signatureSlot),
    'late, stale or unsupported peer reference');
  assert.deepEqual(first.previous,old.head,'unrelated earlier head');
  assert(first.verifiedByEarlierCommitteePath&&first.earlierBeaconAndExecutionProved,
    'missing earlier proof');
  // The successor may skip slots. Read its actual slot from the already
  // checked parent sequence. An empty slot is not a beacon block.
  const k=path.headers.findIndex(x=>Number(x.slot)===peer.slot);
  assert(k>0&&path.headers[k-1].parent_root===peer.root,'missing successor');
  const child=Number(path.headers[k-1].slot);
  assert(uint(child)&&child>peer.slot&&child<=peer.finalized,'wrong successor');
  return {child,links:result.parentLinks,localAndPeerReceiptEqual:result.sameCheckpointDigest};
}

function verifyFrom(peer,start,steps,raw,head){
  const {active,rotations}=rotate(peer,start,steps,raw.at);
  assert.equal(period(head.signatureSlot)-period(peer.slot),rotations.length,'rotation count');
  const signed=active.verify(raw.tip,raw.execution,raw.at);
  assert(signed.finalizedSlot===head.signedSlot&&signed.finalizedBeaconRoot===head.signedRoot&&
    signed.signatureSlot===head.signatureSlot&&signed.participants===head.participants&&
    signed.executionBlock===head.height&&signed.executionHash===head.head&&
    signed.executionTime===stamp(head.signedSlot-1),'peer fork');
  return signed;
}

export async function confirmRoot(peer,child,signed,data,since,now){
  assert(fields(data,'proof at')&&[data.at,since,now,child,peer.slot,signed.finalizedSlot].every(uint)&&
    since<=data.at&&data.at<=now&&child>peer.slot&&child<signed.finalizedSlot&&
    signed.finalizedSlot-peer.slot<=8191,'prior root proof window');
  const time=stamp(child),i=time%8191;
  const at=await proveSlots(signed,async()=>data.proof,address,code,[word(i),word(i+8191)]);
  assert.equal(at(word(i)),BigInt(time),'history timestamp differs');
  assert.equal(word(at(word(i+8191))),peer.root,'prior root not in newer state');
}

export async function check(argv){
  const [cmd,peerPath,peerPin,published,headers,headersPin,startPin,proofPin,split,...stack]=argv;
  const repeat=stack[0]==='renew-observers';
  const policy=repeat?stack.slice(1,7):[];
  const args=repeat?stack.slice(7):stack;
  const live=cmd==='collect',long=cmd==='joined',marker=args.indexOf('--');
  const end=long?marker:args.length;
  assert(['collect','short','joined'].includes(cmd)&&split==='--current-inputs'&&
    (!repeat||args[0]==='observers')&&
    (long?marker>0:marker===-1)&&end===(args[0]==='sample'?16:20)&&
    ['sample','observers'].includes(args[0])&&['historical','current'].includes(args[1])&&
    [peerPin,headersPin].every(digest)&&/^[1-9][0-9]{9}$/.test(published)&&
    (live?startPin==='-'&&proofPin==='-'&&args[1]==='current':[startPin,proofPin].every(digest)),
    'exact prior and outside inputs required');
  const before=clock();
  const peer=open(peerPath,peerPin,2048),path=open(headers,headersPin,131072);
  const [,mode,,config,pk,header,hk,old,prior,folder,observation,,short,,transition]=args;
  const first=await continuity(args.slice(0,end));
  const earlier=await priorHead(old,prior,open(config,pk,4096),pk,open(header,hk,4096),hk,before);
  const saved=earlier.receipt;
  const previousPair=await confirmPrior(policy,saved,first,old,[
    config,pk,join(old,'origin.json'),saved.observation,header,hk,
    join(old,'header.json'),saved.header]);
  const selected=file(folder,'origin',observation);
  const {child,links,localAndPeerReceiptEqual}=constraint(peer,path,earlier.receipt,
    Number(published),first,selected.began);
  const start=live?await bootstrap(peer):file(folder,'outside',startPin);
  // Authenticate the reported old finality from the outside bootstrap,
  // then follow that same committee (and the exact transition if needed).
  verifyFrom(peer,start,[],earlier.end,earlier.head);
  const steps=transition==='-'?[]:file(folder,'transition',transition);
  const raw=file(folder,'short',short);
  const signed=verifyFrom(peer,start,steps,raw,first.head);
  const i=stamp(child)%8191;
  const proof=live?{proof:await reader('eth_getProof',[address,[word(i),word(i+8191)],
    {blockHash:signed.executionHash,requireCanonical:true}]),at:clock()}:file(folder,'held-proof',proofPin);
  const completion=clock();
  await confirmRoot(peer,child,signed,proof,raw.at,completion);
  const full=long?await joined(stack):null;
  if(full){
    for(const key of ['scope','inputs','head','point','previous','observers','path'])
      assert.deepEqual(first[key],full.initial[key],'joined observation changed');
    assert.equal(full.renewal.previousReceipt,prior,'joined predecessor');
    assert.deepEqual(full.earlierObserverEvidence??null,previousPair,'prior observers changed');
  }
  const now=clock(),current=mode==='current';
  assert(now>=completion&&completion>=before,'clock rollback');
  const left=freshness(first.point,raw.at,proof.at,current?now:proof.at,first.uncertaintySeconds);
  if(current)assert(left>0&&now>=(long?full.checkedAt:first.checkedAt),'expired during verification');
  const pins=live?[store(join(folder,'outside.json'),encode(start)),
    store(join(folder,'held-proof.json'),encode(proof))]:[startPin,proofPin];
  const report={schema:'caw/sepolia/peer-veto/1',network:11155111,
    scope:current?'RECENT_RELATIVE_TO_CALLER_PINS':'HISTORICAL_ONLY',
    previous:prior,external:peerPin,published:Number(published),earlierHeaders:headersPin,
    bootstrap:pins[0],proof:pins[1],continuity:first.inputs,
    earlierSlot:peer.slot,successor:child,earlierSignedSlot:peer.finalized,
    earlierHeight:peer.height,links,localAndPeerReceiptEqual,
    freshStart:first.point.slot,firstSignedSlot:first.head.signedSlot,
    firstSignedRoot:first.head.signedRoot,execution:first.head.head,height:first.head.height,
    participants:first.head.participants,signatureSlot:first.head.signatureSlot,
    rotations:steps.length,earlierCommitteeReplayed:true,earlierRootInLaterState:true,
    earlierSignedRootAndExecutionProved:true,firstLinks:first.path.parentLinks,
    longHistoryRechecked:long,observerInputs:first.observers.length,
    ...(previousPair?{priorObservations:previousPair.observations}:{}),
    ...(long?{laterSlot:full.renewal.accepted.head.signedSlot,
      laterExecution:full.renewal.accepted.head.head,checkpoints:full.renewal.accepted.checkpoints,
      nextCheckpoint:full.renewal.accepted.latest.checkpoint}:{}),
    ...(current?{checkedAt:now,expires:first.point.expires,remainingWithMargin:left}:{}),
    externalClockProved:false,remoteCheckpointReplayed:false,peerIdentityProved:false,
    initialTrustEstablished:false,independentCustody:false,independentOperationProved:false,
    publicTransactions:false,signingEnabled:false,fundedDeployment:false};
  return long?{report,receipt:full.renewal.accepted}:report;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  check(process.argv.slice(2)).then(v=>console.log(JSON.stringify(v,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check the prior acceptance, outside reference, signatures, history rings and time.');
    process.exitCode=2;
  });
}
