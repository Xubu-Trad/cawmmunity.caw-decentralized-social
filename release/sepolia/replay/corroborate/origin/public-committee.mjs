// A separately recorded old pair can disqualify an offered Sepolia history.
// Matching public responses never create a trusted starting point. This file
// runs offline with no provider, signing interface, mutable store or fallback.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
import {parseBoundedJson} from '../../../../../public/bounded-json.mjs';
import {fields,tree} from '../../beacon/header.mjs';
import {startCommittee} from '../../../observer/finality.mjs';
import {readPoint} from './outside-return.mjs';

const now=()=>Math.floor(Date.now()/1000);
const when=slot=>1655733600+12*slot;
const period=slot=>Math.floor(slot/8192);
const uint=n=>Number.isSafeInteger(n)&&n>0&&n<1e11;
const root=s=>typeof s==='string'&&/^0x[0-9a-f]{64}$/.test(s)&&s!=='0x'+'0'.repeat(64);
const digest=data=>createHash('sha256').update(data).digest('hex');
const decode=b=>parseBoundedJson(new TextDecoder('utf-8',{fatal:true}).decode(b));
const pair=(a,b)=>createHash('sha256').update(a).update(b).digest();
const bytes=s=>Buffer.from(s.slice(2),'hex');
const hex=b=>'0x'+b.toString('hex');
const keyRoot=s=>{
  assert(typeof s==='string'&&/^0x[0-9a-f]{96}$/.test(s),'committee key');
  const data=bytes(s);
  return pair(data.subarray(0,32),Buffer.concat([data.subarray(32),Buffer.alloc(16)]));
};
function roster(c){
  assert(fields(c,'pubkeys aggregate_pubkey')&&Array.isArray(c.pubkeys)&&c.pubkeys.length===512,'complete committee');
  let leaves=c.pubkeys.map(keyRoot);
  while(leaves.length>1){
    const parents=[];
    for(let i=0;i<leaves.length;i+=2)parents.push(pair(leaves[i],leaves[i+1]));
    leaves=parents;
  }
  return pair(leaves[0],keyRoot(c.aggregate_pubkey));
}

// Gloas. The authenticated branch for current_sync_committee (2945) has
// sibling 1473 on its second level. Its children are next_sync_committee
// (2946) and latest_block_hash (2947). The light header independently
// proves the parent execution hash under the signed bid at 2856.
function retained(bootstrap,slot,expected,next){
  const base=startCommittee(expected,bootstrap);
  assert(base.base===slot,'retained slot');
  const b=bootstrap.data;
  assert(root(b.header.execution_block_hash),'missing parent execution hash');
  const bound=pair(roster(next),bytes(b.header.execution_block_hash));
  assert.equal(hex(bound),b.current_sync_committee_branch[1],'successor not committed at this root');
  return b;
}

// Optional offline turnover check. It does not use the network routes.
export {retained as retainedRoster};
export const rosterRoot=c=>hex(roster(c));

export const routes=Object.freeze({
  publicnode:Object.freeze(['https://ethereum-sepolia-beacon-api.publicnode.com','https://ethereum-sepolia-rpc.publicnode.com']),
  lodestar:Object.freeze(['https://lodestar-sepolia.chainsafe.io','https://sepolia.gateway.tenderly.co'])
});

const delivery='attested_header finalized_header finality_branch sync_aggregate signature_slot';
function updateShape(step,full){
  assert(fields(step,'version data')&&step.version==='gloas'&&
    fields(step.data,full?delivery+' next_sync_committee next_sync_committee_branch':delivery),'unexpected light client update');
}
export function select(args){
  assert(Array.isArray(args)&&args.length===10,'expected two earlier points and a separate recent observation');
  const integer=s=>{
    assert(typeof s==='string'&&/^[1-9][0-9]{0,10}$/.test(s),'decimal field');
    return Number(s);
  };
  const [error,first,firstRoot,second,secondRoot,blockHash,known,target,targetRoot,seen]=args.map(
    (x,i)=>[2,4,5,8].includes(i)?x:integer(x));
  assert(error<=60&&[first,second,target].every(s=>s>=11296768&&s%32===0),
    'clock uncertainty or checkpoint slot');
  assert(first<second&&second<target&&period(first)===period(second),'outside point order');
  const count=period(target)-period(first);
  assert(count>=1&&count<=8,'one to eight complete transitions');
  assert([firstRoot,secondRoot,blockHash,targetRoot].every(root)&&
    new Set([firstRoot,secondRoot,blockHash,targetRoot]).size===4,'separate outside roots');
  assert(known-error>=when(second)&&known+error<when(target)&&seen-error>=when(target)&&
    seen+error<when(target)+1800,'earlier publication or observation too late');
  return {error,first,firstRoot,second,secondRoot,blockHash,known,target,targetRoot,seen,count,until:when(target)+1800-error};
}

// Bind the exact dates, uncertainty, endpoints and chosen procedure at
// collection. A checksum detects mix-ups. Hold the choices separately.
export const binding=(c,method)=>digest(JSON.stringify(['caw/public-committee-selection/1',method,
  c.error,c.first,c.firstRoot,c.second,c.secondRoot,c.blockHash,c.known,c.target,c.targetRoot,c.seen]));

export function checkTime(choice,began,observed,end,asOf){
  const {seen,error,until}=choice;
  assert([began,observed,end,asOf].every(uint)&&began<=observed&&observed<=end&&end<=asOf,'invalid observation order');
  assert(seen+error<began-error,'observation and collection overlap');
  assert(end<until,'collection expired');
}

function checkOne(choice,raw,route,asOf){
  const x=decode(raw);
  assert(fields(x,'schema route method selection began observed end first second earlier steps tip update execution')&&
    x.schema==='caw/sepolia/public-committees/1'&&x.route===route,'unexpected source record');
  const {error,first,second,firstRoot,secondRoot,blockHash,target,targetRoot,count,known}=choice;
  assert(x.selection===binding(choice,x.method),'outside selection or timing policy changed');
  checkTime(choice,x.began,x.observed,x.end,asOf);
  assert(Array.isArray(x.steps)&&x.steps.length===count,'missing or extra committee');
  assert(x.method==='finality'||x.method==='period','unknown data method');
  updateShape(x.update,x.method==='period');
  for(const step of x.steps)updateShape(step,true);
  const entry=x.steps[0].data;
  const seed=entry.next_sync_committee;
  const a=retained(x.first,first,firstRoot,seed);
  const b=retained(x.second,second,secondRoot,seed);
  assert(b.header.execution_block_hash===blockHash,'earlier execution hash');
  const current=hex(roster(a.current_sync_committee));
  assert(hex(roster(b.current_sync_committee))===current,'changed retained roster');

  // The service's full update is often earlier than the first held root.
  // It supplies candidate bytes only. The two later retained states must
  // directly commit to BOTH rosters. Do not relax startCommittee.advance.
  const origin=tree(entry.finalized_header.beacon);
  const base=period(first)*8192;
  const candidate=retained(x.earlier,base,origin,seed);
  assert(hex(roster(candidate.current_sync_committee))===current&&
    candidate.header.execution_block_hash===entry.finalized_header.execution_block_hash,'candidate committee or execution differs');
  let state=startCommittee(origin,x.earlier);
  const changes=[];
  for(const [index,step] of x.steps.entries()){
    const {next,rotation}=state.advance(step,x.observed-error);
    assert(rotation.from===period(first)+index&&rotation.to===rotation.from+1,'wrong period');
    if(!index)assert(rotation.finalizedSlot===base&&rotation.signatureSlot<first&&
      when(rotation.signatureSlot)<known-error,'wrong earlier transition');
    assert(step.data.next_sync_committee_branch[0]===step.data.attested_header.execution_block_hash,
      'signed state does not bind the parent execution hash');
    const nextRoot=hex(roster(step.data.next_sync_committee));
    changes.push({...rotation,nextRoot});
    state=next;
  }

  const tip=state.verify(x.update,x.execution,x.observed-error);
  assert(tip.finalizedSlot===target&&tip.finalizedBeaconRoot===targetRoot,'independently selected end differs');
  const opened=startCommittee(targetRoot,x.tip);
  assert(opened.base===target&&opened.period===state.period&&
    x.tip.data.header.execution_block_hash===tip.executionHash&&
    hex(roster(x.tip.data.current_sync_committee))===changes.at(-1).nextRoot,
    'reopened end disagrees with carried committee');
  let corroboratedNext=null;
  if(x.method==='period'){
    // Inspect the whole next-committee update when the agreed stop is the
    // period's published full update. Never substitute it for a missed head.
    const {rotation}=state.advance(x.update,x.observed-error);
    assert(rotation.finalizedRoot===targetRoot&&rotation.finalizedSlot===target,'wrong terminal transition');
    assert(x.update.data.next_sync_committee_branch[0]===x.update.data.attested_header.execution_block_hash,
      'terminal parent execution hash');
    const successor=x.update.data.next_sync_committee;
    retained(x.tip,target,targetRoot,successor);
    corroboratedNext=hex(roster(successor));
  }
  return {startRoster:current,changes,method:x.method,corroboratedNext,endpoint:{slot:target,root:targetRoot,height:tip.executionBlock,
    hash:tip.executionHash,stateRoot:tip.stateRoot},observation:{route,digest:digest(raw),began:x.began,
      observed:x.observed,end:x.end,age:x.end-when(target),signature:tip.signatureSlot,
      voters:tip.participants,signatureMargin:x.observed-error-when(tip.signatureSlot)}};
}

export function verifyBoth(mode,args,one,two){
  const began=now();
  assert(mode==='current'||mode==='historical','explicit mode required');
  const c=select(args);
  if(mode==='current')assert(began<c.until,'expired current observation');
  const a=checkOne(c,one,'publicnode',began);
  const b=checkOne(c,two,'lodestar',began);
  const course=r=>r.changes.map(({from,to,finalizedSlot,finalizedRoot,nextRoot})=>({from,to,finalizedSlot,finalizedRoot,nextRoot}));
  assert(a.method===b.method&&a.corroboratedNext===b.corroboratedNext,'different terminal method or next committee');
  assert.equal(a.startRoster,b.startRoster,'initial roster disagreement');
  assert.deepEqual(course(a),course(b),'intermediate histories disagree');
  assert.deepEqual(a.endpoint,b.endpoint,'terminal histories disagree');
  const finished=now();
  assert(finished>=began,'clock rollback');
  if(mode==='current')assert(finished<c.until,'expired during comparison');
  return {schema:'caw/sepolia/public-committee-comparison/1',network:11155111,
    scope:mode==='current'?'TIMELY_RELATIVE_CHECK_ONLY':'HISTORICAL_ONLY',
    outside:c,olderAgeAtPublication:c.known-when(c.first),targetAgeAtSelection:c.seen-when(c.target),
    method:a.method,selection:binding(c,a.method),corroboratedNext:a.corroboratedNext,earlierRoster:a.startRoster,agreedRotations:course(a),end:a.endpoint,
    observations:[a,b].map(r=>({...r.observation,updates:r.changes.map(s=>[s.signatureSlot,s.participants])})),
    checkedAt:mode==='current'?finished:null,priorBuilderPacketsRequired:0,
    provesContinuousBlockHistory:false,sourceIndependenceEstablished:false,initialTrustEstablished:false,
    timestampAuthenticated:false,offlineProofOfTLS:false,independentCustody:false,releaseEnabled:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    const [mode,...values]=process.argv.slice(2);
    assert(values.length===12,'see PUBLIC-COMMITTEE.md');
    const two=values.pop(),one=values.pop();
    select(values);
    console.log(JSON.stringify(verifyBoth(mode,values,readPoint(one),readPoint(two)),null,2));
  }catch(err){
    const why=err.code==='ERR_ASSERTION'||/^Sepolia light client:/.test(err.message)?
      err.message.split('\n')[0].slice(0,90):'check bounded inputs and public proofs';
    console.error('INCOMPLETE. '+why);process.exitCode=2;
  }
}
