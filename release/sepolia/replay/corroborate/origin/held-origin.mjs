// Optional returning-reader veto. Only a trusted local observer can supply
// earlier roots. No service receives those roots, a requested lookup or
// the proposed current root. A match does not confer initial trust.
import assert from 'node:assert/strict';
import {report as reportCompletion} from './completion.mjs';
import {fstatSync,readFileSync} from 'node:fs';
import {networkInterfaces} from 'node:os';
import {pathToFileURL} from 'node:url';
import {fields} from '../../beacon/header.mjs';
import {decode} from '../../independent/anchor.mjs';
import {clock,stamp,encode,digest,beacon} from './collect.mjs';
import {chain,age,boundary,uint,period} from './common-window.mjs';
import {controls,isolate,only} from './common-private.mjs';
import {retainedFile} from './common-prepare.mjs';
import {bootstrapPin,linkedFromStart,chronology} from './common-reader.mjs';
import {readRetained,verifyRetained} from './turnover-guard.mjs';
import {checkPages,compareHeld} from './history-range.mjs';
import {onTime} from './first-use.mjs';

const offline=()=>assert(Object.values(networkInterfaces()).flat().every(n=>n.internal));
const shape=(o,keys)=>assert(fields(o,keys));
const priorTo=(a,b)=>uint(a)&&uint(b)&&a+30<b;
const pin=({slot,root,digest})=>({slot,root,digest});
const labels=['publicnode','lodestar'];

function origins(record){
  shape(record,'schema chain points');
  assert(record.schema==='caw/sepolia/held-origins/1'&&record.chain===chain);
  const v=record.points;
  assert(Array.isArray(v)&&v.length===2);
  for(const a of v){
    shape(a,'slot root digest observedAt');
    assert(age(a.slot,a.observedAt,a.observedAt,15)&&beacon(a.root)&&digest(a.digest));
  }
  const [a,b]=v;
  assert(a.slot<b.slot&&period(a.slot)===period(b.slot)&&a.root!==b.root&&a.digest!==b.digest);
  assert(priorTo(a.observedAt,b.observedAt));
  return v;
}

// This mode requires a new observation through a separate authenticated
// route. Do not construct it by reading the public proof bundle.
export function preflight(record,note,groups,now){
  offline();
  const [a,b]=origins(record);
  controls(groups);
  shape(note,'schema chain observedAt slot root');
  assert(note.schema==='caw/sepolia/outside-recent/1'&&note.chain===chain&&beacon(note.root));
  const {slot,root,observedAt}=note;
  assert(uint(now)&&observedAt<=now&&age(slot,observedAt,observedAt,15)&&now+15<stamp(slot)+1800);
  assert(root!==a.root&&root!==b.root&&slot>b.slot&&slot-a.slot<=1024);
  assert(priorTo(b.observedAt,observedAt)&&b.observedAt+15<stamp(slot));
  return stamp(slot)+1785;
}

function heldPair(record,boots){
  const points=origins(record);
  assert(Array.isArray(boots)&&boots.length===2);
  return points.map((row,i)=>{
    const bootstrap=boots[i],checked=bootstrapPin(bootstrap);
    assert.deepEqual(checked,pin(row));
    return {slot:row.slot,root:row.root,bootstrap};
  });
}

// Do not let a new packet supply its own trusted committee. For one
// turnover both earlier states must commit to the same new keys. Prove
// this twice before using the bridge. Its occupied root must also appear
// in the authenticated history below. No keys are saved or installed.
export function starts(held,bridge,slot){
  offline();
  const p=period(held[0].slot);
  assert(held.length===2&&period(held[1].slot)===p&&boundary(slot));
  assert(slot>held[1].slot&&slot-held[0].slot<=1024);
  if(period(slot)===p){
    assert.equal(bridge,null);
    assert.deepEqual(held[0].bootstrap.data.current_sync_committee,
      held[1].bootstrap.data.current_sync_committee);
    return held;
  }
  assert(period(slot)===p+1&&period(slot-64)===period(slot));
  const x=bootstrapPin(bridge);
  assert.equal(x.slot,slot-64);
  const next=bridge.data.current_sync_committee;
  const roots=verifyRetained(held,next);
  assert.deepEqual(readRetained(held,next),roots);
  return [{slot:x.slot,root:x.root,bootstrap:bridge}];
}

async function signedRows(anchors,sample){
  const {packet:p,pages}=sample;
  const results=anchors.map(({slot,root,bootstrap})=>{
    assert.deepEqual(bootstrap.data.current_sync_committee,p.tip.data.current_sync_committee);
    return linkedFromStart({slot,root},bootstrap,p);
  });
  for(const other of results.slice(1))assert.deepEqual(other,results[0]);
  const {signatureSlot,participants,...state}=results[0];
  const tip=bootstrapPin(p.tip);
  assert(tip.slot===state.slot&&tip.root===state.root);
  assert.deepEqual(p.tip.data.header,p.update.data.finalized_header);
  assert.equal(p.tip.data.header.execution_block_hash,state.hash);
  const rows=await checkPages(state,p,pages);
  return {rows,state,signatureSlot,participants};
}

// This function is deliberately blind to the proposed outside note.
// The CLI compares it only after deriving a signed tip through both routes.
export async function deriveHeld(record,boots,bridge,pair,now){
  offline();
  const held=heldPair(record,boots),mark=record.points[1].observedAt;
  assert(Array.isArray(pair)&&pair.length===2&&uint(now));
  const began=Math.min(...pair.map(s=>s.packet.began)),end=Math.max(...pair.map(s=>s.end));
  assert(uint(began)&&uint(end)&&end<=now&&end-began<=90&&priorTo(mark,began));
  const targets=pair.map((sample,i)=>{
    shape(sample,'scope chain began end packet pages');
    const p=sample.packet;
    assert(sample.scope==='PUBLIC_HISTORY_PAGES_ONLY'&&sample.chain===chain);
    assert(sample.began===began&&uint(sample.end)&&p.end<=sample.end);
    assert(p.schema==='caw/sepolia/window-linked-hold/1'&&p.label===labels[i]);
    const target=Number(p.update.data.finalized_header.beacon.slot);
    assert(boundary(target)&&age(target,began,end,15)&&now+15<stamp(target)+1800);
    assert(mark+15<stamp(target)&&period(target-64)===period(target));
    // The short-window clock guard uses the same public two-epoch offset
    // on every run. It is never given a privately selected position.
    const order=chronology(p,labels[i],{slot:target-64},mark,15,now,'public-example');
    assert.equal(order.slot,target);
    return target;
  });
  assert.equal(targets[0],targets[1]);
  const anchors=starts(held,bridge,targets[0]);
  const a=await signedRows(anchors,pair[0]),b=await signedRows(anchors,pair[1]);
  assert.deepEqual(a.state,b.state);
  assert.deepEqual(a.rows,b.rows);
  const pins=record.points.map(pin),files=boots.slice();
  if(bridge!==null){pins.push(bootstrapPin(bridge));files.push(bridge)}
  const comparison=compareHeld(a.rows,pins,files);
  assert.equal(comparison.comparison,'HELD_POINTS_AGREE');
  assert.equal(a.state.slot,targets[0]);
  offline();
  return {slot:a.state.slot,root:a.state.root,signatures:[a.signatureSlot,b.signatureSlot],
    votes:[a.participants,b.participants],missingLookups:a.rows.filter(r=>r.root===null).length,
    rotations:bridge===null?0:1};
}

export function compareCandidate(derived,note){
  assert(derived.slot===note.slot&&derived.root===note.root);
  return {scope:'RELATIVE_COMPARISON_ONLY',externalConfirmations:0,initialTrustEstablished:false,
    custodyEstablished:false,sourceIndependenceEstablished:false,completeHistory:false,
    timestampAuthenticated:false,acceptedCheckpoint:false,releaseEnabled:false};
}

const fds=[[0,1024],[3,512],[4,32768],[5,131072],[6,131072],[7,131072],[8,1048576],[9,1048576]];
function readAll(){
  isolate();
  only([]);
  const seen=new Set(),parts=[],meta=[];
  for(const [fd,limit] of fds){
    const mode=readFileSync('/proc/self/fdinfo/'+fd,'utf8').match(/^flags:\s+([0-7]+)$/m);
    assert(mode&&(parseInt(mode[1],8)&3)===0);
    const stat=fstatSync(fd,{bigint:true}),key=stat.dev+'/'+stat.ino;
    assert(!seen.has(key));
    seen.add(key);
    meta.push([key,String(stat.ctimeNs),String(stat.mtimeNs)]);
    const raw=retainedFile(fd,limit),item=decode(raw);
    assert(encode(item).equals(raw));
    parts.push(item);
    if(parts.length===3)preflight(...parts,clock());
  }
  return {parts,meta};
}

export async function checkLocal(){
  assert.equal(process.argv.length,2);
  const begin=clock(),tick=process.hrtime.bigint(),saved=readAll();
  const [record,note,groups,older,newer,bridge,...pair]=saved.parts;
  const until=preflight(record,note,groups,begin);
  assert(pair.every(s=>priorTo(note.observedAt,s.packet.began)));
  const derived=await deriveHeld(record,[older,newer],bridge,pair,begin);
  const report=compareCandidate(derived,note);
  assert(encode(readAll()).equals(encode(saved)));
  isolate();
  only([]);
  onTime(begin,clock(),until,process.hrtime.bigint()-tick);
  return report;
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  await reportCompletion(async()=>{
    await checkLocal();
    return 'Two retained points agree with the proposed history. Full continuity, origin and custody remain unconfirmed.';
  },'INCOMPLETE. No checkpoint accepted. Keep your existing records. Do not restart through the first-use procedure.');
}
