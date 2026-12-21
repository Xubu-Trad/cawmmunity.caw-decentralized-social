// Recompute both paths from pinned inputs, then compare the exact signed head.
// This tool only reads files. It never accepts a previous stdout report as proof.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {clock,open,recover,timely,beacon} from './collect.mjs';
import {match} from './header.mjs';
import {verifyOrigin} from './follow.mjs';
import {resume,successive} from '../continue.mjs';

export function compare(head,chain,historical){
  const last=chain.additional.at(-1);
  assert(chain.schema==='caw/sepolia/continued/1'&&chain.network===11155111&&
    chain.scope===(historical?'HISTORICAL_ONLY':'RECENT_RELATIVE_TO_CALLER_ROOT')&&
    last.gethPeriods===Math.floor(head.signatureSlot/8192)-1102&&
    last.signedSlot===head.signedSlot&&last.signedRoot===head.signedRoot&&
    last.participants===head.participants&&last.signatureSlot===head.signatureSlot,
    'different signed histories');
  assert(last.slot===head.signedSlot&&last.root===head.signedRoot&&chain.latest.slot===last.slot&&
    chain.latest.height===head.height&&chain.latest.header===head.head&&
    chain.latest.readersAgree===true,'require matching state checkpoint and execution');
}
export function outside(point,slot,root) {
  if(slot==='-'&&root==='-')return false;
  assert(String(point.slot)===slot&&beacon(root)&&point.root===root,'caller checkpoint conflict');
  return true;
}
async function prepare(args) {
  const [mode,config,id,path,decision,policyFile,key,header,direct,signed,seal,slot,root,...tail]=args;
  assert(mode==='historical'||mode==='current','historical or current');
  const historical=mode==='historical';
  const origins=open(config,id,4096),peer=open(policyFile,key,4096);
  const point=await recover(open(path,decision),origins,clock(),historical);
  const extra=outside(point,slot,root);
  const observation=open(header,direct,16384);
  const message=match(point,origins,peer,observation,clock(),historical);
  const bytes=open(signed,seal);
  assert.deepEqual(message,bytes.start.data.header.beacon,'canonical beacon header mismatch');
  const head=await verifyOrigin(point,bytes,clock(),historical);
  return {historical,tail,finish(chain){
    compare(head,chain,historical);
    // Never turn a current read into a historical pass as a consequence of a slow replay.
    const checkedAt=clock();
    timely(point.slot,point.at,historical?point.at:checkedAt);
    return {schema:'caw/sepolia/independent-origin-check/1',network:11155111,
      scope:historical?'HISTORICAL_ONLY':'RECENT_RELATIVE_TO_EXTERNAL_PINS',
      originPolicy:id,headerPolicy:key,observation:decision,header:direct,beaconProof:seal,
      point,head,checkpoints:chain.checkpoints,latest:chain.additional.at(-1),
      ...(historical?{}:{checkedAt,secondsRemaining:point.expires-checkedAt}),
      callerRootAlsoMatched:extra,offlineProofOfTLS:false,independentOperationProved:false,
      initialTrustEstablished:false,independentCustody:false,fundedDeployment:false,signingEnabled:false,
      publicTransactions:false};
  }};
}
export async function run(args){
  const p=await prepare(args);
  return p.finish(await resume([p.historical?'verify':'current',...p.tail]));
}

// The previous check always keeps its historical scope. The long reader
// checks the shared, caller-pinned prefix once and both terminal windows.
export async function pair(before,after,mode,tail){
  assert(before.length===12&&after.length===12&&['historical','current'].includes(mode),
    'exact observation pair');
  const prior=await prepare(['historical',...before]);
  const next=await prepare([mode,...after]);
  const [a,b]=await successive([mode==='current'?'current':'verify',...tail]);
  return [prior.finish(a),next.finish(b)];
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  run(process.argv.slice(2)).then(result=>console.log(JSON.stringify(result,null,2)))
    .catch(e=>{console.error('INCOMPLETE. '+(e.code==='ERR_ASSERTION'?e.message.split('\n')[0].slice(0,80):
      'Check all external pins, times and proof inputs.'));process.exitCode=2});
