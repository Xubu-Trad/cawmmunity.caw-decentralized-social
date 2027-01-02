// A returning reader compares a previously held pair against a replacement.
// The later archive may veto that history, never define the local source.
// No HTTP, policy discovery, acceptance of a previous report, or new trust.
import assert from 'node:assert/strict';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {clock,digest,encode,hash,open,stamp} from './collect.mjs';
import {decode} from '../../independent/anchor.mjs';
import {outsidePair} from './local-entry.mjs';
import {provenance} from './entry-proof.mjs';
import {continuity} from './prior-stop.mjs';
import {split,withBindings} from './peer-continuity.mjs';
import {compare,firstPoint,readPoint,usable} from './outside-return.mjs';
import {constraints,crossing} from './crossing.mjs';

const offline=()=>assert(Object.values(networkInterfaces()).flat().every(n=>n.internal),'disconnect first');
const positive=n=>Number.isSafeInteger(n)&&n>0;
const before=(a,b,e)=>positive(a)&&positive(b)&&a+e<b-e;
const decimal=s=>{
  assert(typeof s==='string'&&/^[1-9][0-9]{0,10}$/.test(s),'decimal field');
  return Number(s);
};
const period=s=>Math.floor(s/8192);
const filePins=row=>row.filter((_,i)=>i%2);
const rules=Object.freeze({additionalIndependentConfirmations:0,sourceIndependenceEstablished:false,
  initialTrustEstablished:false,timestampAuthenticated:false,independentCustody:false,
  provesContinuousBlockHistory:false,signingEnabled:false,publicTransactions:false,releaseEnabled:false});

export function fingerprint(error,pins){
  assert(positive(error)&&error<=60&&Array.isArray(pins)&&pins.length===5&&pins.every(digest)&&
    new Set(pins).size===5,'five different outside pins and one margin');
  return hash(encode({schema:'caw/sepolia/entry-mark/1',network:11155111,error,pins}));
}

// Take the source files from the caller, never paths in an archive.
// A mark is a checksum for a witness to hold, not an authenticated time.
async function source(files,e,start,fresh,requireOperators){
  assert(files.length===10,'provide five files with their separate pins');
  const mark=fingerprint(e,filePins(files));
  const policy=open(files[0],files[1],16384);
  provenance(policy,requireOperators);
  const seen=await outsidePair(files,e,start,fresh);
  const {held}=open(files[6],files[7],4096);
  assert(held.error===e&&held.at<seen.at,'prior reservation');
  return {...seen,point:{...seen.point,at:held.at},mark,purpose:policy.purpose};
}

export function receipt(early,mark,received,seen,now){
  const e=early.error;
  assert(digest(mark)&&mark===early.mark,'earlier file set differs');
  assert(positive(e)&&e<=60&&positive(now)&&before(early.at,received,e)&&before(received,seen,e)&&
    seen<=now&&positive(early.point.expires)&&received<early.point.expires,'missing, late or ambiguous outside receipt');
}

// Take only separately selected checkpoints from the two readers. A matching
// number without its beacon and execution binding cannot bridge the histories.
export function equalPoint(a,b){
  for(const k of ['slot','root','height','hash','stateRoot'])
    assert(a[k]!==undefined&&b[k]===a[k],'conflicting checkpoint '+k);
}

export function expectedEnd(early,retained,c,begin,end){
  const {tip,point,error,at}=early;
  assert(early.purpose==='local'&&positive(error)&&error<=60&&error===c.error&&
    tip.root===c.targetRoot&&tip.slot===c.target&&positive(tip.signatureSlot)&&
    tip.signatureSlot>tip.slot&&stamp(tip.signatureSlot)+error<=at&&
    before(at,c.seen,error)&&at<point.expires&&c.seen<=begin&&end>=begin,
    'outside return differs or was not first');
  equalPoint(tip,retained.later);
  // Equal signatures add no votes. A different signature may also cover the
  // same finalized header. In either case the outside pair is a veto only.
  assert(positive(retained.later.signature)&&retained.later.signature>tip.slot,
    'missing retained signature time');
  const until=Math.min(c.until,retained.latestUseExclusive,point.expires);
  usable(end,begin,until);
  return until;
}

function sections(args){
  const parts=[[]];
  for(const arg of args){
    assert(typeof arg==='string'&&arg.length>0&&arg.length<=4096,'malformed local choice');
    if(arg==='--')parts.push([]);
    else parts.at(-1).push(arg);
  }
  return parts;
}

export function plan(args){
  const [intro,past,...legs]=sections(args);
  const [mode,margin,mark,at,...rest]=intro;
  const live=mode==='current',error=decimal(margin);
  assert((live||mode==='historical')&&error<=60&&digest(mark)&&rest.length===(live?22:10),
    'current requires a second fresh pair');
  const first=rest.slice(0,10),last=rest.slice(12);
  const freshMark=live?rest[10]:null,freshReceived=live?decimal(rest[11]):null;
  assert(mark===fingerprint(error,filePins(first)),'outside mark mismatch');
  if(live){
    const a=filePins(first),b=filePins(last);
    assert(freshMark!==mark&&freshMark===fingerprint(error,b)&&before(decimal(at),freshReceived,error),
      'missing or reused outside receipt');
    assert(a[0]===b[0]&&new Set([...a,...b.slice(1)]).size===9,
      'preserve the agreed policy, renew both observations and both proofs');
  }
  assert(past&&legs.length>=1&&legs.length<=4,'one to four adjacent crossings');
  const trace=['historical','trace',margin,...past];
  const check=split(trace);
  const pins=[...filePins(first),...filePins(last).slice(1),check.ps,check.ss,check.hs,
    ...check.plan.flatMap(p=>p.gap?[p.pin]:[p.pin,p.proof])];
  const rounds=legs.map((part,index)=>{
    assert((part[0]==='pair'&&part.length===31)||(part[0]==='single'&&part.length===28),
      'link a pair or one observation before each crossing');
    const [kind,time,rootFile,priorPin,firstFile,startFile,earlierPin]=part.slice(0,-24);
    const values=part.slice(-24,-8),files=part.slice(-8);
    const cfg=constraints(values),announced=decimal(time);
    if(earlierPin)pins.push(earlierPin);
    pins.push(priorPin,cfg.pin,cfg.one,cfg.two);
    assert(cfg.c.error===error&&cfg.c.target%8192===0,'bound and first actual slot are fixed');
    assert(period(cfg.c.target)===period(check.expected.slot)+1+index,
      'missing, repeated or non-adjacent period');
    assert(before(check.received,announced,error)&&before(announced,cfg.announced,error),
      'outside announcements out of order');
    if(index)assert(values.slice(0,7).every((v,i)=>v===legs[0].slice(-24,-8)[i]),'changed older anchor');
    return {kind,announced,rootFile,priorPin,firstFile,startFile,earlierPin,values,files,cfg};
  });
  assert(pins.every(digest)&&new Set(pins).size===pins.length,'reused or absent external checksum');
  const target=rounds.at(-1).cfg.c;
  if(live)assert(before(freshReceived,target.seen,error)&&stamp(target.target)+error<=freshReceived,
    'late or premature return receipt');
  return {live,error,mark,received:decimal(at),first,freshMark,freshReceived,last,trace,check,rounds};
}

async function bridge(prior,leg,laterBytes,e){
  const {priorPin,announced,kind,rootFile,firstFile,startFile,earlierPin,cfg}=leg;
  assert(hash(laterBytes)===priorPin,'different observation before the change');
  const olderStart=readPoint(rootFile);
  const base={error:e,olderStart,olderRoot:prior.root,olderHeight:prior.height};
  if(kind==='pair'){
    const firstBytes=readPoint(firstFile),startBytes=readPoint(startFile);
    const {first,later,previous,laterEnded,rotations}=await compare({...base,firstBytes,startBytes,
      laterBytes,announced,mode:'historical',pin:earlierPin,expectedRoot:cfg.olderRoot});
    assert(!rotations.length&&previous.slot===prior.slot&&previous.hash===prior.hash&&
      first.signature>prior.signature&&before(prior.closed,decode(firstBytes).began,e),
      'unlinked or overlapping same-period pair');
    return {kind,first:first.slot,...later,closed:laterEnded};
  }
  const {a,old,prior:signed,first}=await firstPoint({...base,pin:priorPin,firstBytes:laterBytes});
  assert(old.slot===prior.slot&&old.hash===prior.hash&&a.root===cfg.olderRoot&&a.sig>prior.signature&&
    before(prior.closed,first.began,e)&&before(first.end,announced,e)&&announced+e<stamp(a.slot)+1800,
    'late or conflicting intermediate point');
  return {kind,slot:a.slot,root:a.root,height:signed.executionBlock,hash:signed.executionHash,
    stateRoot:signed.stateRoot,signature:a.sig,closed:announced};
}

async function extend(prior,leg,trusted,mode){
  const {cfg,values,files}=leg;
  const {c}=cfg,e=c.error;
  assert(c.first===trusted.slot&&c.firstRoot===trusted.root&&c.secondRoot===trusted.signedRoot&&
    c.blockHash===trusted.hash&&c.known===trusted.received&&c.second===trusted.finalized&&
    c.count===prior.changes+1&&period(prior.slot)+1===period(c.target),'unrelated source or skipped period');
  const packets=files.map(readPoint);
  const mid=await bridge(prior,leg,packets[1],e);
  const first=decode(packets[2]);
  assert(before(mid.closed,first.began,e)&&mid.height===cfg.olderHeight&&
    mid.signature<Number(first.update.data.signature_slot),'overlap or wrong height');
  const result=await crossing(mode,values,packets);
  const p=result.retained;
  equalPoint(mid,{...p.previous,stateRoot:result.priorStateRoot});
  assert(p.later.slot===c.target&&p.later.root===c.targetRoot&&
    before(prior.closed,p.firstEnded,e)&&result.downloads.agreedRotations.length===c.count,
    'same change or divergent tip');
  return {record:{link:mid.kind,leading:mid.first??null,prior:mid.slot,first:p.first.slot,
    firstRoot:p.first.root,receipt:cfg.announced,slot:p.later.slot,root:p.later.root,
    signature:p.later.signature,hash:p.later.hash,height:p.later.height,stateRoot:p.later.stateRoot,
    closed:p.laterEnded,changes:c.count},retained:p,until:result.latestUseExclusive};
}

// The historical trace is deliberately replayed before carrying it forward.
// No historical tip, however recent, can substitute for the fresh outside pair.
export async function audit(args){
  offline();
  const begin=clock();
  if(args[0]==='mark'){
    const [_,s,...files]=args,e=decimal(s);
    const early=await source(files,e,begin,true,true);
    const end=clock();
    offline();
    usable(end,begin,early.point.expires);
    return {scope:'FOR_SEPARATE_RETENTION_ONLY',mark:early.mark,slot:early.tip.slot,
      checkedAt:end,expiresExclusive:early.point.expires,...rules};
  }
  const {live,error,mark,received,first,freshMark,freshReceived,last,trace,check,rounds}=plan(args);
  const final=rounds.at(-1).cfg.c;
  if(live)usable(begin,final.seen,final.until);
  const early=await source(first,error,begin,false,live);
  const fresh=live?await source(last,error,begin,true,true):null;
  if(fresh){
    assert(fresh.tip.slot===final.target&&fresh.tip.root===final.targetRoot&&
      before(early.at,fresh.first,error),'fresh external conflict or late evidence');
    receipt(fresh,freshMark,freshReceived,final.seen,begin);
  }
  const trusted={...open(check.peer,check.ps,1024),received:check.received};
  const checked=await withBindings(trace);
  const {report:r,bindings}=checked;
  const held=continuity(early,checked,begin,clock(),false);
  const hit=bindings.find(x=>x.slot===early.tip.slot);
  receipt(early,mark,received,hit.seen,begin);
  const base={...trusted,finalized:r.earlierFinalized};
  assert(base.slot===r.startingSlot&&base.root===r.startingRoot&&base.received===r.received,
    'unmatched historical start');
  let prior={slot:r.finalized,root:r.root,height:r.height,hash:r.hash,stateRoot:r.stateRoot,
    closed:bindings.at(-1).closed,signature:held.terminalSignature,changes:r.linkedPeriods};
  const path=[];
  let lastStep;
  for(const leg of rounds){
    lastStep=await extend(prior,leg,base,live&&leg===rounds.at(-1)?'current':'historical');
    prior=lastStep.record;
    path.push(prior);
  }
  const end=clock();
  offline();
  assert(end>=begin,'clock rollback');
  const until=live?expectedEnd(fresh,lastStep.retained,final,begin,end):lastStep.until;
  return {schema:'caw/sepolia/entry-crossing/1',network:11155111,
    scope:live?'TIMELY_RETURN_COMPARISON_ONLY':'HISTORICAL_ONLY',originPolicy:early.purpose,
    uncertaintySeconds:error,reportedReceipt:received,priorSlot:held.priorSlot,
    earlierCaptureAge:held.priorAgeAtCapture,earlierSignature:held.priorSignature,
    receiptBeforeArchive:hit.seen-received-2*error,sameUpdateAtCommonStop:held.sameUpdateAtCommonStop,
    pairedSuccessors:held.pairedSuccessors,pairedThrough:held.terminalSlot,
    earlierChanges:held.fullPathRotations,observedTransitions:prior.changes,path,
    freshVetoChecked:!!fresh,returnReceipt:freshReceived,
    sameUpdateAtReturn:fresh?prior.signature===fresh.tip.signatureSlot:null,
    latestUseExclusive:until,checkedAt:live?end:null,...rules};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  audit(process.argv.slice(2)).then(r=>console.log(JSON.stringify(r,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check isolation, pins, prior observations, receipt order, linked periods and final age.');
    process.exitCode=2;
  });
}
