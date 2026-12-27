// Optional, local diagnosis for the frozen funded-transfer exercise.
// Never request a selection, open a provider, write evidence or issue a pin.
import {opendirSync} from 'node:fs';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {need} from '../state/trie.mjs';
import {bytes,names,one,openParts,pin,privateDir} from './range-reader.mjs';
import {prepare} from './transfer-boundaries.mjs';
import {isolated,separate} from './transfer-station.mjs';

const sizes={plan:5,before:6,held:8};
const part=h=>'slots-'+h+'.ndjson';

// Stop at the first extra entry. Never include a supplied file name in a
// result. All paths passed to one() below are derived from the agreed plan.
function gaps(folder,expected){
  privateDir(folder);
  const left=new Set(expected),dir=opendirSync(folder);
  try{
    for(let entry;(entry=dir.readSync())!==null;){
      if(!left.delete(entry.name))return -1;
    }
    return left.size;
  }finally{dir.closeSync()}
}

export function diagnose([mode,...args]){
  const phase=typeof mode==='string'&&Object.hasOwn(sizes,mode)?mode:null;
  let stage='OFFLINE_INPUTS',missing;
  const report=matched=>({
    scope:'PRIVATE_TRANSFER_DIAGNOSTIC_ONLY',phase,matched,firstIncompleteStep:matched?null:stage,
    ...(stage==='MISSING_PROOFS'?{missingFiles:missing}:{}),
    selectorRequested:false,receiptCreated:false,recoveryOutput:false,
    preOutageCustodyProved:false,builderOutageProved:false,independentCustody:false,
    independentlyAuthenticated:false,eligibleForWitness:false,signingEnabled:false,release:false
  });
  try{
    isolated();
    need(phase&&args.length===sizes[phase],'exact local inputs');
    separate(args);
    const [cardFile,outsideFile,folder,seal,prior,side,record,kept]=args;
    stage='WITNESS_CARD';
    const outside=pin(outsideFile),card=one(cardFile,4096);
    need(card.length&&bytes(card)===outside,'agreed observations');
    stage='ORIGINAL_RECEIPT';
    const retained=pin(prior),original=one(seal,1024);
    need(original.length&&bytes(original)===retained&&retained!==outside,'earlier inventory');
    stage='ORDINARY_FILES';
    need(gaps(folder,names)===0,'ordinary set');
    const ordinary=openParts(folder);
    stage='HISTORY_AND_HANDOFF';
    const plan=prepare({card,outside,original,retained,ordinary});
    const expected=plan.required.map(part);
    if(phase==='plan')return {...report(true),neededLocally:expected};

    let receipt,supplement;
    if(phase==='held'){
      stage='HELD_RECEIPT';
      supplement=pin(kept);
      receipt=one(record,4096);
      need(receipt.length&&bytes(receipt)===supplement,'unchanged earlier receipt');
    }
    stage='SUPPLEMENT_DIRECTORY';
    missing=gaps(side,expected);
    if(missing!==0){
      stage=missing<0?'EXTRA_FILES':'MISSING_PROOFS';
      return report(false);
    }
    stage='PROOF_FILE';
    const proofs=new Map();
    let size=0;
    for(const h of plan.required){
      const raw=one(join(side,part(h)),8<<20);
      need((size+=raw.length)<=32<<20,'proof budget');
      proofs.set(h,raw);
    }
    stage='PROOF_VALIDATION';
    if(phase==='before'){
      plan.inventory(proofs); // Validate every proof, discard the in-memory inventory.
    }else{
      try{
        plan.restore(proofs,receipt,supplement);
      }catch{
        // A different ordering or encoding can still prove the right state.
        // Distinguish it from broken proofs without accepting a replacement.
        plan.inventory(proofs);
        stage='HELD_COMPARISON';
        return report(false);
      }
    }
    return report(true);
  }catch{return report(false)}
}

if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const result=diagnose(process.argv.slice(2));
  console.log(JSON.stringify(result));
  if(!result.matched)process.exitCode=2;
}
