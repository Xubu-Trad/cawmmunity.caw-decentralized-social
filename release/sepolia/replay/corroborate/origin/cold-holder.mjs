// Start directly from an outside root. No HTTP calls, earlier period store,
// saved success, CAW deployment or original builder state is an input here.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {decode} from '../../independent/anchor.mjs';
import {fields} from '../../beacon/header.mjs';
import {rotate,signatureObserved} from '../witness.mjs';
import {digest,clock,stamp,open,encode,store} from './collect.mjs';
import {reference,withGeth,verifyWindow,order} from './holder-window.mjs';

const dir=x=>fileURLToPath(new URL(x,import.meta.url));
const period=n=>Math.floor(n/8192);
const shape='caw/sepolia/from-held-root/1';
const safe=n=>Number.isSafeInteger(n)&&n>0;
function go(cwd,cmd,bytes){
  assert(bytes.length<1<<20,'proof size');
  return decode(execFileSync('go',['run','-mod=readonly',...cmd],{
    cwd:dir(cwd),input:bytes,timeout:120000,killSignal:'SIGKILL',maxBuffer:65536,
    stdio:['pipe','pipe','pipe'],env:{...process.env,CGO_ENABLED:'0',GOFLAGS:'',
      GOPROXY:'off',GOWORK:'off',GOTOOLCHAIN:'local'}
  }));
}

export function projected(bootstrap,early,current,transitions){
  // Only retain what both readers will consume. Use the transition out of
  // the holder's period, which may differ from the long archive's last step.
  function frame(record){
    const {tip,execution}=record;
    return {at:record.at??record.time,tip,execution};
  }
  return {schema:shape,network:11155111,bootstrap,early:frame(early),
    current:frame(current),transitions};
}

export function direct(peer,start,frame,steps){
  assert(fields(frame,'at tip execution')&&safe(frame.at)&&
    Array.isArray(steps)&&steps.length<=1,'consensus inputs');
  const {active,rotations}=rotate(peer,start,steps,frame.at);
  const s=active.verify(frame.tip,frame.execution,frame.at);
  assert(s.finalizedSlot%32===0&&s.finalizedSlot>peer.slot&&
    s.executionTime===stamp(s.finalizedSlot-1)&&s.signatureSlot>s.finalizedSlot&&
    period(s.signatureSlot)-period(peer.slot)===rotations.length&&
    s.participants>=342&&s.participants<=512,'slot, quorum or rotation');
  return {slot:s.finalizedSlot,root:s.finalizedBeaconRoot,signatureSlot:s.signatureSlot,
    participants:s.participants,rotations:rotations.length,height:s.executionBlock,
    hash:s.executionHash,stateRoot:frame.execution.stateRoot};
}

export function second(peer,start,frame,steps,js,error){
  const data=[start.data,...steps.map(x=>x.update.data),frame.tip.data];
  const g=go('../../onboard/chain/',['.','--held-root',String(peer.slot),peer.root],
    Buffer.concat(data.map(encode)));
  assert(g.Start===peer.slot&&g.Source===peer.root&&g.Beacon===js.root&&g.Slot===js.slot&&
    g.Participants===js.participants&&g.MinParticipants>=342&&
    g.SignatureSlot===js.signatureSlot&&g.Rotations===js.rotations,'committee disagreement');
  const h=go('../../geth/',[dir('../lineage.go'),'--signed-execution'],
    encode({signed:{slot:g.Slot,root:g.Beacon},tip:frame.tip.data.finalized_header,
      execution:frame.execution}));
  assert.deepEqual(h,{slot:js.slot,parent:js.hash,number:js.height,stateRoot:js.stateRoot},
    'signed execution disagreement');
  // Demand agreement from both readers before classifying a timing refusal.
  assert(signatureObserved(js.signatureSlot,frame.at,error),'signature time overlaps clock uncertainty');
}

export function timing(peer,received,error,bundle,row,s,now,live){
  order(peer,received,error,s,row,now,live);
  const {early,current}=bundle;
  assert([early.at,current.at,now].every(safe)&&
    early.at>=stamp(peer.finalized)&&early.at+error<stamp(peer.slot)+3600&&
    early.at+error<received-error&&current.at-error>=stamp(s.slot)&&
    current.at+error<row.at-error&&row.at<=now&&
    row.at+error<stamp(peer.slot)+86400&&
    (!live||now+error<stamp(peer.slot)+86400),'late anchor or uncertain order');
}

export async function replay(peer,received,error,bundle,row,live){
  const began=clock();
  reference(peer);
  assert(fields(bundle,'schema network bootstrap early current transitions')&&
    bundle.schema===shape&&bundle.network===peer.network&&typeof live==='boolean','bundle');
  const {bootstrap,early,current,transitions}=bundle;
  const original=direct(peer,bootstrap,early,[]);
  assert(original.slot===peer.finalized&&original.root===peer.signedRoot&&
    original.height===peer.height&&original.hash===peer.hash,'reported prior');
  const result=direct(peer,bootstrap,current,transitions);
  const s=await verifyWindow(peer,current.execution,result.hash,row,began,live);
  timing(peer,received,error,bundle,row,s,began,live);
  assert(s.slot===result.slot&&s.height===result.height&&s.stateRoot===result.stateRoot&&
    result.signatureSlot>original.signatureSlot,'state binding');
  second(peer,bootstrap,early,[],original,error);
  second(peer,bootstrap,current,transitions,result,error);
  withGeth(peer,current.execution,row,s);
  const end=clock();
  assert(end>=began,'clock moved back');
  timing(peer,received,error,bundle,row,s,end,live);
  return {schema:'caw/sepolia/direct-result/1',network:peer.network,
    scope:live?'RECENT_RELATIVE_TO_SUPPLIED_ROOTS':'HISTORICAL_ONLY',checkedAt:live?end:null,
    expiresExclusive:Math.min(stamp(peer.slot)+86400,s.expires)-error,
    received,error,startingSlot:peer.slot,startingRoot:peer.root,original,result,
    verifiedHistoricalValues:3,timestamps:2,periodFiles:0,readerAgreement:true,
    archiveRequests:0,identityVerified:false,initialTrustEstablished:false,
    independentCustody:false,holderCheckpointFileVerified:false,
    publicTransactions:false,fundedDeployment:false};
}

export async function run(args){
  const [op,...a]=args;
  if(op==='extract'){
    const [b,pb,one,p1,two,p2,steps,p3,out]=a;
    assert(a.length===9&&(steps==='-')===(p3==='-'),'extraction files');
    const bundle=projected(open(b,pb),open(one,p1,3<<20),open(two,p2,3<<20),
      steps==='-'?[]:open(steps,p3));
    const bytes=encode(bundle);
    assert(bytes.length<1<<20,'short proof bound');
    return {scope:'UNVERIFIED_PROJECTION',sha256:store(out,bytes),bytes:bytes.length};
  }
  const [ref,pin,date,uncertainty,b,pb,r,pr]=a;
  assert(a.length===8&&['historical','current'].includes(op)&&
    /^[1-9][0-9]{9}$/.test(date)&&/^[1-9][0-9]?$/.test(uncertainty)&&
    [pin,pb,pr].every(digest)&&new Set([pin,pb,pr]).size===3,'independent inputs');
  const peer=reference(open(ref,pin,1024));
  const result=await replay(peer,Number(date),Number(uncertainty),open(b,pb),open(r,pr),op==='current');
  return {...result,referenceSha256:pin,proofSha256:pb,historySha256:pr};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  run(process.argv.slice(2)).then(r=>console.log(JSON.stringify(r,null,2))).catch(()=>{
    console.error('INCOMPLETE. Check retained starting values, times, committee and execution proofs.');
    process.exitCode=1;
  });
}
