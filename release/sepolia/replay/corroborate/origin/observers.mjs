// Compare independent inputs BEFORE opening a CAW archive. Public header fields only.
// Never treat a second file, a matching clock, or a matching root as proof of custody.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {clock,open,recover,timely} from './collect.mjs';
import {inspect,cross} from './operator.mjs';
import {match} from './header.mjs';

export function agree(a,b,began,now,historical){
  const left=inspect(a,now,historical);
  const right=inspect(b,now,historical);
  for(const x of [a,b])assert(x.at<=began&&began-x.at<=120,'outside observation sequence');
  // A re-encoding or a changed proposer signature cannot create a new sample.
  // Two genuine clients sampled at the same second may have to retry.
  assert(a.at!==b.at||a.began!==b.began,'indistinguishable observation times');
  assert(left.start.slot===right.start.slot&&left.start.root===right.start.root&&
    left.tip.slot===right.tip.slot&&left.tip.root===right.tip.root,'observer conflict');
  return left;
}

// No selector for a past checkpoint, saved summary, fallback, or single-origin approval.
// The caller obtains each prior hash through a channel separate from the records.
export async function compare(args){
  assert(args.length===15,'two observations and five proof inputs');
  const [mode,a,pa,b,pb,policy,id,path,pin,third,key,file,digest,short,early]=args;
  assert(mode==='current'||mode==='historical','scope');
  const historical=mode==='historical';
  assert(pa!==pb,'repeated observation');
  const first=open(a,pa,65536),second=open(b,pb,65536),origin=open(path,pin);
  const {start,tip}=agree(first,second,origin.began,clock(),historical);
  const peers=open(policy,id,4096);
  const point=await recover(origin,peers,clock(),historical);
  const header=match(point,peers,open(third,key,4096),open(file,digest,16384),clock(),historical);
  const proof=open(short,early);
  assert.deepEqual(header,proof.start.data.header.beacon,'beacon mismatch');
  // Both SSZ roots for each header were recomputed above. Require the exact signed
  // tip, even if a valid later update includes a proof of the common ancestor.
  await cross(first,origin,point,proof,clock(),historical);
  const when=clock();
  if(!historical)timely(start.slot,point.at,when);
  return {schema:'caw/sepolia/pre-archive/1',network:11155111,
    scope:historical?'HISTORICAL_ONLY':'PRE_ARCHIVE_RELATIVE_TO_OBSERVER_PINS',
    observations:[pa,pb].sort(),originPolicy:id,origin:pin,headerPolicy:key,header:digest,
    earlyProof:early,slot:start.slot,root:start.root,exactFinalizedSlot:tip.slot,
    exactFinalizedRoot:tip.root,executionHeight:point.height,executionHash:point.hash,
    ...(historical?{}:{checkedAt:when,expires:point.expires,secondsRemaining:point.expires-when}),
    archiveOpened:false,previousHistoryCompared:false,observerIdentitiesProved:false,
    independentOperationProved:false,independentCustody:false,initialTrustEstablished:false,
    offlineProofOfTLS:false,publicTransactions:false,signingEnabled:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)
  compare(process.argv.slice(2)).then(x=>console.log(JSON.stringify(x,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check both outside observations, exact finality, age and policy.');
    process.exitCode=2;
  });
