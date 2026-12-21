// Refresh a short-lived external observation without resetting the long history.
// No write, network, latest-file search, or fallback that drops a stored caller pin.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {open,clock,timely,stamp} from './collect.mjs';
import {run} from './bind.mjs';
import {parse} from '../continue.mjs';

const oldScope='HISTORICAL_ONLY',recent='RECENT_RELATIVE_TO_EXTERNAL_PINS';
export function retained(saved,replay,now){
  const {checkedAt,secondsRemaining,scope,...value}=saved;
  assert(replay.schema==='caw/sepolia/independent-origin-check/1'&&
    replay.network===11155111&&replay.scope===oldScope&&scope===recent,'require prior current receipt');
  assert.deepStrictEqual({...value,scope:oldScope},replay,'previous receipt does not replay');
  timely(replay.point.slot,replay.point.at,checkedAt);
  assert(Number.isSafeInteger(now)&&checkedAt<=now&&replay.latest.observedAt<=checkedAt&&
    replay.point.expires===stamp(replay.point.slot)+3600&&
    secondsRemaining===replay.point.expires-checkedAt,'prior clock or age');
}

export function link(saved,next,mode,now){
  assert((mode==='historical'||mode==='current')&&next.scope===(mode==='current'?recent:oldScope)&&
    next.schema===saved.schema&&next.network===saved.network,'scope or chain');
  assert(saved.originPolicy===next.originPolicy&&saved.headerPolicy===next.headerPolicy&&
    (!saved.callerRootAlsoMatched||next.callerRootAlsoMatched),'policy or caller downgrade');
  const a=saved.latest,b=next.latest;
  assert(b.index===next.checkpoints&&b.index===saved.checkpoints+1&&b.prior===a.checkpoint&&
    b.priorSignedSlot===a.signedSlot&&b.signedSlot>a.signedSlot&&b.signatureSlot>a.signatureSlot&&
    b.observedAt>saved.checkedAt&&b.observedAt<=now&&b.checkpoint!==a.checkpoint&&
    b.proof!==a.proof,'not the immediate successor');
  const p=saved.point,q=next.point;
  assert(q.at>saved.checkedAt&&q.at<=now&&q.slot>a.signedSlot&&q.root!==p.root&&
    q.finalized>p.finalized&&q.hash!==p.hash&&q.height>saved.head.height&&
    next.head.height>=q.height&&next.head.signedRoot!==saved.head.signedRoot&&
    saved.observation!==next.observation&&saved.header!==next.header&&
    saved.beaconProof!==next.beaconProof,'old or conflicting observation');
  const period=slot=>Math.floor(slot/8192);
  assert(b.gethPeriods-a.gethPeriods===period(b.signatureSlot)-period(a.signatureSlot)&&
    b.rotations===period(b.signatureSlot)-period(a.signedSlot),'rotation gap');
  assert(Number.isSafeInteger(now)&&now>=saved.checkedAt,'clock rollback');
  if(mode==='current'){
    assert(next.checkedAt>=Math.max(q.at,b.observedAt)&&next.checkedAt<=now&&
      next.secondsRemaining===q.expires-next.checkedAt,'receipt clock');
    timely(q.slot,q.at,now);
  }
}

export async function renew(argv){
  const [mode,receipt,pin,...all]=argv;
  assert(mode==='historical'||mode==='current','historical or current');
  const before=all.splice(0,12),after=all.splice(0,12);
  const [count,policy,...chain]=all;
  const saved=open(receipt,pin,16384);
  const {total}=parse(['verify',...all]);
  assert(total>=9&&total===saved.checkpoints+1,'expected exactly one more checkpoint');
  const prior=await run(['historical',...before,String(total-1),policy,...chain.slice(0,-3)]);
  retained(saved,prior,clock());
  // The old result is a constraint, never a substitute for reopening all the inputs.
  const next=await run([mode,...after,count,policy,...chain]);
  link(saved,next,mode,clock());
  return {schema:'caw/sepolia/external-renewal/1',network:11155111,scope:next.scope,
    previousReceipt:pin,previousCheckpoint:prior.latest.checkpoint,
    previousExpiredAtAcquisition:next.point.at>saved.point.expires,
    currentChecks:mode==='current',accepted:next,initialTrustEstablished:false,
    offlineProofOfTLS:false,independentCustody:false,independentOperationProved:false,
    fundedDeployment:false,publicTransactions:false,signingEnabled:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  renew(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(e=>{
    console.error('INCOMPLETE. '+(e.code==='ERR_ASSERTION'?e.message.split('\n')[0].slice(0,80):
      'Check the separate receipt pin, source evidence and history.'));
    process.exitCode=2;
  });
