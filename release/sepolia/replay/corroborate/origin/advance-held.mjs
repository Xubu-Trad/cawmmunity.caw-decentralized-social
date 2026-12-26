// Bind a standing outside checkpoint to a new root *before* trusting a
// replacement checkpoint archive. Neither a client label nor a digest proves
// who controlled the machine or received a file at the claimed time.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {fields,tree} from '../../beacon/header.mjs';
import {decode} from '../../independent/anchor.mjs';
import {clock,stamp,open,store,hash,encode,digest} from './collect.mjs';
import {reference} from './holder-window.mjs';
import {agree} from './observers.mjs';
import {direct,second} from './cold-holder.mjs';
import {validate} from './advance-source.mjs';

const path=f=>fileURLToPath(new URL(f,import.meta.url));
const positive=n=>Number.isSafeInteger(n)&&n>0;
const fingerprint=x=>hash(encode(x));
const priorLife=86400;
const schema='caw/sepolia/before-archive/1';

export function sources(left,right,local){
  assert(typeof local==='boolean'&&left.source===(local?'holder-a':'publicnode')&&
    right.source===(local?'holder-b':'tenderly'),'source pair');
}

export function viaGeth(peer,left,right,point,local){
  sources(left,right,local);
  const records=[left,right].map(x=>({provider:x.source,roots:x.roots,blocks:x.blocks}));
  const wire=encode({parent:point.hash,head:left.head,peer,sources:records});
  assert(wire.length<1<<20,'packet size');
  const result=decode(execFileSync('go',['run','-mod=readonly',path('../lineage.go'),
    local?'--advance-local':'--advance-control'],{cwd:path('../../geth/'),input:wire,timeout:150000,
    env:{...process.env,GOFLAGS:'',GOWORK:'off',CGO_ENABLED:'0',GOTOOLCHAIN:'local',GOPROXY:'off'},
    maxBuffer:65536,killSignal:'SIGKILL',stdio:['pipe','pipe','pipe']}));
  assert.deepEqual(result,{stateRoot:point.stateRoot,height:point.height,slot:point.finalized,
    header:point.hash,nextSlot:point.slot,nextRoot:point.root,timestampWords:3,verifiedRoots:4},
    'execution readers disagree');
}

function dates(c,p,now,live){
  const {peer,left,right,received,error}=c;
  const began=Math.min(left.began,right.began);
  const collected=Math.max(left.at,right.at);
  const ends=Math.min(p.expires,stamp(peer.slot)+priorLife)-error;
  assert([error,received,now].every(positive)&&error<=60&&typeof live==='boolean'&&
    received-error>stamp(peer.finalized)&&received+error<stamp(p.slot)-error&&
    collected-began<=120&&began-error>=stamp(p.finalized)&&
    collected<ends&&collected<=now&&(!live||now<ends),'order, clock or age');
  return {began,collected,ends};
}

export async function pair(c,now,live){
  const {peer,left,right,local}=c;
  reference(peer);
  sources(left,right,local);
  const a=await validate(peer,left,now,live);
  const b=await validate(peer,right,now,live);
  assert.deepEqual(a,b,'conflicting histories');
  const {began,collected,ends}=dates(c,a,now,live);
  let signedRoot=null;
  if(local){
    const {start,tip}=agree(left.client,right.client,collected,now,!live);
    assert(start.root===a.root&&start.slot===a.slot&&tip.slot===a.finalized,'local headers');
    signedRoot=tip.root;
  }
  return {...a,began,collected,ends,signedRoot};
}

export function sealed(c,p,at){
  assert(c.local&&positive(at)&&p.collected+c.error<at-c.error&&at<p.ends,
    'preserve distinct observation before accepting proofs');
  return {schema,network:11155111,previous:fingerprint(c.peer),previousReceived:c.received,
    error:c.error,first:fingerprint(c.left),second:fingerprint(c.right),at,point:p};
}

export function original(c){
  const {prior,peer,local,error,received}=c;
  assert(fields(prior,'bootstrap early')||fields(prior,'bootstrap early transitions'),'original shape');
  if(local)assert(Object.hasOwn(prior,'transitions'),'original held proof bytes required');
  if(Object.hasOwn(prior,'transitions')){
    assert(Array.isArray(prior.transitions)&&prior.transitions.length<=1&&
      fingerprint(prior)===peer.checkpoint,'different sealed handover');
  }
  const {early}=prior;
  assert(positive(early.at)&&early.at-error>=stamp(peer.finalized)&&
    early.at+error<stamp(peer.slot)+3600&&early.at+error<received-error,'late outside proof');
}

export function checkBefore(c,p,now,live){
  const {next,local,seal,error}=c;
  assert(fields(next,'start frame transitions')&&Array.isArray(next.transitions)&&next.transitions.length<=1,
    'only signed inputs');
  original(c);
  const {frame}=next;
  assert(positive(frame.at)&&frame.at>=p.collected&&frame.at<=now&&frame.at<p.ends,'early or late finality sample');
  if(local){
    assert(seal&&seal.at+error<frame.at-error,'seal the independent observation first');
    assert.deepEqual(seal,sealed(c,p,seal.at),'wrong reservation or changed operator observations');
    assert(tree(frame.tip.data.finalized_header.beacon)===p.signedRoot,'locally observed finality differs');
  }else assert(seal===null,'public controls are never sealed');
  dates(c,p,now,live);
}

// The outgoing update can finalize an earlier slot than one or both
// bootstraps. Use a bridge only on the path that needs it. A newer bootstrap
// already in the incoming period must not consume the outgoing update twice.
export function forRoots(peer,p,transitions){
  const period=x=>Math.floor(x.slot/8192);
  const distance=period(p)-period(peer);
  assert((distance===0||distance===1)&&transitions.length>=distance&&transitions.length<=1,
    'missing or out-of-range rotation');
  if(!transitions.length)return {before:[],steps:[]};
  const step=transitions[0];
  assert(fields(step,'update bridge'),'rotation fields');
  const end=Number(step.update.data.finalized_header.beacon.slot);
  const need=end<(distance?peer:p).slot;
  assert(Number.isSafeInteger(end)&&end>0&&(need?fields(step.bridge,'root bootstrap'):
    step.bridge===null),'missing or unused bridge');
  const use=base=>[{update:step.update,bridge:end<base.slot?step.bridge:null}];
  return {before:use(peer),steps:distance?[]:use(p)};
}

export async function verify(c,live){
  const start=clock(),p=await pair(c,start,live);
  checkBefore(c,p,start,live);
  const {peer,prior,next,local}=c;
  const old=direct(peer,prior.bootstrap,prior.early,prior.transitions??[]);
  assert(old.slot===peer.finalized&&old.root===peer.signedRoot&&
    old.hash===peer.hash&&old.height===peer.height,'starting record differs');
  const {before,steps}=forRoots(peer,p,next.transitions);
  const advanced=direct(peer,prior.bootstrap,next.frame,before);
  const fresh=direct(p,next.start,next.frame,steps);
  assert(advanced.slot===p.finalized&&advanced.height===p.height&&advanced.hash===p.hash&&
    advanced.stateRoot===p.stateRoot&&advanced.signatureSlot>old.signatureSlot&&
    (!local||advanced.root===p.signedRoot),'advance is not the observed block');
  assert.deepEqual({...advanced,rotations:fresh.rotations},fresh,'new bootstrap diverges');
  viaGeth(peer,c.left,c.right,p,local);
  second(peer,prior.bootstrap,prior.early,prior.transitions??[],old,c.error);
  second(peer,prior.bootstrap,next.frame,before,advanced,c.error);
  second(p,next.start,next.frame,steps,fresh,c.error);
  const end=clock();
  assert(end>=start,'clock moved back');
  checkBefore(c,p,end,live);
  const packet={bootstrap:next.start,early:next.frame,transitions:steps};
  const subsequent=reference({network:peer.network,slot:p.slot,root:p.root,finalized:p.finalized,
    signedRoot:fresh.root,height:p.height,hash:p.hash,checkpoint:fingerprint(packet)});
  const report={schema:'caw/sepolia/checked-advance/1',
    scope:local?(live?'CURRENT_RELATIVE_TO_OUTSIDE_REFERENCE':'HISTORICAL_LOCAL_RECORDS'):
      (live?'PUBLIC_SOURCE_CONTROL_ONLY':'HISTORICAL_PUBLIC_CONTROL_ONLY'),
    network:peer.network,checkedAt:live?end:null,expiresExclusive:p.ends,previousSlot:peer.slot,
    previous:fingerprint(peer),slot:p.slot,root:p.root,signedSlot:fresh.slot,
    signedRoot:fresh.root,execution:fresh.height,hash:fresh.hash,signatureSlot:fresh.signatureSlot,
    participants:fresh.participants,rotations:advanced.rotations,newStartRotations:fresh.rotations,
    timestampWords:3,verifiedRoots:4,localClientSamples:local?2:0,readerAgreement:true,
    priorProofDigestChecked:Object.hasOwn(prior,'transitions'),archiveRequests:0,
    initialTrustEstablished:false,independentCustody:false,identityVerified:false,
    clockAuthenticated:false,publicTransactions:false,fundedDeployment:false,signingEnabled:false};
  return {report,subsequent,packet};
}

const get=(a,n,max)=>open(a[n],a[n+1],max);
export function config(args,fetching=false){
  const [op,date,uncertainty,...rest]=args;
  const local=['prepare','current','historical'].includes(op);
  const live=['prepare','current','control'].includes(op);
  const preparing=op==='prepare';
  const keep=!fetching&&op==='current'&&rest.length===13;
  assert((local||op==='control'||op==='historical-control')&&
    rest.length===(fetching?(local?10:8):preparing?7:local?(keep?13:12):10)&&
    /^[1-9][0-9]{9}$/.test(date)&&/^[1-9][0-9]?$/.test(uncertainty),'mode and timing');
  const pins=rest.slice(0,preparing?6:keep?12:rest.length).filter((_,n)=>n%2);
  assert(pins.every(digest)&&new Set(pins).size===pins.length,'different outside digests');
  const c={local,received:Number(date),error:Number(uncertainty),
    peer:reference(get(rest,0,1024)),left:get(rest,2,524288),right:get(rest,4,524288)};
  return {c,rest,preparing,live,keep};
}

export async function ready(c,rest,live){
  const {local}=c;
  // Reject a changed or expired reservation before reading the archive.
  const p=await pair(c,clock(),live);
  c.seal=local?get(rest,6,4096):null;
  if(local)assert.deepEqual(c.seal,sealed(c,p,c.seal.at),'retain both original observations');
  c.prior=get(rest,local?8:6,1048576);
  original(c);
  return p;
}

export async function run(args){
  const {c,rest,preparing,live,keep}=config(args);
  const {local}=c;
  if(preparing){
    const t=clock(),p=await pair(c,t,true);
    viaGeth(c.peer,c.left,c.right,p,true);
    const at=clock();
    assert(at>=t,'clock regression');
    const hold=sealed(c,p,at);
    return {scope:'RESERVED_BEFORE_SIGNED_PROOF',at,slot:p.slot,eligibleForFunding:false,
      pin:store(rest[6],encode(hold)),initialTrustEstablished:false};
  }
  await ready(c,rest,live);
  c.next=get(rest,local?10:8,1048576);
  const {report,subsequent,packet}=await verify(c,live);
  if(keep){
    const at=clock();
    assert(at>=report.checkedAt&&at<report.expiresExclusive&&at>packet.early.at+2*c.error,
      'expired or overlapping retention');
    const result=encode({previous:report.previous,at,error:c.error,subsequent,packet});
    assert(result.length<=1048576,'retention limit');
    return {...report,retained:store(rest[12],result),nextReference:fingerprint(subsequent),
      nextProof:subsequent.checkpoint,received:at,error:c.error};
  }
  return report;
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  run(process.argv.slice(2)).then(v=>console.log(JSON.stringify(v,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check outside reference, operator inputs, stored order, finality and time.');
    process.exitCode=2;
  });
}
