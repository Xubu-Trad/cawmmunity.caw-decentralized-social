// Continue a checked five-observation history after an extended outage.
// The gap uses full execution history proofs under the old signed root.
// It can never replace the later paired state check.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdirSync,mkdtempSync,rmdirSync,unlinkSync,writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {checkedWindows,checkedWindow} from './window.mjs';
import {derive,next} from './advance.mjs';
import {run as observe,verify} from './witness.mjs';
import {snapshot} from '../independent/acquire.mjs';

const genesis=1655733600,slots=8192,span=8191;
const sha=v=>createHash('sha256').update(v).digest('hex');
const json=x=>Buffer.from(JSON.stringify(x)+'\n');
const stamp=s=>genesis+12*s;
const clock=()=>Math.floor(Date.now()/1000);
const pin=d=>typeof d==='string'&&/^[0-9a-f]{64}$/.test(d);
const save=(p,b)=>writeFileSync(p,b,{flag:'wx',flush:true,mode:0o600});
const quiet={initialTrustEstablished:false,independentCustody:false,
  distinctOperatorsProved:false,offlineProofOfTLS:false,fundedDeployment:false,
  signingEnabled:false,publicTransactions:false};

export function inputs(argv){
  // Use exactly the prefix understood by replacement.mjs 5 retained-verify.
  // All pins come from the caller. There is no automatic source failover.
  const [mode,policy,...rest]=argv;
  assert(['--gap','--follow','verify','current'].includes(mode),'mode');
  assert(['panda','tenderly'].includes(policy),'choose the follow-up execution service');
  const live=mode.startsWith('--');
  const fresh=live?rest.shift():null;
  const old=rest.splice(0,15);
  assert(old.length===15&&old.every(x=>typeof x==='string'&&x.length),'exactly five old points');
  const [source,history]=old;
  const gapOnly=mode==='--gap';
  if(gapOnly)assert.equal(policy,'panda','gap collection uses the original archive');
  assert(rest.length===(gapOnly?0:live?2:5)&&
    rest.every(x=>typeof x==='string'&&x.length),'complete recovery pair');
  const [gap,six,folder,seven,proof]=rest;
  const digests=[3,5,7,8,10,11,13,14].map(i=>old[i]);
  if(!gapOnly)digests.push(six);
  if(!live)digests.push(seven,proof);
  assert(digests.every(pin)&&new Set(digests).size===digests.length,'distinct outside fingerprints');
  const dirs=[2,4,6,9,12].map(i=>old[i]);
  if(!gapOnly)dirs.push(gap);
  dirs.push(live?fresh:folder);
  assert(dirs.every(x=>typeof x==='string'&&x.length)&&new Set(dirs.map(x=>resolve(x))).size===dirs.length,
    'distinct observation directories');
  return {mode,policy,online:live,fresh,source,history,old,gap,six,folder,seven,proof,digests};
}

export function mayCollect(slot,observed,now){
  assert([slot,observed,now].every(Number.isSafeInteger)&&slot>0&&slot%32===0&&
    observed>=stamp(slot)&&now>=observed&&now-stamp(slot)<4*slots*12,'outside catch-up period');
}

export function gapCheck(base,choice,item){
  next(base,choice,item);
  const route=item.priorRoute;
  assert(route.length>=2&&route.length<=5&&route[0]===item.execution&&
    route.every((x,i)=>Number.isSafeInteger(x)&&x>=choice.child&&
      (i===0||x===Math.max(choice.child,route[i-1]-span)))&&
    route.slice(0,-1).every(x=>x>choice.child),'history interval');
  assert(item.checkpoint>base.signedSlot&&item.checkpoint-base.signedSlot<=4*slots&&
    item.signatureSlot>item.signedSlot&&item.signedSlot>=item.checkpoint,'consensus interval');
  const first=Math.floor(base.signedSlot/slots),last=Math.floor(item.signatureSlot/slots);
  assert(last>=first&&last-first<=4&&item.rotations.length===last-first&&
    item.rotations.every((r,i)=>r.from===first+i&&r.to===first+i+1),'committee continuity');
  assert(item.observedAt>=stamp(item.checkpoint)&&item.observedAt<=stamp(item.checkpoint)+3600,
    'gap observation time');
}

export function pairCheck(earlier,result,mode,now){
  assert(result.earlierSlot===earlier.signedSlot&&result.earlierRoot===earlier.signedRoot&&
    result.slot>earlier.signedSlot+1&&result.slot-earlier.signedSlot<=span&&
    result.observedAt>earlier.observedAt&&result.observedAt<=now&&
    result.proofs===4&&result.readersAgree===true,'follow-up mismatch');
  const current=mode!=='verify';
  assert.equal(result.scope,current?'RECENT_RELATIVE_TO_CALLER_ROOT':'HISTORICAL_ONLY');
  const age=now-stamp(result.slot);
  assert(age>=0&&(!current||age<=3600),'stale follow-up');
}

async function origin(options){
  const verified=await checkedWindows(['verify',...options.old],5);
  const {report,original,last,lastPath}=verified;
  assert(report.checkpoints===5&&report.windows.length===3&&report.latestFingerprint===last.fingerprint&&
    last.fingerprint===options.old[13]&&last.verifiedAncestry&&last.signaturesAgree,'retained chain');
  // Reconstruct from the signed tip, never a progress report or supplied
  // continuation policy. Position five used Tenderly. The older-state span
  // explicitly returns to the caller's original execution archive.
  assert.equal(original.execution,'https://rpc.sepolia.ethpandaops.io','original source required');
  const choice=derive(original,last,lastPath);
  return {report,last,choice};
}

async function capture({history,fresh},previous,choice){
  mayCollect(previous.signedSlot,previous.observedAt,clock());
  mkdirSync(fresh,{mode:0o700});
  const file=join(fresh,'choice.json');
  save(file,json(choice));
  const item=await observe(['--online',file,history,join(fresh,'checkpoint')]);
  gapCheck(previous,choice,item);
  return {schema:'caw/sepolia/catch-up-intermediate/1',scope:'AWAITING_PAIRED_FOLLOWUP',
    fingerprint:item.fingerprint,previous:previous.fingerprint,slot:item.signedSlot,
    executionRoute:item.priorRoute,paired:false,...quiet};
}

export async function bridge(argv){
  return readPair(argv,false);
}

// Reopen the complete seven observations before advancing. The returned
// context is internal only. Never reconstruct it from progress JSON.
export async function pairedContext(argv){
  assert(argv[0]==='verify','retained pair only');
  return readPair(argv,true);
}

async function readPair(argv,context){
  const options=inputs(argv);
  const {mode,gap,six,seven,proof,policy,history,fresh,folder}=options;
  const {report,last,choice}=await origin(options);
  if(mode==='--gap')return capture(options,last,choice);
  // No host or trust decision is ever selected by a downloaded file.
  const chosen=json(choice);
  assert(snapshot(join(gap,'choice.json'),4096).equals(chosen),'gap choice changed');
  const privateDir=mkdtempSync(join(tmpdir(),'caw-checked-policy-'));
  const file=join(privateDir,'choice.json');
  try{
    save(file,chosen);
    const dir=join(gap,'checkpoint');
    const item=await verify(dir,file,history,six,false);
    gapCheck(last,choice,item);
    const args=mode==='--follow'?['--online',file,history,fresh,dir,six]:
      [mode,proof,file,history,dir,six,folder,seven];
    if(mode==='--follow')mayCollect(item.signedSlot,item.observedAt,clock());
    // Reopen point six under the same external fingerprint. Two sources
    // and both readers must prove its signed root from the next state.
    const {report:paired,last:seventh,lastPath}=await checkedWindow(args,policy==='tenderly'?2:undefined);
    pairCheck(item,paired,mode,clock());
    if(mode!=='--follow')assert(paired.checkpoint===seven&&paired.proofSha256===proof,'outside pins');
    const result={schema:'caw/sepolia/recovered-pair/1',scope:paired.scope,network:11155111,
      checkpoints:7,prefix:report.latestFingerprint,previousWindows:report.windows.length,
      checkedFrom:{slot:last.signedSlot,root:last.signedRoot},
      gap:{fingerprint:six,slot:item.checkpoint,signedSlot:item.signedSlot,root:item.signedRoot,
        execution:item.execution,route:item.priorRoute,committeeChanges:item.rotations.length,
        participants:item.participants,gethRotations:item.geth.periods,
        executionSources:1,priorWindowReused:false},
      latest:paired,paired:true,headersAndStorageRechecked:true,
      ...(item.geth.alternateHistory?{rotationInventory:item.geth.alternateHistory,
        checkedCommittees:item.geth.committees}:{}),...quiet};
    return context?{report:result,original:choice,last:seventh,lastPath}:result;
  }finally{
    try{unlinkSync(file)}catch(e){if(e.code!=='ENOENT')throw e}
    rmdirSync(privateDir);
  }
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  bridge(process.argv.slice(2)).then(result=>console.log(JSON.stringify(result,null,2))).catch(error=>{
    const reason=error.code==='ERR_ASSERTION'?String(error.message).split('\n')[0].slice(0,90):
      'Check caller inputs, source availability and time. Discard partial attempts.';
    console.error('INCOMPLETE. '+reason);
    process.exitCode=1;
  });
}
