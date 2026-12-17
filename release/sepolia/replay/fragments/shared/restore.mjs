// Restore both public reference parents without a live provider. The proof
// opening is useful on its own when only the repository is available.
import assert from 'node:assert/strict';
import {join,resolve} from 'node:path';
import {mkdirSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {readRecord,pathOf} from '../../block-range/parts/capture.mjs';
import {sample,check} from '../first.mjs';
import {openFragments} from '../store.mjs';
import {packRaw} from '../repair.mjs';
import {records} from './records.mjs';
import {heights,readDictionary,save,sha,json} from './dictionary.mjs';

export function parts({nodes,code}){
  // Reuse the ordinary fragment packer's original byte and piece limits.
  const groups=[];
  for(let i=0;i<nodes.length;i+=64)groups.push({accountProof:nodes.slice(i,i+64),storageProof:[]});
  return packRaw([...groups,...code]);
}

export function subset(inventory,height){
  const i=heights.indexOf(height);
  assert(i>=0);
  return inventory.inputs[i];
}

export function openExamples(inventory,emit=()=>{}){
  const paths=[];
  for(const height of heights){
    const {target,proof:prior}=sample(height);
    const database=openFragments(parts(subset(inventory,height)));
    const result=[];
    for(let i=1;i<=2;i++){
      const address='0x'+String(i).padStart(40,'0');
      const {proof}=database.proofOnly(target.stateRoot,address);
      const {normalizedProofSha256}=check({...target,address},proof);
      if(i===1)assert.deepEqual(proof,prior);
      const name='proof-'+(i-1)+'-0.json';
      const bytes=json(proof);
      emit(height,name,bytes);
      result.push({name,address,nodes:proof.accountProof.length,
        bytes:bytes.length,fileSha256:sha(bytes),normalizedProofSha256});
    }
    paths.push({block:height,parent:target.selector.blockHash,stateRoot:target.stateRoot,result});
  }
  return {scope:'TWO_PUBLIC_PATHS_EACH',paths,dictionary:inventory.summary,
    executionVerified:false,freshAcquisition:false,independentCustody:false};
}

export async function restore(inventory,height,base,out){
  const {repair}=await import('../parent.mjs');
  const source=subset(inventory,height);
  const items=parts(source);
  const work=join(out,'pieces-'+height);
  mkdirSync(work,{mode:0o700});
  const files=items.map((entry,i)=>{
    const file=join(work,'part-'+i+'.json');
    save(file,json(entry));
    return file;
  });
  const dir=join(out,String(height));
  const checked=await repair(height,base,dir,files);
  const expected=readRecord(new URL('../loss-'+height+'.json',import.meta.url));
  assert.equal(checked.status,'PASS_WITHIN_SCOPE');
  assert.equal(checked.inputSha256,expected.restoredInputSha256);
  assert.equal(checked.executionVerified,false);
  const consumed=records(dir);
  for(const kind of ['nodes','code'])assert.deepEqual([...consumed[kind]].sort(),source[kind]);
  return {...checked,allPreimagesUsed:true};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [mode,...args]=process.argv.slice(2);
    const inventory=readDictionary();
    let result;
    if(mode==='sample'&&args.length===0){
      result=openExamples(inventory);
    }else if(mode==='examples'&&args.length===1){
      const out=resolve(args[0]);
      mkdirSync(out,{mode:0o700});
      for(const h of heights)mkdirSync(join(out,String(h)),{mode:0o700});
      result=openExamples(inventory,(n,file,bytes)=>save(join(out,String(n),file),bytes));
    }else{
      assert(mode==='restore'&&args.length===3);
      const bases=args.slice(0,2).map(pathOf);
      const out=resolve(args[2]);
      mkdirSync(out,{mode:0o700});
      const inputs=[];
      for(const [i,base] of bases.entries())inputs.push(await restore(inventory,heights[i],base,out));
      result={scope:'HISTORICAL_INPUTS_ONLY',inputs,executionVerified:false,independentCustody:false};
    }
    console.log(JSON.stringify(result,null,2));
  }catch{
    console.error('INCOMPLETE. Check the material, base records, pinned environment and new output directory.');
    process.exitCode=1;
  }
}
