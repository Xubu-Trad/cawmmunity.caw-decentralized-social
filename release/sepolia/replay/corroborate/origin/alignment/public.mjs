// Historical public records ONLY. The local observation reader never imports
// this module. No previous result, provider name or embedded pin is a trust
// anchor. Read two earlier public headers before considering the newer one.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {decode} from '../../../independent/anchor.mjs';
import {fields,readHeader} from '../../../beacon/header.mjs';
import {hash,stamp} from '../collect.mjs';
import {age,period,uint,chain} from '../common-window.mjs';
import {matches} from '../common-source.mjs';
import {confirmSpan,confirmExecution} from '../common-reader.mjs';
import {inspectPrior} from '../turnover-guard.mjs';
import {verifyEarlier} from '../period-1455/earlier.mjs';
import {report} from '../completion.mjs';
import {bindEpoch} from './epoch.mjs';

const fixtures=[
  [372750,'9cb3976104b852b56c00c1d4af428c9768d4f3e871944a253238c0fb6f54b6bb'],
  [372754,'f4f283575751b92f567dd4dda38170fbfec6bb52f9d46425ba547c182df0f34a']
];

export function sample(i){
  const [epoch,digest]=fixtures[i];
  const bytes=readFileSync(new URL('epoch-'+epoch+'.json',import.meta.url));
  assert(bytes.length<524288&&hash(bytes)===digest,'different public sample');
  return decode(bytes);
}

function view(p,i){
  assert(fields(p,'route began head header finality update execution end')&&p.route===i);
  const {began,head,header,finality,update,end}=p;
  const times=[began,...[head,header,finality,update].map(x=>{
    assert(fields(x,'at value'));return x.at;
  }),end];
  assert(times.every((t,j)=>uint(t)&&(!j||t>=times[j-1])),'observation order');
  const {slot,root,message}=readHeader(header.value);
  matches(head.value,{slot,root});
  assert(age(slot,began,end,15)&&period(slot)===1456,'expired or wrong period');
  bindEpoch({slot,root},finality.value);
  assert.deepEqual(message,finality.value.data.finalized_header.beacon);
  assert(Array.isArray(update.value)&&update.value.length===1);
  const step=update.value[0],f=finality.value.data;
  assert(fields(finality.value,'version data')&&
    fields(f,'attested_header finalized_header finality_branch sync_aggregate signature_slot'));
  assert(fields(step,'version data')&&fields(step.data,
    'attested_header finalized_header finality_branch sync_aggregate signature_slot next_sync_committee next_sync_committee_branch'));
  assert(step.data.next_sync_committee_branch[0]===step.data.attested_header.execution_block_hash);
  assert(uint(+f.signature_slot)&&stamp(+f.signature_slot)<=finality.at-15,'signature too close to clock edge');
  return {slot,root};
}

export function alignment(bundle){
  assert(fields(bundle,'chain scope responses')&&bundle.chain===chain&&bundle.scope==='PUBLIC_SAMPLE_ONLY');
  const a=bundle.responses;
  assert(Array.isArray(a)&&a.length===2);
  const [left,right]=a.map(view);
  assert.deepEqual(left,right);
  assert(Math.max(...a.map(p=>p.end))-Math.min(...a.map(p=>p.began))<=90,'split observation');
  assert.deepEqual(a[0].update.value[0].data.next_sync_committee,a[1].update.value[0].data.next_sync_committee);
  assert.deepEqual(a[0].execution,a[1].execution);
  return left;
}

function verifyPath({held,set,rows},p,i){
  const point=view(p,i);
  const step=p.update.value[0],update=p.finality.value;
  assert(p.began>set.end+30);
  const {rotation,next}=rows[i].keys.advance(step,p.update.at-15);
  assert(rotation.from===1455&&rotation.to===1456&&rotation.participants>=342);
  const t=next.verify(update,p.execution,p.finality.at-15);
  assert(t.finalizedSlot===point.slot&&t.finalizedBeaconRoot===point.root&&
    t.participants>=342&&t.signatureSlot>point.slot&&t.executionTime===stamp(Number(p.execution.slotNumber)));
  // Geth receives the earlier root and raw bootstraps, committee updates
  // and finality packet. It receives no JS-derived roster or answer.
  for(const old of held){
    confirmSpan(old,old.bootstrap,{steps:[set.answers[i].step,step],update},t,true);
  }
  const end={...point,hash:t.executionHash,height:t.executionBlock,stateRoot:t.stateRoot};
  const gap=point.slot-Number(p.execution.slotNumber);
  // There is no separate parent proof in this public packet. Keep the
  // normal one-slot path. Never enlarge the acceptance window after a gap.
  if(gap===1)confirmExecution(end,{update,execution:p.execution});
  return {end,gap,rotationVotes:rotation.participants,signature:t.signatureSlot,votes:t.participants};
}

// A separate diagnosis of a fixed refusal. Require the refusal first.
// Check the older signature on its own merits without ever substituting
// it for the clock failure on the first route.
export function clockRefusal(prior){
  const b=sample(1),[first,second]=b.responses;
  assert.throws(()=>alignment(b),/signature too close/);
  assert.throws(()=>view(first,0),/signature too close/);
  assert.deepEqual(readHeader(first.header.value),readHeader(second.header.value));
  assert.deepEqual(first.execution,second.execution);
  const {end,gap,signature,votes,rotationVotes}=verifyPath(prior,second,1);
  assert(end.slot===372754*32&&gap===1);
  return {epoch:372754,outcome:'INCOMPLETE_CLOCK',ages:b.responses.map(
    p=>p.finality.at-stamp(+p.finality.value.data.signature_slot)),
    historicalSecondRouteOnly:{...end,gap,rotationVotes,signature,votes}};
}

export function checkRecord(prior,bundle){
  const point=alignment(bundle);
  const checks=bundle.responses.map((p,i)=>verifyPath(prior,p,i));
  const [{end,gap},other]=checks;
  assert.deepEqual(other.end,end);
  assert.equal(other.gap,gap);
  return {epoch:point.slot/32,...end,gap,
    outcome:gap===1?'HISTORICAL_COMPARISON_ONLY':'INCOMPLETE_PARENT_LINK',
    routes:checks.map(({rotationVotes,signature,votes})=>({rotationVotes,signature,votes}))};
}

export async function priorRecords(){
  assert(Object.values(networkInterfaces()).flat().every(n=>n.internal),'disconnect first');
  const {held,set}=await verifyEarlier();
  return {held,set,rows:inspectPrior(held,set)};
}

export async function replay(){
  assert(process.argv.length===2);
  const prior=await priorRecords();
  const records=fixtures.map(([epoch],i)=>{
    const record=i===1?clockRefusal(prior):checkRecord(prior,sample(i));
    assert.equal(record.epoch,epoch);
    return record;
  });
  return JSON.stringify({scope:'HISTORICAL_ONLY',priority1:'ON HOLD',witnessed:false,
    held:prior.held.map(h=>h.slot),periods:[1454,1455,1456],records,
    independentCustody:false,initialTrustEstablished:false,releaseEnabled:false});
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  await report(replay,'INCOMPLETE. No starting point accepted. Priority 1 recovery on hold.');
}
