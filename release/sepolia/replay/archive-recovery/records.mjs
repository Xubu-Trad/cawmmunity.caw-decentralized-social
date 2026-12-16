// Read the ordinary ordered proofs and contract code from one or more
// operator-provided record directories. Callers derive all names from the
// selected block, parent commitment and proof plan. No archive-supplied
// executable, outcome, URL, receipt, labeled identity or proof of trust.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {lstatSync,realpathSync} from 'node:fs';
import {join,resolve,sep} from 'node:path';
import {snapshot} from '../independent/acquire.mjs';
import {blocks} from '../portable-inputs/ancestry.mjs';
import {Missing} from './trie.mjs';
import {sha,json} from './references.mjs';

function present(path){
  // Only actual absence permits the next source. Errors and an invalid
  // retained item must remain visible, even if a later source has a copy.
  try{return lstatSync(path);}
  catch(err){if(err.code==='ENOENT')return null;throw err;}
}

export function separate(...paths){
  const resolved=paths.map(v=>resolve(v));
  for(const [i,a] of resolved.entries()){
    assert(a!==sep && resolved.every((b,j)=>i===j || (a!==b && !a.startsWith(b+sep))));
  }
  return resolved;
}

export function records(sources,number){
  assert(Array.isArray(sources) && sources.length>=1 && sources.length<=4);
  assert(blocks.some(t=>t.number===number));
  const stores=separate(...sources).map(base=>{
    assert(lstatSync(base).isDirectory() && realpathSync(base)===base);
    const folder=join(base,String(number));
    const entry=present(folder);
    if(entry)assert(entry.isDirectory() && realpathSync(folder)===folder);
    return {folder,available:!!entry,read:0,absent:0,digest:createHash('sha256')};
  });
  let active=null,closed=false;
  function read(name){
    assert(!closed);
    assert.match(name,/^(?:proof-\d{1,3}-\d{1,5}|(?:code|sibling)-0x[a-f0-9]{64})\.json$/);
    for(const [index,row] of stores.entries()){
      active=index;
      const path=join(row.folder,name);
      const item=row.available?present(path):null;
      if(!item){row.absent++;continue;}
      assert(item.isFile());
      const raw=snapshot(path);
      row.digest.update(json([number,name,sha(raw)]));
      row.read++;
      return raw;
    }
    active=null;
    throw new Missing('record');
  }
  function finish(){
    assert(!closed);
    closed=true;
    return stores.map(({available,read,absent,digest},index)=>({
      index,available,read,absent,orderedInputSha256:digest.digest('hex')
    }));
  }
  return {read,finish,active:()=>active};
}
