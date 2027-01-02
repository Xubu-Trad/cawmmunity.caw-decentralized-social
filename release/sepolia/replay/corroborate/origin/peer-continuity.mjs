// The outside record can reject a history. It cannot refresh itself, prove
// who held an old file or turn a historical root into weak subjectivity.
// Check any separately reserved recent client samples BEFORE the archive.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {networkInterfaces} from 'node:os';
import {heldSegment,signatureObserved} from '../witness.mjs';
import {provePair} from '../window.mjs';
import {route} from '../route.mjs';
import {shortPath} from './aligned.mjs';
import {clock,open,digest,beacon,stamp} from './collect.mjs';
import {replay} from './cold-holder.mjs';

const integer=n=>Number.isSafeInteger(n)&&n>0;
const period=n=>Math.floor(n/8192);
const historic='HISTORICAL_ONLY';
const historyLimit=4*8192;
const positiveTip=x=>x&&integer(x.slot)&&x.slot%32===0&&beacon(x.root);
const word=p=>typeof p==='string'&&p.length>0&&p.length<4096&&p!=='-';

export function split(args){
  const [scope,kind,margin,...all]=args;
  const live=scope==='current';
  assert((live||scope==='historical')&&['two-clients','local-pair','two-starts','cold-starts','parent-starts','payload-starts','outside-starts','standing-starts','control','trace'].includes(kind)&&
    (!live||kind==='two-clients'||kind==='local-pair'||kind==='two-starts'||kind==='cold-starts'||kind==='parent-starts'||kind==='payload-starts'||kind==='outside-starts'||kind==='standing-starts')&&/^[1-9][0-9]?$/.test(margin)&&Number(margin)<=60,
    'current comparisons require two outside observations');
  const count=kind==='trace'?0:kind==='two-clients'?16:kind==='standing-starts'?54:kind==='outside-starts'?48:kind==='payload-starts'?44:kind==='parent-starts'?40:kind==='cold-starts'?36:kind==='two-starts'?24:10;
  const data=all.splice(0,count);
  assert(data.length===count&&all.shift()==='earlier','outside arguments');
  const [peer,ps,time,short,ss,history,hs,marker,...steps]=all;
  assert([peer,short,history].every(word)&&/^[1-9][0-9]{9}$/.test(time)&&marker==='later'&&
    steps.length>=6&&steps.length<=33&&steps.length%3===0,'earlier and later arguments');
  const [end,slot,root]=steps.splice(-3);
  assert(end==='until'&&steps.length>=6&&/^[1-9][0-9]{6,8}$/.test(slot)&&
    Number(slot)%32===0&&beacon(root),'pin the expected tip separately');
  const pins=[ps,ss,hs,...data.filter((_,i)=>i%2)];
  const plan=[];
  let gaps=0;
  while(steps.length){
    const [dir,pin,proof]=steps.splice(0,3),gap=proof==='gap';
    assert(word(dir)&&!plan.some(k=>k.dir===dir),'unique station');
    if(gap){
      assert(!plan.at(-1)?.gap&&++gaps<=2,'unpaired gaps');
    }else pins.push(proof);
    pins.push(pin);
    plan.push({dir,pin,proof,gap});
  }
  assert(!plan.at(-1).gap&&pins.every(digest)&&new Set(pins).size===pins.length,
    'distinct outside pins and paired ending');
  return {live,mode:kind,error:Number(margin),data,peer,ps,received:Number(time),short,ss,history,hs,plan,expected:{slot:Number(slot),root}};
}

// Compare the clock on recorded observations even in historical mode.
// Adjacent observations must be ordered at the stated uncertainty. A gap is
// not a substitute for a missing paired sample. The caller pins the plan.
export function onward(prior,item,step,at,error){
  const older=prior.signedSlot,delta=item.signedSlot-older;
  const closed=prior.closedAt??prior.observedAt;
  assert(integer(at)&&integer(error)&&error<=60&&
    [older,prior.signatureSlot,prior.observedAt,item.observedAt,item.signedAt,item.signedSlot,
      item.signatureSlot,item.execution,item.participants,item.minimum].every(integer)&&
    integer(closed)&&closed>=prior.observedAt&&closed+error<item.observedAt-error&&item.observedAt<=item.signedAt&&item.signedAt<=at&&
    item.observedAt-error>=stamp(item.signedSlot)&&signatureObserved(item.signatureSlot,item.signedAt,error)&&
    item.signedAt+error<stamp(item.signedSlot)+3600&&item.signedAt-item.observedAt<=300,
    'sample clock or age');
  const span=step.gap?historyLimit:8191;
  assert(delta>0&&delta<=span&&item.signedSlot%32===0&&item.checkpoint===item.signedSlot&&
    item.observedAt+error<stamp(older)+span*12&&
    item.prior.slot===older&&item.prior.root===prior.signedRoot&&
    item.fingerprint===step.pin&&digest(step.pin)&&beacon(item.signedRoot)&&
    item.signedRoot!==prior.signedRoot&&beacon(item.stateRoot)&&beacon(item.parentHash)&&
    item.execution>prior.execution+2&&item.priorRoute.at(-1)===prior.execution+2&&
    item.priorRoute[0]===item.execution&&item.priorRoute.length<=5&&
    (step.gap?item.priorRoute.length>=3:item.priorRoute.length===2),
    'history substituted, recovery gap too long or paired window required');
  assert(item.signatureSlot>prior.signatureSlot&&item.signatureSlot>item.signedSlot&&
    item.rotations===period(item.signatureSlot)-period(older)&&item.rotations>=0&&item.rotations<=4&&
    item.minimum>=342&&item.minimum<=item.participants&&item.participants<=512,'committee');
}
export function bindPair(prior,item,s,step,error,at){
  assert(!step.gap&&digest(step.proof)&&s.scope===historic&&s.proofSha256===step.proof&&
    s.checkpoint===item.fingerprint&&s.proofs===4&&s.readersAgree===true&&
    s.earlierSlot===prior.signedSlot&&s.earlierRoot===prior.signedRoot&&
    s.height===item.execution&&s.slot===item.signedSlot&&s.stateRoot===item.stateRoot&&s.header===item.parentHash&&
    integer(s.observedAt)&&s.observedAt>=item.signedAt&&s.observedAt<=at&&
    s.observedAt+error<stamp(s.slot)+1800,'paired proof mismatch or late storage');
}

export function finish(prior,latest,early,begin,end,live,error,expected){
  assert(positiveTip(expected)&&expected.slot===prior.signedSlot&&expected.root===prior.signedRoot,
    'truncated or different terminal history');
  assert(integer(begin)&&integer(end)&&end>=begin&&integer(error)&&error<=60&&
    latest.proofs===4&&latest.readersAgree&&latest.checkpoint===prior.fingerprint&&
    latest.observedAt<=begin&&latest.slot===prior.signedSlot&&latest.header===prior.parentHash&&
    latest.stateRoot===prior.stateRoot&&latest.height===prior.execution,'terminal observation');
  let limit=stamp(prior.signedSlot)+1800-error;
  if(early){
    const {point,tip,mode,at,first}=early;
    assert(['two-clients','local-pair','two-starts','cold-starts','control'].includes(mode)&&
      (!live||mode==='two-clients'||mode==='local-pair'||mode==='two-starts'||mode==='cold-starts')&&
      point.slot+64===point.finalized&&point.finalized===tip.slot&&tip.slot===prior.signedSlot&&
      tip.root===prior.signedRoot&&tip.height===prior.execution&&tip.hash===prior.parentHash&&
      tip.stateRoot===prior.stateRoot&&tip.participants>=342&&tip.participants<=512,
      'earlier clients or later archive disagree');
    assert(integer(prior.observedAt)&&prior.observedAt<=prior.signedAt&&prior.signedAt<=latest.observedAt&&
      first-error>=stamp(tip.slot)&&first<=at&&signatureObserved(tip.signatureSlot,at,error)&&
      tip.signatureSlot>tip.slot&&tip.signatureSlot<prior.signatureSlot&&
      prior.signatureSlot-tip.signatureSlot<=64&&at+error<prior.observedAt-error,
      'ambiguous order or same signed update');
    limit=Math.min(limit,stamp(point.slot)+3600-error);
    if(mode==='cold-starts'){
      const {returnedAt,comparedAt,confirmed}=early;
      assert(digest(confirmed)&&Array.isArray(comparedAt)&&comparedAt.length===2&&
        integer(returnedAt)&&signatureObserved(tip.signatureSlot,returnedAt,error)&&at===Math.max(...comparedAt)&&
        comparedAt.every(x=>integer(x)&&x-error>returnedAt+error),'two restarts before archive');
      if(early.standingLine!==undefined){
        const s=early.standingLine;
        assert(early.outsideLine&&early.parentLine&&early.executionLine&&
          s.scope==='HELD_ORIGIN_REPLAY_ONLY'&&s.readersAgree===true&&digest(s.commitment)&&
          s.root===tip.root&&s.height===tip.height&&s.hash===tip.hash&&s.stateRoot===tip.stateRoot&&
          integer(s.signatureSlot)&&s.signatureSlot>tip.signatureSlot&&s.signatureSlot<prior.signatureSlot&&
          integer(s.at)&&stamp(s.signatureSlot)+error<=s.at&&s.at+2*error<prior.observedAt&&
          integer(s.expiresExclusive)&&s.expiresExclusive<=point.expires&&s.at<s.expiresExclusive,
          'third held root must precede a different archive update');
      }
      if(early.executionLine!==undefined){
        const q=early.executionLine;
        assert(early.parentLine&&q.retained===3&&q.high===tip.height&&integer(q.low)&&
          q.blocks===q.high-q.low+1&&q.blocks>=3&&q.blocks<=705&&digest(q.commitment)&&
          Number.isSafeInteger(q.withoutPayload)&&q.withoutPayload>=0&&
          q.blocks+q.withoutPayload<early.parentLine.headers&&integer(q.at)&&
          at+error<q.at-error&&q.at+error<prior.observedAt-error,'execution lines must predate archive');
      }
      if(early.parentLine!==undefined){
        const p=early.parentLine;
        assert(p.retainedPoints===6&&integer(p.oldest)&&p.newest===tip.slot&&integer(p.headers)&&
          Number.isSafeInteger(p.skipped)&&p.skipped>=0&&p.headers>=6&&p.headers<=769&&
          p.newest-p.oldest+1===p.headers+p.skipped&&p.newest-p.oldest<=768&&digest(p.line)&&
          p.boundaries===period(p.newest)-period(p.oldest)&&integer(p.at)&&
          at+error<p.at-error&&p.at+error<prior.observedAt-error,'parents must predate archive');
      }
    }
    if(mode==='two-starts'||mode==='cold-starts'){
      assert(early.error===error&&integer(point.expires)&&point.expires<=limit,
        'different clock margin or expiry');
      limit=early.standingLine?.expiresExclusive??point.expires;
    }
  }else assert(!live,'no current trace-only result');
  assert(latest.observedAt<limit&&(!live||end<limit),'stale comparison');
  return limit;
}

// Keep the existing CLI result unchanged. A returning holder can request
// the intermediate bindings from this same verification pass. Never accept
// a list of steps or a prior report supplied by a provider as a substitute.
export function run(args){return verifyPath(args,null)}
export async function withBindings(args){
  const bindings=[];
  const report=await verifyPath(args,bindings);
  return {report,bindings};
}
async function verifyPath(args,bindings){
  const a=split(args),began=clock(),{error,live}=a;
  assert(Object.values(networkInterfaces()).flat().every(i=>i.internal),'offline only');
  const standing=a.mode==='standing-starts',external=standing||a.mode==='outside-starts',execution=external||a.mode==='payload-starts';
  const early=a.mode==='trace'?null:(a.mode==='parent-starts'||execution)?
    await (await import('./parent-held.mjs')).withParents(a,began):
    a.mode==='cold-starts'?
    await (await import('./cold-starts.mjs')).beforeArchive(a,began):
    a.mode==='two-starts'?
    await (await import('./separate-starts.mjs')).outsideStarts(a.data,error,began,live):
    a.mode==='local-pair'?
    await (await import('./local-entry.mjs')).outsidePair(a.data,error,began,live):await shortPath(a,began);
  if(standing)assert(early?.standingLine?.readersAgree===true,'missing held origin');
  if(external)assert(early?.outsideLine?.entries>=6,'missing outside line');
  if(execution)assert(early?.executionLine?.retained===3,'both execution walks required');
  if(a.mode==='parent-starts'||execution)assert(early?.mode==='cold-starts'&&early.parentLine&&
    early.parentLine.retainedPoints===6,'both parent lines required');
  if(early)assert(early.tip.slot===a.expected.slot&&early.tip.root===a.expected.root,
    'recent samples reject the target before archive access');
  // Recheck the old signed block and its successor directly. Never accept
  // an exported pass or the archive's chosen first start as input.
  const peer=open(a.peer,a.ps,1024),bundle=open(a.short,a.ss),row=open(a.history,a.hs);
  if(standing)assert(peer.root!==early.standingLine.sourceRoot&&peer.slot!==early.standingLine.sourceSlot,
    'same starting point as the archive');
  const old=await replay(peer,a.received,error,bundle,row,false);
  const r=old.result;
  let prior={signedSlot:r.slot,signedRoot:r.root,signatureSlot:r.signatureSlot,
    observedAt:row.at,execution:r.height,parentHash:r.hash};
  let latest=null;
  let rotations=r.rotations;
  const path=[];
  for(const step of a.plan){
    const item=await heldSegment(join(step.dir,'checkpoint'),join(step.dir,'choice.json'),step.pin,
      {slot:prior.signedSlot,root:prior.signedRoot,height:prior.execution,hash:prior.parentHash});
    onward(prior,item,step,began,error);
    latest=null;
    if(!step.gap){
      latest=await provePair('verify',step.dir,[prior,item],route(2,2),step.proof);
      bindPair(prior,item,latest,step,error,began);
    }
    bindings?.push({slot:item.signedSlot,root:item.signedRoot,signature:item.signatureSlot,
      execution:item.execution,hash:item.parentHash,state:item.stateRoot,seen:item.observedAt,
      closed:latest?.observedAt??null,paired:!step.gap,priorSlot:prior.signedSlot,
      priorRoot:prior.signedRoot,rotations:item.rotations});
    path.push({slot:item.signedSlot,root:item.signedRoot,signatureSlot:item.signatureSlot,
      participants:item.participants,minimum:item.minimum,rotations:item.rotations,execution:item.execution,
      elapsedSlots:item.signedSlot-prior.signedSlot,headerCount:item.priorRoute.length,
      recordedAgeSeconds:item.signedAt-stamp(item.signedSlot),checkpoint:step.pin,storage:latest?.proofSha256??null});
    rotations+=item.rotations;
    // Preserve the first outside observation for finish(). A subsequent
    // storage proof cannot establish that the archive came second.
    prior={...item,closedAt:latest?.observedAt??item.signedAt};
  }
  const end=clock();
  const limit=finish(prior,latest,early,began,end,live,error,a.expected);
  return {schema:'caw/sepolia/held-continuity/1',network:11155111,
    scope:live?'TIMELY_COMPARISON_ONLY':historic,outside:a.mode,
    startingSlot:old.startingSlot,startingRoot:old.startingRoot,received:a.received,
    reportedAgeAtReceipt:a.received-stamp(old.startingSlot),uncertaintySeconds:error,
    earlierFinalized:old.original.slot,previousSigned:r.slot,earlierStorage:a.hs,
    linkedPeriods:rotations,oldPeriodFiles:0,path,
    finalized:prior.signedSlot,root:prior.signedRoot,height:latest.height,
    hash:latest.header,stateRoot:latest.stateRoot,
    recentStartingSlot:early?.point.slot??null,earlierSignature:early?.tip.signatureSlot??null,
    ...(early?.executionLine?{executionLine:early.executionLine,executionReplayed:false}:{}),
    ...(external?{outsideLine:early.outsideLine}:{}),
    ...(standing?{standingLine:early.standingLine}:{}),
    ...(early?.parentLine?{parentLine:early.parentLine}:{}),
    ...(early?.mode==='cold-starts'?{bothReopened:true,lastComparison:early.at}:{}),
    ...(a.mode==='two-starts'||early?.mode==='cold-starts'?{reportedCutoff:early.cut,retainedStarts:early.paths}:{}),
    recordedProofAgeSeconds:latest.observedAt-stamp(latest.slot),
    checkedAt:live?end:null,expiresExclusive:limit,archiveRequests:0,
    initialTrustEstablished:false,independentCustody:false,operatorIdentityVerified:false,
    holderCheckpointFileVerified:false,externalClockAuthenticated:false,offlineProofOfTLS:false,
    publicTransactions:false,signingEnabled:false,fundedDeployment:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  run(process.argv.slice(2)).then(s=>console.log(JSON.stringify(s,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check peer and local references, ordered transitions, age and storage windows.');
    process.exitCode=2;
  });
