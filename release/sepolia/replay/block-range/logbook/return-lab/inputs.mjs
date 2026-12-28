// Fabricated data only. Both the operator record and the witness's inputs
// in this exercise come from the same local example, never a real chain.
import assert from 'node:assert/strict';
import {mkdirSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {successive} from '../photo-example.mjs';
import {observation} from '../transfer-boundaries.mjs';
import {names,put,bytes,digest,encode} from '../range-reader.mjs';
export const read=readFileSync;
export function folder(base,label){
  const f=join(base,label);
  mkdirSync(f,{mode:0o700});
  return f;
}
export function write(base,label,raw){
  const path=join(base,label);
  put(path,raw);
  return path;
}
export const storePin=(base,label,data)=>write(base,label,data+'\n');
export const remember=(base,label,file)=>storePin(base,label,bytes(read(file)));
const watch=({settings,held,round,reference})=>{
  const [,headers,,programs]=held;
  const tip=JSON.parse(headers.toString().trim().split('\n').at(-1)).hash.slice(2);
  const seal=digest(['caw/local-watch/1',reference,bytes(headers),bytes(programs)]);
  return {settings,tip,round,reference,headers,programs,seal};
};
export function setup(root){
  const source=folder(root,'example');
  const blocks=folder(source,'ordinary'),prior=folder(source,'prior'),pins=folder(source,'outside');
  const early=successive(11),last=successive(17);
  const original=last.held;
  names.forEach((file,i)=>write(blocks,file,original[i]));
  const a=watch(early),b=watch(last);
  for(const n of [11,12,15,16]){
    write(prior,'slots-'+n+'.ndjson',(n===11?early:successive(n)).held[4]);
  }
  const ref=(parent,key,v)=>storePin(parent,key,v);
  const opts={
    origin:b.settings.origin.slice(2),roles:encode(b.settings.roles),
    card:observation(a,b),round:last.round,expected:last.reference
  };
  const config=[blocks,prior,ref(pins,'origin',opts.origin),write(pins,'roles',opts.roles),
    '11',ref(pins,'early',a.tip),'17',ref(pins,'end',b.tip)];
  // Record the reference and challenge channel *apart from* the archive.
  // They are invented here. No claim of having authenticated an observer.
  function holder(side){
    const base=folder(root,side),inputs=folder(base,'separate'),work=join(base,'ordinary-work');
    const parent=ref(inputs,'origin',opts.origin),roles=write(inputs,'roles',opts.roles);
    const round=ref(inputs,'round',opts.round),expected=ref(inputs,'reference',opts.expected);
    const card=write(inputs,'card',opts.card),outside=ref(inputs,'outside',bytes(opts.card));
    return {base,inputs,work,proofWork:join(base,'proof-work'),parent,roles,round,expected,
      card,outside,archive:join(work,'ordinary'),proofs:join(base,'proofs'),
      seal:join(base,'seal'),receipt:join(base,'inventory')};
  }
  const holders=[holder('left'),holder('right')];
  assert.notEqual(holders[0].outside,holders[1].outside);
  return {config,holders,source};
}
