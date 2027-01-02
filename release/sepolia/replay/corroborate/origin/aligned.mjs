// Verify a short, separately selected starting view BEFORE touching the
// replacement archive. Compare two different signed updates only once both
// consensus paths and both execution bindings have been independently read.
// No online option, cached pass, provider selection, or wallet access.
import assert from 'node:assert/strict';
import {signatureObserved} from '../witness.mjs';
import {pathToFileURL} from 'node:url';
import {clock,stamp,beacon,digest,open,recover as fromExecution} from './collect.mjs';
import {match} from './header.mjs';
import {verifyOrigin} from './follow.mjs';
import {reserve} from './advance-first.mjs';
import {direct,second} from './cold-holder.mjs';
import {options,recover} from '../resume-gap.mjs';

const positive=x=>Number.isSafeInteger(x)&&x>0;
const period=x=>Math.floor(x/8192);
const modes=['control','two-clients'];
const limit=x=>positive(x)&&x<=60;

export function split(argv){
  const [intent,mode,seconds,...args]=argv;
  assert(['historical','current'].includes(intent)&&modes.includes(mode)&&
    /^[1-9][0-9]?$/.test(seconds)&&limit(Number(seconds)),'explicit scope and time uncertainty');
  const start=args.indexOf('against');
  assert(start===args.lastIndexOf('against')&&start===(mode==='control'?10:16),
    'supply complete outside inputs before the archive');
  const data=args.slice(0,start),live=intent==='current';
  const tail=[live?'current':'verify',...args.slice(start+1)];
  const parsed=options(tail);
  const pins=data.filter((x,i)=>i%2);
  assert(pins.every(x=>digest(x)&&!parsed.pins.has(x))&&new Set(pins).size===pins.length,
    'outside files must have their own fingerprints');
  return {live,mode,error:Number(seconds),data,tail};
}

// A late, missing or different reservation is never downgraded to a control.
export function reserved(mode,hold,point,tip,began,error){
  assert(modes.includes(mode)&&limit(error)&&positive(began),'outside mode');
  if(mode==='control'){assert.equal(hold,null);return}
  assert(hold.network===11155111&&hold.error===error&&positive(hold.at)&&
    hold.at+error<began-error&&hold.slot===point.slot&&hold.root===point.root&&
    hold.finalized===tip.slot&&hold.signedRoot===tip.root,'client selections changed or arrived too late');
}

export async function shortPath({live,mode,error,data},when){
  const files=data.slice();
  const pop=(limit)=>open(files.shift(),files.shift(),limit);
  let hold=null;
  if(mode==='two-clients'){
    const pa=files[1],pb=files[3],a=pop(65536),b=pop(65536);
    hold=pop(4096);
    assert.deepEqual(hold,reserve(a,pa,b,pb,error,hold.at,when,live),
      'outside reservation differs from client captures');
  }
  const origins=pop(4096),peer=pop(4096),raw=pop(),header=pop(16384),early=pop();
  assert(files.length===0);
  const point=await fromExecution(raw,origins,when,!live);
  const agreed=match(point,origins,peer,header,when,!live);
  assert.deepEqual(agreed,early.start.data.header.beacon,'canonical header');
  assert(early.at>=header.at,'header after signed sample');
  // Require a single exact target. A fresher finalized root is not a
  // substitute for the point reserved by the two observers.
  const js=await verifyOrigin(point,early,when,!live);
  const tip=direct(point,early.start,{at:early.at,tip:early.tip,execution:early.execution},early.steps);
  assert(js.signedSlot===tip.slot&&js.signedRoot===tip.root&&js.signatureSlot===tip.signatureSlot&&
    js.participants===tip.participants&&js.rotations===tip.rotations&&
    point.finalized===tip.slot&&point.height===tip.height&&point.hash===tip.hash&&
    point.stateRoot===tip.stateRoot,'first state differed');
  reserved(mode,hold,point,tip,raw.began,error);
  second(point,early.start,{at:early.at,tip:early.tip,execution:early.execution},early.steps,tip,error);
  return {point,tip,mode,error,at:early.at,first:raw.began};
}

export function convergence(input,chain,began,end,live){
  const {point,tip,mode,error,at,first}=input;
  assert(modes.includes(mode)&&limit(error)&&[first,at,began,end].every(positive)&&
    first<=point.at&&point.at<=at&&at<=began&&began<=end,'observation clock');
  assert(chain.schema==='caw/sepolia/reopened-after-gap/1'&&chain.network===11155111&&
    chain.initialTrustEstablished===false&&chain.independentCustody===false&&
    chain.publicTransactions===false&&chain.scope===(live?'RECENT_RELATIVE_TO_CALLER_ROOT':'HISTORICAL_ONLY')&&
    chain.checked.length>=1&&chain.checked.length<=4&&
    chain.checkpoints===chain.previous+1+chain.checked.length,'full retained history required');
  const target=chain.checked.at(-1),s=chain.latest;
  assert(target.pin===s.checkpoint&&digest(target.pin)&&digest(target.storage)&&
    target.storage===s.proofSha256&&s.scope===chain.scope&&s.proofs===4&&s.readersAgree===true,
    'paired result required');
  assert(point.slot+64===point.finalized&&point.finalized===tip.slot&&tip.slot%32===0&&
    beacon(point.root)&&beacon(tip.root)&&point.root!==tip.root&&
    tip.slot===target.slot&&target.slot===target.signedSlot&&target.root===tip.root&&
    s.slot===tip.slot&&beacon(point.hash)&&point.hash===tip.hash&&s.header===tip.hash&&
    tip.height===point.height&&tip.height===target.execution&&s.height===tip.height&&
    beacon(tip.stateRoot)&&s.stateRoot===tip.stateRoot&&point.stateRoot===tip.stateRoot,
    'different finalized beacon or execution state');
  // Two clocks and two observations. Sharing a signature is not a second
  // update. The older exact-same-update comparator remains available in bind.
  for(const x of [tip,target]){
    assert(positive(x.participants)&&x.participants>=342&&x.participants<=512&&
      positive(x.signatureSlot)&&x.signatureSlot>tip.slot,'invalid committee report');
  }
  assert(tip.signatureSlot<target.signatureSlot&&target.signatureSlot-tip.signatureSlot<=64&&
    tip.rotations===period(tip.signatureSlot)-period(point.slot)&&
    (tip.rotations===0||tip.rotations===1)&&
    target.fromGeth===period(target.signatureSlot)-1102,'unexpected signature or rotation order');
  const expires=Math.min(stamp(point.slot)+3600,stamp(tip.slot)+1800)-error;
  assert(positive(point.at)&&positive(target.observedAt)&&positive(s.observedAt)&&
    first-error>=stamp(tip.slot)&&signatureObserved(tip.signatureSlot,at,error)&&
    at+error<target.observedAt-error&&target.observedAt<=s.observedAt&&
    signatureObserved(target.signatureSlot,s.observedAt,error)&&s.observedAt<=began&&s.observedAt<expires&&
    (!live||end<expires),'ambiguous order or stale input');
  return {scope:live?'TIMELY_COMPARISON_ONLY':'HISTORICAL_ONLY',network:11155111,
    sources:mode==='two-clients'?'TWO_LOCAL_OBSERVATIONS_AND_PUBLIC_PROOFS':'PUBLIC_PROOFS_ONLY',
    outsideRoot:point.root,outsideSlot:point.slot,finalized:tip.slot,root:tip.root,
    height:tip.height,hash:tip.hash,stateRoot:tip.stateRoot,
    signatureSlots:[tip.signatureSlot,target.signatureSlot],
    participants:[tip.participants,target.participants],shortRotations:tip.rotations,
    archiveRotations:target.fromGeth,checkpoints:chain.checkpoints,
    archive:target.pin,storage:target.storage,uncertaintySeconds:error,expiresExclusive:expires,
    initialTrustEstablished:false,independentCustody:false,externalClockAuthenticated:false,
    operatorIdentityVerified:false,offlineProofOfTLS:false,publicTransactions:false,signingEnabled:false};
}

export async function run(args){
  const request=split(args),began=clock();
  const early=await shortPath(request,began);
  const later=await recover(request.tail,request.error);
  return convergence(early,later,began,clock(),request.live);
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  run(process.argv.slice(2)).then(s=>console.log(JSON.stringify(s,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check origin, observation order, pins, finality, state proofs and age.');
    process.exitCode=2;
  });
