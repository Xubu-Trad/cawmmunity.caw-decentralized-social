// Fixed-range, disconnected check. No earlier root, selection or identity
// is provided to either route. Supplied roots must come from separate custody.
import assert from 'node:assert/strict';
import {networkInterfaces} from 'node:os';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {proveSlots,word} from '../../../observer/state.mjs';
import {decode} from '../../independent/anchor.mjs';
import {encode,stamp,beacon,digest} from './collect.mjs';
import {historyAddress,boundary,keys,slots} from './common-window.mjs';
import {bootstrapPin} from './common-reader.mjs';

const code='0xf57acd40259872606d76197ef052f3d35588dadf919ee1f0e3cb9b62d3f4b02c';

export function gethRange(packet,signed,pages){
  assert(Object.values(networkInterfaces()).flat().every(n=>n.internal));
  const {slot,root}=signed;
  const input=encode({pages,first:{signed:{slot,root},tip:packet.update.data.finalized_header,
    previous:packet.preceding.data.header.message,execution:packet.execution,proof:packet.proof}});
  assert(input.length<1048576);
  return decode(execFileSync('go',['run','-mod=readonly',
    fileURLToPath(new URL('../lineage.go',import.meta.url)),'--epoch-range'],{
    cwd:fileURLToPath(new URL('../../geth/',import.meta.url)),input,timeout:90000,
    killSignal:'SIGKILL',stdio:['pipe','pipe','pipe'],maxBuffer:8192,
    env:{...process.env,GOTOOLCHAIN:'local',GOPROXY:'off',GOWORK:'off',GOFLAGS:'',CGO_ENABLED:'0'}}));
}

export async function javascriptRange(signed,proofs){
  assert(Object.values(networkInterfaces()).flat().every(n=>n.internal));
  assert(boundary(signed.slot)&&beacon(signed.hash)&&beacon(signed.stateRoot));
  assert.equal(proofs.length,8);
  const rows=[],used=new Set();
  for(let i=0;i<proofs.length;i++){
    const base=signed.slot-128*i,requested=keys(base);
    const block={blockHash:signed.hash,requireCanonical:true};
    const read=await proveSlots({executionHash:signed.hash,stateRoot:signed.stateRoot},async(method,args)=>{
      assert.equal(method,'eth_getProof');
      assert.deepEqual(args,[historyAddress,requested,block]);
      return proofs[i];
    },historyAddress,code,requested);
    for(const [j,slot] of slots(base).entries()){
      const time=BigInt(stamp(slot+1)),stored=read(requested[2*j]);
      assert(stored>=BigInt(stamp(0))&&stored<=time&&(time-stored)%(12n*8191n)===0n);
      const value=word(read(requested[2*j+1]));
      assert(beacon(value));
      // A timestamp from an older turn of the ring cannot fill a gap.
      const root=stored===time?value:null;
      if(root!==null){
        assert(!used.has(root));used.add(root);
      }
      rows.push({slot,root});
    }
  }
  return rows;
}

// A candidate archive must never choose the list of observations to compare.
// Caller authenticates pins independently and retains them outside the files.
// Do not return positions, roots or missing indices in private results.
export function compareHeld(rows,pins,bootstraps){
  assert(Array.isArray(rows)&&rows.length===32&&Array.isArray(pins)&&Array.isArray(bootstraps));
  assert(pins.length>=1&&pins.length<=32&&pins.length===bootstraps.length);
  const seen=new Set();
  for(const [i,r] of rows.entries()){
    assert(boundary(r.slot)&&r.slot===rows[0].slot-32*i);
    if(r.root!==null){
      assert(beacon(r.root)&&!seen.has(r.root));
      seen.add(r.root);
    }
  }
  let wrong=false,unknown=false,previous=0;
  for(const [i,pin] of pins.entries()){
    assert(pin.slot>previous&&boundary(pin.slot)&&beacon(pin.root)&&digest(pin.digest));
    previous=pin.slot;
    // A missing file and a file contradicting a held pin are different.
    const row=rows.find(r=>r.slot===pin.slot);
    if(!row||row.root===null)unknown=true;
    else if(row.root!==pin.root)wrong=true;
    if(bootstraps[i]===null)unknown=true;
    else{
      const actual=bootstrapPin(bootstraps[i]);
      if(actual.root!==pin.root||actual.slot!==pin.slot||actual.digest!==pin.digest)wrong=true;
    }
  }
  const comparison=wrong?'CONFLICT':unknown?'INCOMPLETE':'HELD_POINTS_AGREE';
  return {comparison,missingSelectedEvidence:unknown,wholeHistoryEstablished:false,
    custodyEstablished:false,acceptedCheckpoint:false,releaseEnabled:false};
}

// Both readers must verify all pages. A malformed, missing or inconsistent
// proof stops the whole comparison before looking at any retained evidence.
export async function checkPages(signed,packet,pages){
  assert(pages.length===7&&packet.execution.hash===signed.hash&&
    packet.execution.stateRoot===signed.stateRoot&&Number(packet.execution.number)===signed.height);
  const rows=await javascriptRange(signed,[packet.proof,...pages]);
  assert.deepEqual(rows,gethRange(packet,signed,pages));
  return rows;
}
