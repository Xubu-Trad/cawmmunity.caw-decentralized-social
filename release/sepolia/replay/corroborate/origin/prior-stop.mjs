// An independent, earlier checkpoint is a veto on an otherwise valid
// replacement. It is never a second vote or a shortcut to the live path.
import assert from 'node:assert/strict';
import {signatureObserved} from '../witness.mjs';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {clock,stamp,digest,beacon} from './collect.mjs';
import {shortPath} from './aligned.mjs';
import {split,withBindings} from './peer-continuity.mjs';

const positive=n=>Number.isSafeInteger(n)&&n>0;
const period=slot=>Math.floor(slot/8192);

export function inputs(argv){
  const [mode,type,uncertainty,...args]=argv;
  const live=mode==='current';
  assert((live||mode==='historical')&&['two-clients','control'].includes(type),'scope');
  const at=args.indexOf('against');
  assert(at===args.lastIndexOf('against')&&at===(type==='control'?10:16),'prior observation');
  const data=args.slice(0,at),rest=[mode,...args.slice(at+1)];
  const plan=split(rest);
  assert(String(plan.error)===uncertainty&&plan.plan.length>=2,'same clock bound and successor required');
  assert(!live||type==='two-clients'&&plan.mode==='standing-starts','full live evidence required');
  const pins=[plan.ps,plan.ss,plan.hs,...plan.data.filter((_,i)=>i%2),
    ...plan.plan.flatMap(row=>row.gap?[row.pin]:[row.pin,row.proof]),...data.filter((_,i)=>i%2)];
  assert(pins.every(digest)&&new Set(pins).size===pins.length,'separate earlier inputs');
  // A returning observer's checkpoint may now be historical. Its age at
  // acquisition is verified by the earlier path and is checked again below.
  return {earlier:{mode:type,live:false,error:plan.error,data},rest,live};
}

export function continuity(earlier,{report,bindings},begin,end,live){
  const {point,tip,first,at,error:e}=earlier;
  assert([first,at,e,begin,end,tip.slot,tip.signatureSlot,tip.height,point.slot,point.at].every(positive)&&
    e<=60&&e===report.uncertaintySeconds&&first<=point.at&&point.at<=at&&at<=begin&&begin<=end,
    'uncertain observation time');
  assert(point.slot+64===tip.slot&&point.finalized===tip.slot&&tip.slot%32===0&&
    point.height===tip.height&&point.hash===tip.hash&&point.stateRoot===tip.stateRoot&&
    [point.root,tip.root,tip.hash,tip.stateRoot].every(beacon)&&point.root!==tip.root&&
    positive(tip.participants)&&tip.participants>=342&&tip.participants<=512&&
    tip.signatureSlot>tip.slot&&first-e>=stamp(tip.slot)&&signatureObserved(tip.signatureSlot,at,e)&&
    at+e<Math.min(stamp(point.slot)+3600,stamp(tip.slot)+1800),'prior observation too old or different');
  assert(report.network===11155111&&report.initialTrustEstablished===false&&
    report.independentCustody===false&&report.publicTransactions===false&&
    report.signingEnabled===false&&report.path.length===bindings.length&&
    report.scope===(live?'TIMELY_COMPARISON_ONLY':'HISTORICAL_ONLY')&&
    (!live||earlier.mode==='two-clients'&&report.outside==='standing-starts'),
    'no downgrade to a historical observation');
  const i=bindings.findIndex(b=>b.slot===tip.slot);
  assert(i>=0&&i<bindings.length-1&&bindings.filter(b=>b.slot===tip.slot).length===1,
    'missing earlier stop or missing successor');
  const hit=bindings[i],last=bindings.at(-1);
  assert(hit.paired&&hit.root===tip.root&&hit.hash===tip.hash&&hit.state===tip.stateRoot&&
    hit.execution===tip.height&&positive(hit.seen)&&positive(hit.closed)&&
    at+e<hit.seen-e&&hit.seen<=hit.closed&&hit.closed<=begin,
    'earlier proof disagrees, lacks storage or came too late');
  let rotations=0;
  for(let k=i+1;k<bindings.length;k++){
    const a=bindings[k-1],b=bindings[k];
    assert([a.slot,a.signature,a.closed,b.slot,b.signature,b.seen,b.closed].every(positive)&&
      b.paired&&b.priorSlot===a.slot&&b.priorRoot===a.root&&b.slot>a.slot&&
      b.signature>Math.max(b.slot,a.signature,tip.signatureSlot)&&b.execution>a.execution&&
      b.root!==a.root&&a.closed+e<b.seen-e&&b.seen<=b.closed&&b.closed<=begin&&
      b.rotations===period(b.signature)-period(a.slot),'ambiguous or unpaired successor');
    rotations+=b.rotations;
  }
  assert(last.slot===report.finalized&&last.root===report.root&&last.hash===report.hash&&
    last.state===report.stateRoot&&last.execution===report.height&&
    positive(report.expiresExclusive)&&report.expiresExclusive<=stamp(last.slot)+1800-e&&
    last.closed<report.expiresExclusive&&(!live||end<report.expiresExclusive),'conflict or expired result');
  return {schema:'caw/sepolia/prior-stop/1',scope:report.scope,network:11155111,
    priorSource:earlier.mode,terminalSource:report.outside,uncertaintySeconds:e,
    priorOrigin:point.slot,priorSlot:tip.slot,priorRoot:tip.root,priorSignature:tip.signatureSlot,
    priorAgeAtCapture:at-stamp(tip.slot),priorToArchiveSeconds:hit.seen-at,
    sameUpdateAtCommonStop:hit.signature===tip.signatureSlot,
    countsAsAdditionalConfirmation:false,pairedSuccessors:bindings.length-i-1,successorRotations:rotations,
    fullPathRotations:report.linkedPeriods,terminalSlot:last.slot,terminalRoot:last.root,
    terminalSignature:last.signature,height:last.execution,hash:last.hash,stateRoot:last.state,
    terminalAgeAtCapture:last.closed-stamp(last.slot),expiresExclusive:report.expiresExclusive,
    checkedAt:live?end:null,initialTrustEstablished:false,independentCustody:false,
    operatorIdentityVerified:false,externalClockAuthenticated:false,publicTransactions:false,
    signingEnabled:false,release:false};
}

export async function compareStops(argv){
  assert(Object.values(networkInterfaces()).flat().every(i=>i.internal),'offline only');
  const {earlier,rest,live}=inputs(argv),begin=clock();
  // Reopen the separately kept source, execution proof, header, committee,
  // and signed observation in both readers before touching the replacement.
  const original=await shortPath(earlier,begin);
  const checked=await withBindings(rest);
  return continuity(original,checked,begin,clock(),live);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  compareStops(process.argv.slice(2)).then(r=>console.log(JSON.stringify(r,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check the earlier root, independent records, paired successor, clock and terminal pins.');
    process.exitCode=2;
  });
