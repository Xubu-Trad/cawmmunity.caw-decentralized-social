// Offline only. A holder chooses which local files to inspect. A requester
// cannot name a file, a URL or an output path. Nothing is uploaded here.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {keccak256Hex as hash} from '../../../../reference/keccak256.mjs';
import {hash as word,readRecord} from '../block-range/parts/capture.mjs';
import {openFragments} from './store.mjs';

// Limit to one independently transportable part per invocation. Do not
// return other records, even if the selected node shared a larger proof.
export function select(parts,missing){
  assert(Array.isArray(missing)&&missing.length>0&&missing.length<=64);
  const wanted=new Map();
  for(const {kind,hash:id} of missing){
    assert(['node','code'].includes(kind)&&word(id)&&!wanted.has(kind+id));
    wanted.set(kind+id,{kind,hash:id});
  }
  openFragments(parts);
  const part={nodes:[],code:[]};
  let bytes=0;
  for(const {nodes,code} of parts){
    for(const [kind,items,target] of [['node',nodes,part.nodes],['code',code,part.code]]){
      for(const raw of items){
        const key=kind+hash(raw);
        if(wanted.delete(key)){
          target.push(raw);
          bytes+=raw.length/2-1;
          assert(bytes<=450000);
        }
      }
    }
  }
  part.nodes.sort();
  part.code.sort();
  return {part,bytes,remaining:Array.from(wanted.values())};
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const [out,kind,id,...files]=process.argv.slice(2);
    assert(files.length>=1&&files.length<=16);
    const requested=kind==='list'?readRecord(id,32768):[{kind,hash:id}];
    const {part,bytes,remaining}=select(files.map(f=>readRecord(f)),requested);
    const written=part.nodes.length+part.code.length;
    if(written)writeFileSync(out,JSON.stringify(part)+'\n',{flag:'wx',mode:0o600,flush:true});
    console.log(JSON.stringify({scope:'UNVERIFIED_CONTENT_ONLY',written,bytes,remaining}));
    if(remaining.length)process.exitCode=2;
  }catch{
    console.error('INCOMPLETE. fill.mjs NEW_FILE node|code HASH PART ... or NEW_FILE list REQUESTS_JSON PART ...');
    process.exitCode=1;
  }
}
