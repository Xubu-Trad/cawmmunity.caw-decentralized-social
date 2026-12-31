// Historical diagnostic only. An EIP-4788 key names the child's timestamp.
// It does not assert the parent's slot. Never accept a substitute boundary.
import assert from 'node:assert/strict';
import {networkInterfaces} from 'node:os';
import {pathToFileURL,fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
import {readHeader} from '../../../beacon/header.mjs';
import {decode} from '../../../independent/anchor.mjs';
import {readPoint} from '../outside-return.mjs';
import {hash,stamp,encode} from '../collect.mjs';
import {bootstrapPin,reopenWindow} from '../common-reader.mjs';
import {age} from '../common-window.mjs';
import {direct,second} from '../cold-holder.mjs';
import {gethRows} from '../direct-history.mjs';
import {reproduceFirst,readStop} from './replay.mjs';

const chain=11155111,selected=11918432,later=11918464,cutoff=1798755801;
const pins=Object.freeze({
  reference:'5e07a7e08de75b979c2f2c818e5ee7d3a7a2a4086aa3848e99a808992a2d9115',
  'after-cutoff':'3bc8e01acc9e9f792b3f1cb1bf77488ba5569b588264347ee049d8ff4847b09d',
  'publicnode-diagnostic':'a686db94afa43e9ac6a3f5d4527877696bda1ec4f1a448ce52cc6b2b9e586d9d',
  'lodestar-diagnostic':'11e80aff740caacdb0be90ce6106ac115b2c287f2e6d9a1d54394df8dd599f7d'
});
const offline=()=>assert(Object.values(networkInterfaces()).flat().every(n=>n.internal));
function input(name){
  assert(Object.hasOwn(pins,name));
  const bytes=readPoint(new URL(name+'.json',import.meta.url));
  assert.equal(hash(bytes),pins[name]);
  return decode(bytes);
}

// The state proof authenticates the parent root. Recompute the header root
// before using its slot. The child from the API is only a cross-check.
function link(rows,peer,pair){
  const parent=readHeader(pair.parent),child=readHeader(pair.child);
  assert.equal(rows.length,4);
  assert.equal(rows[0].slot,selected);
  assert.equal(rows[0].root,parent.root);
  assert.equal(child.slot,selected+1);
  assert.equal(child.message.parent_root,parent.root);
  assert.equal(parent.slot,selected-1);
  assert.deepEqual(rows[2],peer);
  const result={parentSlot:parent.slot,parentRoot:parent.root,childTimestamp:stamp(child.slot)};
  const file=p=>fileURLToPath(new URL(p,import.meta.url));
  const comparison=execFileSync('go',['run','-mod=readonly',file('parent.go')],{
    cwd:file('../../../onboard/chain/'),timeout:90000,killSignal:'SIGKILL',
    input:encode({row:rows[0],parent:parent.message,child:child.message}),maxBuffer:1024,
    stdio:['pipe','pipe','pipe'],
    env:{...process.env,CGO_ENABLED:'0',GOPROXY:'off',GOFLAGS:'',GOTOOLCHAIN:'local',GOWORK:'off'}
  });
  assert.deepEqual(decode(comparison),result);
  return result;
}

async function inspect(sample,pair,peer,bootstrap,earliest){
  const {packet:p,proof,received}=sample;
  assert.equal(sample.scope,'POST_CUTOFF_PUBLIC_GAP_DIAGNOSTIC_ONLY');
  assert.equal(sample.chain,chain);
  assert.equal(p.chain,chain);
  assert.equal(p.schema,'caw/sepolia/direct-finality/1');
  assert.equal(p.label,pair.label);
  assert([p.began,p.arrived,p.seen,p.end,received].every(Number.isSafeInteger));
  assert(earliest<p.began&&p.began<=p.arrived&&p.seen<=p.end&&p.end<=received);
  assert(p.seen-p.arrived>=16&&p.seen-p.arrived<=30&&age(later,p.began,received,15));
  const frame={at:p.seen,tip:p.update,execution:p.execution};
  const js=direct(peer,bootstrap,frame,[]);
  second(peer,bootstrap,frame,[],js,15);
  const {participants,signatureSlot,...state}=js;
  assert.equal(state.slot,later);
  assert.equal(state.rotations,0);
  assert(stamp(signatureSlot)<=p.arrived);
  assert.equal(bootstrapPin(p.tip).root,state.root);
  const before=readHeader(p.preceding);
  assert.equal(before.root,p.update.data.finalized_header.beacon.parent_root);
  assert.equal(before.slot,later-1);
  const tip={finalizedSlot:state.slot,executionHash:state.hash,stateRoot:state.stateRoot};
  const rows=await reopenWindow(tip,proof,peer);
  assert.deepEqual(gethRows({...p,proof},js),rows);
  return {state,rows,evidence:link(rows,peer,pair),signatureSlot,participants};
}

export async function diagnose(){
  offline();
  const labels=['publicnode','lodestar'];
  const a=input('after-cutoff'),samples=labels.map(label=>input(label+'-diagnostic'));
  const stop=readStop(),first=reproduceFirst();
  assert.equal(stop.returnSlot,selected);
  assert.equal(first.unconfirmedLaterSlot,selected);
  const {slot,root}=first.first,peer={slot,root};
  const {bootstrap}=input('reference'),pin=bootstrapPin(bootstrap);
  assert.equal(pin.slot,slot);
  assert.equal(pin.root,root);
  assert.equal(a.scope,'POST_CUTOFF_PUBLIC_HEADERS_ONLY');
  assert.equal(a.chain,chain);
  assert(a.began>cutoff&&a.end>=a.began);
  assert.deepEqual(a.rows.map(p=>p.label),labels);
  const from=Math.min(...samples.map(s=>s.packet.began));
  const until=Math.max(...samples.map(s=>s.received));
  assert(age(later,from,until,15));
  const checks=[];
  for(const [i,sample] of samples.entries()){
    checks.push(await inspect(sample,a.rows[i],peer,bootstrap,a.end));
  }
  const [left,right]=checks;
  assert.deepEqual(left.state,right.state);
  assert.deepEqual(left.rows,right.rows);
  assert.deepEqual(left.evidence,right.evidence);
  offline();
  return {scope:'POST_CUTOFF_HISTORICAL_ONLY',originalOutcome:stop.scope,originalReason:null,
    selectedSlot:selected,selectedSlotOccupied:false,...left.evidence,signedState:left.state,
    signatures:checks.map(x=>x.signatureSlot),votes:checks.map(x=>x.participants),
    historyCheckCompleted:false,externalConfirmations:0,independentCustody:false,
    initialTrustEstablished:false,timestampAuthenticated:false,releaseEnabled:false};
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert.equal(process.argv.length,2);
    console.log(JSON.stringify(await diagnose()));
  }catch{
    console.error('INCOMPLETE. No signed diagnostic.');
    process.exitCode=2;
  }
}
