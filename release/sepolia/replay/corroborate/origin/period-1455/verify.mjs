// Fixed, public Sepolia observation. No trusted state is written.
import assert from 'node:assert/strict';
import {networkInterfaces} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {verifySepoliaHeader} from '../../../../observer/headers.mjs';
import {decode} from '../../../independent/anchor.mjs';
import {clock,encode,hash} from '../collect.mjs';
import {chain,age,checkPublicHead} from '../common-window.mjs';
import {readPoint} from '../outside-return.mjs';
import {bootstrapPin} from '../common-reader.mjs';
import {rosterRoot} from '../public-committee.mjs';
import {checkBatch} from '../occupied.mjs';
import {inspectStart,onTime} from '../first-use.mjs';
import {crossCheck} from '../turnover-guard.mjs';
import {verifyEarlier} from './earlier.mjs';
import {selection,planPin} from './selection.mjs';

const offline=()=>assert(Object.values(networkInterfaces()).flat().every(n=>n.internal));
const labels=['beacon','execution','publicnode','lodestar','batch'];
export function records(){
  offline();
  const files={},pins={};
  for(const name of labels){
    const bytes=readPoint(fileURLToPath(new URL(name+'.json',import.meta.url)));
    files[name]=decode(bytes);
    assert(encode(files[name]).equals(bytes));
    pins[name]=hash(bytes);
  }
  return {files,pins};
}

export function observations(plan,a,e,batch,packets){
  assert(a.scope==='PUBLIC_BEACON_ONLY'&&e.scope==='PUBLIC_EXECUTION_ONLY'&&
    a.chain===chain&&e.chain===chain);
  assert(plan.marked+30<a.began&&age(plan.slot,a.began,a.end,15)&&
    a.end+30<e.began&&age(plan.returnSlot,e.began,e.end,15));
  const first={schema:'caw/sepolia/outside-recent/1',chain,observedAt:a.end,slot:plan.slot,
    root:a.state.data.finalized.root};
  checkPublicHead(a.state,first);
  assert.deepEqual(e.block,e.repeat);
  const b=verifySepoliaHeader(e.block,{now:e.end,maxAgeSeconds:1785,maxFutureSeconds:0});
  assert([1,2].includes(plan.returnSlot-Number(e.block.slotNumber)));
  const witness={schema:'caw/sepolia/outside-execution/1',chain,observedAt:e.end,
    height:b.number,hash:b.hash};
  assert(packets.length===2&&packets.every(p=>p.schema==='caw/sepolia/window-linked-hold/1'&&
    Number(p.update.data.finalized_header.beacon.slot)===plan.returnSlot&&e.end+30<p.began));
  assert(batch.end<plan.expiresExclusive);
  return {first,witness};
}

export function occupiedStart(plan,first,packets,batch){
  const rows=checkBatch(packets,batch);
  assert(rows[1].root===first.root&&rows[1].slot===first.slot);
  // The two transports have already been compared in full. Every
  // occupied candidate must carry the keys expected before the change.
  const all=batch.routes[0].bootstraps;
  rows.forEach(({slot,actual,root},i)=>{
    if(slot!==actual)return;
    const b=all[i],pin=bootstrapPin(b);
    assert(pin.slot===actual&&pin.root===root);
    const expected=plan.committeeRoots[slot>=plan.slot?1:0];
    assert.equal(rosterRoot(b.data.current_sync_committee),expected);
  });
  return {rows,bootstrap:all[1]};
}

export async function verify(mode){
  offline();
  const start=clock(),tick=process.hrtime.bigint();
  assert(['public-test','public-replay'].includes(mode));
  const live=mode==='public-test',plan=selection();
  const {files,pins}=records(),{batch}=files;
  assert(batch.end<=start&&(!live||start<plan.expiresExclusive));
  const packets=plan.proofSources.map(k=>files[k]);
  const {first,witness}=observations(plan,files.beacon,files.execution,batch,packets);
  const {rows,bootstrap}=occupiedStart(plan,first,packets,batch);
  const fromNotes=await inspectStart({first,witness,groups:null,bootstrap,packets},mode);
  assert(!fromNotes.olderReceiptUsed&&!fromNotes.initialTrustEstablished&&
    !fromNotes.independentCustody&&fromNotes.externalConfirmations===0);
  const {held,set,report}=await verifyEarlier();
  assert.deepEqual(report.slots,plan.priorSlots);
  assert.deepEqual(report.roots,plan.committeeRoots);
  assert(set.end<plan.marked&&hash(encode(set))===plan.outgoingPin);
  const results=crossCheck(held,set,fromNotes.end,packets);
  assert.deepEqual(results.map(s=>s.signatureSlot),fromNotes.signatures);
  assert.deepEqual(results.map(s=>s.participants),fromNotes.votes);
  assert.deepEqual(records().pins,pins);
  offline();
  const end=clock();
  if(live)onTime(start,end,plan.expiresExclusive,process.hrtime.bigint()-tick);
  return {scope:live?'PUBLIC_ROTATION_TIMING_ONLY':'PUBLIC_ROTATION_HISTORY_ONLY',planPin,pins,
    checkBegan:live?start:null,checkedAt:live?end:null,expiresExclusive:plan.expiresExclusive,
    earlierAt:first.observedAt,executionAt:witness.observedAt,
    packetsBegan:Math.min(...packets.map(p=>p.began)),batchEnd:batch.end,
    first:fromNotes.first,end:fromNotes.end,occupied:rows.map(r=>r.actual),
    signatures:fromNotes.signatures,votes:fromNotes.votes,priorSlots:report.slots,roster:report.roots[1],
    sharedPublicSources:true,externalConfirmations:0,initialTrustEstablished:false,
    timestampAuthenticated:false,independentCustody:false,recoveryExercise:false,releaseEnabled:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert(process.argv.length===3&&process.argv[2]==='public-test');
    const result=await verify('public-test');
    assert(clock()<result.expiresExclusive);
    console.log(JSON.stringify(result));
  }catch{
    console.error('INCOMPLETE. No current comparison or trusted starting point.');
    process.exitCode=2;
  }
}
