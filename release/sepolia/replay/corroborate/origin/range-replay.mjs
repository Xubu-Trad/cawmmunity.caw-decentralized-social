// Public, historical software comparison. This command reads fixed public
// sample files only. It never asks anyone for a name or an earlier receipt.
import assert from 'node:assert/strict';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {networkInterfaces} from 'node:os';
import {decode} from '../../independent/anchor.mjs';
import {hash,encode} from './collect.mjs';
import {chain,age,uint} from './common-window.mjs';
import {readPoint} from './outside-return.mjs';
import {bootstrapPin,chronology,linkedFromStart,reopenWindow} from './common-reader.mjs';
import {readLater,corroborate} from './first-cross.mjs';
import {savedPair} from './period-1455/earlier.mjs';
import {checkPages,compareHeld} from './history-range.mjs';

const offline=()=>assert(Object.values(networkInterfaces()).flat().every(n=>n.internal));
const samples=Object.freeze({
  publicnode:'22885d5c41218719802fce7ab6e2fb343026130f37fc2a22b7915de947a3ccb6',
  lodestar:'e95cc23966c1f708a71650bf588863926db00c6dd17ddc5828e79e1a7e76aa89'
});
export function rangeSample(label){
  offline();
  assert(Object.hasOwn(samples,label));
  const name='first-evidence/'+label+'-range.json';
  const b=readPoint(fileURLToPath(new URL(name,import.meta.url)));
  assert.equal(hash(b),samples[label]);
  const data=decode(b);
  assert(encode(data).equals(b));
  return data;
}

export async function publicRows(value,label,held,mark){
  offline();
  const {began,end,packet:p,pages}=value;
  assert(value.scope==='PUBLIC_HISTORY_PAGES_ONLY'&&value.chain===chain&&
    p.label===label&&p.schema==='caw/sepolia/window-linked-hold/1');
  assert(uint(began)&&uint(end)&&began<=p.began&&p.end<=end&&end-began<=90);
  const {slot,root,bootstrap}=held;
  const prior=bootstrapPin(bootstrap);
  assert(prior.slot===slot&&prior.root===root);
  const timing=chronology(p,label,{slot,root},mark,15,end,'public-example');
  assert(timing.slot===11918944&&age(timing.slot,began,end,15)&&end<timing.expires);
  const signed=linkedFromStart({slot,root},bootstrap,p);
  const tip=bootstrapPin(p.tip);
  assert(tip.slot===signed.slot&&tip.root===signed.root&&tip.slot===timing.slot);
  assert.deepEqual(bootstrap.data.current_sync_committee,p.tip.data.current_sync_committee);
  const rows=await checkPages(signed,p,pages);
  // The strict four-point verification remains mandatory in the original
  // procedures. Demonstrate its refusal here, never override an earlier result.
  await assert.rejects(reopenWindow({
    finalizedSlot:signed.slot,executionHash:signed.hash,stateRoot:signed.stateRoot
  },p.proof,{slot,root}),{code:'HISTORY_GAP'});
  const {signatureSlot,participants,...state}=signed;
  return {rows,state,signatureSlot,participants};
}

export function bothRoutes(a,b){
  assert.deepEqual(a.state,b.state);
  assert.deepEqual(a.rows,b.rows);
  return a.rows;
}

export async function replayRange(){
  offline();
  const earlier=await corroborate(),held=savedPair();
  assert(held[0].slot===earlier.priorSlot&&held[1].slot===earlier.signedState.slot&&
    held[1].root===earlier.signedState.root);
  const mark=Math.max(...Object.keys(samples).map(k=>readLater(k).end));
  const two=Object.keys(samples).map(rangeSample);
  const began=Math.min(...two.map(p=>p.packet.began)),end=Math.max(...two.map(p=>p.end));
  assert(two.every(p=>p.began===began)&&end-began<=90&&began>mark+30);
  const routes=[];
  for(const [i,label] of Object.keys(samples).entries()){
    routes.push(await publicRows(two[i],label,held[1],mark));
  }
  const rows=bothRoutes(...routes),boots=held.map(p=>p.bootstrap);
  const summary=compareHeld(rows,boots.map(bootstrapPin),boots);
  const gaps=rows.filter(r=>r.root===null).map(r=>r.slot);
  assert.deepEqual(gaps,[11918912,11918240]);
  assert.equal(summary.comparison,'HELD_POINTS_AGREE');
  offline();
  return {scope:'PUBLIC_POINT_HISTORY_ONLY',began,end,slots:held.map(v=>v.slot),
    signedState:routes[0].state,signatures:routes.map(r=>r.signatureSlot),
    votes:routes.map(r=>r.participants),lookups:rows.length,gaps,
    strictWindow:'HISTORY_GAP',originalOutcome:earlier.originalOutcome,
    externalConfirmations:0,initialTrustEstablished:false,timestampAuthenticated:false,
    ...summary};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert.equal(process.argv.length,2);
    console.log(JSON.stringify(await replayRange()));
  }catch{
    console.error('INCOMPLETE. No public point comparison.');
    process.exitCode=2;
  }
}
