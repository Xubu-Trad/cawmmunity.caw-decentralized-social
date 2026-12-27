// Read-only, relative evidence for a single Sepolia committee change.
// Keep selection, earlier roots, announcement and file checksums separately.
// No network access. This does not authenticate the operator or a clock.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {startCommittee} from '../../../observer/finality.mjs';
import {compare,readPoint,usable} from './outside-return.mjs';
import {select,verifyBoth} from './public-committee.mjs';

const now=()=>Math.floor(Date.now()/1000);
const time=s=>1655733600+12*s;
const parse=b=>parseBoundedJson(new TextDecoder('utf8',{fatal:true}).decode(b));
const sum=bytes=>createHash('sha256').update(bytes).digest('hex');
const order=(a,b,e)=>Number.isSafeInteger(a)&&Number.isSafeInteger(b)&&a+e<b-e;
const number=s=>{
  assert(typeof s==='string'&&/^[1-9][0-9]{0,10}$/.test(s),'unsigned decimal required');
  return Number(s);
};

// Use independent caller values. No record is allowed to supply its own
// trusted root, receipt time, expected file checksums or target selection.
export function constraints(args){
  assert(Array.isArray(args)&&args.length===16,'expected ten choices, four prior fields and two packet digests');
  const choices=args.slice(0,10);
  const c=select(choices);
  const [olderRoot,height,pin,at,one,two]=args.slice(10);
  const olderHeight=number(height),announced=number(at);
  assert(typeof olderRoot==='string'&&/^0x[0-9a-f]{64}$/.test(olderRoot)&&olderRoot!=='0x'+'0'.repeat(64)&&
    new Set([olderRoot,c.firstRoot,c.secondRoot,c.targetRoot]).size===4,'invalid retained root');
  assert([pin,one,two].every(s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s)&&!/^0+$/.test(s))&&
    new Set([pin,one,two]).size===3,'three distinct prior checksums');
  // A missing first slot must not buy more time to publish a commitment.
  const changeAt=time(Math.floor(c.target/8192)*8192);
  assert(c.count>=2&&order(c.known,announced,c.error)&&announced+c.error<changeAt,
    'announcement must precede the incoming period');
  return {choices,c,olderRoot,olderHeight,pin,announced,one,two,changeAt};
}

// Input buffers are bounded before use. Snapshot once, so an asynchronous
// check cannot see different data after checking the receipts.
export async function crossing(mode,args,packets){
  const began=now();
  assert(mode==='current'||mode==='historical','explicit mode required');
  const {choices,c,olderRoot,olderHeight,pin,announced,one,two,changeAt}=constraints(args);
  assert(Array.isArray(packets)&&packets.length===8&&
    packets.every(b=>Buffer.isBuffer(b)&&b.length>0&&b.length<=1048576),'eight bounded inputs required');
  const [olderStart,priorBytes,firstBytes,startBytes,stepBytes,laterBytes,a,b]=packets.map(b=>Buffer.from(b));
  assert(sum(a)===one&&sum(b)===two,'download differs from separately held checksum');
  if(mode==='current')usable(began,c.seen,c.until);
  const {error}=c;
  const later=parse(laterBytes),held=parse(stepBytes),previous=parse(priorBytes);
  assert(order(c.seen,later.began,error),'obtain the end outside the downloads first');
  assert(order(held.end,c.seen,error)&&held.end+error<changeAt,'prepare the period evidence before rotation');
  assert(order(previous.end,parse(firstBytes).began,error)&&
    Number.isSafeInteger(previous.observed)&&previous.observed<=previous.end&&
    previous.end+error<time(Number(previous.update.data.finalized_header.beacon.slot))+1800,
    'previous signed point was late or out of order');

  const path=await compare({mode,error,olderRoot,olderHeight,olderStart,pin,announced,
    firstBytes,startBytes,stepBytes,laterBytes,expectedRoot:c.targetRoot});
  const source=path.reusedProvedPeriodStart;
  assert(source&&path.rotations.length===1&&path.later.slot===c.target,'one reopened period required');

  // Check the older signed header under the very committee reopened from
  // the first observation. Do not accept an unauthenticated height label.
  const checked=startCommittee(source.root,held.start).verify(previous.update,previous.execution,previous.observed-error);
  assert(checked.finalizedBeaconRoot===olderRoot&&checked.finalizedSlot===path.previous.slot&&
    checked.executionBlock===olderHeight&&checked.executionHash===path.previous.hash,'previous signed point differs');

  const both=verifyBoth(mode,choices,a,b);
  assert(both.method==='period'&&both.corroboratedNext,'full terminal update required');
  const last=both.agreedRotations.at(-1);
  assert(last.finalizedSlot===source.slot&&last.finalizedRoot===source.root&&
    last.from===source.rotation.from&&last.to===source.rotation.to,'earlier occupied boundary differs');
  for(const bytes of [a,b]){
    const {steps,tip}=parse(bytes);
    assert.deepEqual(steps.at(-2).data.next_sync_committee,held.start.data.current_sync_committee,
      'outgoing committee differs');
    assert.deepEqual(steps.at(-1).data.next_sync_committee,held.step.data.next_sync_committee,
      'incoming committee differs');
    assert.deepEqual(tip.data.current_sync_committee,held.step.data.next_sync_committee,'reopened end roster differs');
  }
  for(const key of ['root','slot','height','hash','stateRoot'])
    assert.equal(both.end[key],path.later[key],'signed paths disagree on '+key);
  const until=Math.min(c.until,path.latestUseExclusive);
  const finished=now();
  assert(finished>=began&&both.observations.every(r=>r.end<=began)&&path.laterEnded<=began,
    'future sample or clock rollback');
  if(mode==='current')usable(finished,began,until);
  return {schema:'caw/sepolia/crossing/1',network:11155111,scope:path.scope,
    checkedAt:mode==='current'?finished:null,latestUseExclusive:until,
    deadlineMargin:mode==='current'?until-finished:null,
    announcementMarginToFinalizedSlot:time(c.target)-announced-error,
    priorStateRoot:checked.stateRoot,priorVotes:checked.participants,retained:path,downloads:both,
    additionalIndependentConfirmations:0,sourceIndependenceEstablished:false,initialTrustEstablished:false,
    timestampAuthenticated:false,independentCustody:false,provesContinuousBlockHistory:false,releaseEnabled:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [mode,...values]=process.argv.slice(2);
    assert(values.length===24,'see CROSSING.md');
    const args=values.slice(0,16);
    constraints(args);
    const report=await crossing(mode,args,values.slice(16).map(readPoint));
    console.log(JSON.stringify(report,null,2));
  }catch(err){
    const why=err.code==='ERR_ASSERTION'||/^Sepolia light client:/.test(err.message)?
      err.message.split('\n')[0].slice(0,110):'check local files, proofs and bounded inputs';
    console.error('INCOMPLETE. '+why);
    process.exitCode=2;
  }
}
