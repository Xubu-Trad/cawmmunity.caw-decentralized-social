// Public, one-use data collection. Run from an empty working location.
// Only this plan and the existence of a previous attempt are read.
// Never combine this directory with private observations or held files.
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {clock,encode,store} from '../collect.mjs';
import {selection,timeAllowed,planPin} from './selection.mjs';
import {publicBeacon,publicExecution} from '../first-sample.mjs';
import {currentBatch,batchReason} from '../occupied.mjs';

function keep(name,object){
  const b=encode(object);
  assert(b.length<=1048576);
  const pin=store(name,b);
  assert(readFileSync(name).equals(b));
  return pin;
}

export async function capture(stage){
  const p=selection(),at=clock();
  timeAllowed(p,stage,at);
  const attempt=stage+'.attempt';
  assert(!existsSync(attempt),'attempt already made');
  keep(attempt,{scope:p.scope,stage,at,planPin});
  const hashes={};
  let completed;
  if(stage==='beacon'){
    const a=await publicBeacon();
    assert(+a.state.data.finalized.epoch*32===p.slot);
    completed=a.end;
    hashes.beacon=keep('beacon.json',a);
  }else if(stage==='execution'){
    const b=await publicExecution();
    assert([1,2].includes(p.returnSlot-Number(b.block.slotNumber)));
    completed=b.end;
    hashes.execution=keep('execution.json',b);
  }else{
    const {packets,batch}=await currentBatch();
    assert(packets.every(v=>Number(v.update.data.finalized_header.beacon.slot)===p.returnSlot));
    completed=batch.end;
    for(const [i,k] of p.proofSources.entries()){
      assert.equal(k,packets[i].label);
      hashes[k]=keep(k+'.json',packets[i]);
    }
    hashes.batch=keep('batch.json',batch);
  }
  const stored=clock();
  assert(at<=completed&&completed<=stored&&stored-at<=90);
  timeAllowed(p,stage,stored);
  return {scope:'PUBLIC_FILES_ONLY',stage,at,completed,stored,hashes};
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  try{
    assert.equal(process.argv.length,3);
    console.log(JSON.stringify(await capture(process.argv[2])));
  }catch(e){
    console.error('INCOMPLETE. '+(batchReason(e)??'Public observation unavailable or invalid.'));
    process.exitCode=2;
  }
}
