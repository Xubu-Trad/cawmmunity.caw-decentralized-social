// This historical command never requests missing files or runs a new clock.
// A locally recorded failure is not an attestation by a provider.
import assert from 'node:assert/strict';
import {networkInterfaces} from 'node:os';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {readPoint} from '../outside-return.mjs';
import {hash,stamp} from '../collect.mjs';
import {age,chain,checkPublicHead} from '../common-window.mjs';
import {verifySepoliaHeader} from '../../../../observer/headers.mjs';
import {decode} from '../../../independent/anchor.mjs';

const pins=Object.freeze({
  "selection": "a7451214df6bcd4879df0293249b981d8361d2609070ce796e7bbaa3724287fa",
  "beacon": "ba86f10186f2e68730f6b358c8c2ce4450cdce816a69ef52b404aaf86ccedd23",
  "execution": "32632a9a6cca59029384fcb72e84858ab46775c639c17f269f2a5bb2f4d86369",
  "incomplete": "496473f6fd983aa944d1b30c83d77c470c601d40e2f3d5b6ec8628c32dd9f0cc"
});

export function readSaved(name){
  assert(Object.hasOwn(pins,name));
  const raw=readPoint(fileURLToPath(new URL(name+'.json',import.meta.url)));
  assert.equal(hash(raw),pins[name]);
  return decode(raw);
}

export function original(){
  assert(Object.values(networkInterfaces()).flat().every(n=>n.internal));
  const plan=readSaved('selection'),a=readSaved('beacon'),e=readSaved('execution');
  const note=readSaved('incomplete');
  assert.equal(note.originalOutcome,'INCOMPLETE');
  assert.equal(note.verifiedBeforeExpiry,false);
  assert.equal(note.completedPacketsSaved,0);
  assert.equal(note.initialTrustEstablished,false);
  const {incomplete,...files}=pins;
  assert.deepEqual(note.inputs,files);
  assert(plan.chain===chain&&plan.returnSlot===plan.slot+64&&
    plan.expiresExclusive===stamp(plan.slot)+1800-plan.error&&note.cutoff===plan.expiresExclusive);
  assert(a.scope==='PUBLIC_BEACON_ONLY'&&e.scope==='PUBLIC_EXECUTION_ONLY'&&
    [a,e,note].every(r=>r.chain===chain));
  assert(plan.marked+30<a.began&&age(plan.slot,a.began,a.end,15)&&
    a.end+30<e.began&&age(plan.returnSlot,e.began,e.end,15));
  const first={slot:plan.slot,root:a.state.data.finalized.root};
  checkPublicHead(a.state,first);
  assert.deepEqual(e.block,e.repeat);
  const b=verifySepoliaHeader(e.block,{now:e.end,maxAgeSeconds:1785,maxFutureSeconds:0});
  assert([1,2].includes(plan.returnSlot-Number(e.block.slotNumber)));
  const ob=note.observation;
  assert(a.end===ob.firstAt&&e.end===ob.blockAt&&e.end<ob.committedBlockAt&&
    ob.committedBlockAt<ob.failedBy&&ob.failedBy<note.cutoff);
  assert(note.index===3&&note.selectedPosition===1&&note.source==='publicnode'&&
    note.httpStatus===null&&note.encoding===null&&note.observation.proofRequestAt===null);
  return {scope:'HISTORICAL_INPUTS_ONLY',originalOutcome:note.originalOutcome,
    first,later:{height:b.number,hash:b.hash},firstAt:a.end,laterAt:e.end,
    returnSlot:plan.returnSlot,cutoff:note.cutoff,httpStatus:null,encoding:null,
    proofAccepted:false,initialTrustEstablished:false,independentCustody:false,
    externalConfirmations:0,releaseEnabled:false};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert(process.argv.length===3&&['inputs','result'].includes(process.argv[2]));
    const report=original();
    if(process.argv[2]==='inputs')console.log(JSON.stringify(report));
    else{
      console.error('INCOMPLETE. No completed proof packets. HTTP status or encoding at lookup four.');
      process.exitCode=2;
    }
  }catch{
    console.error('INCOMPLETE. Check the public input files.');
    process.exitCode=2;
  }
}
