// Local fictional source material. Offline reader code never imports this file.
import {join} from 'node:path';
import {writeFileSync,readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {example} from './rehearsal.mjs';
import {unpack} from './recover.mjs';
import {retain} from './retain.mjs';
import {answer} from '../state/project.mjs';
import {requests} from './inventory.mjs';

export const put=(path,bytes)=>writeFileSync(path,bytes,{flag:'wx',mode:0o600});
export const encode=rows=>Buffer.from(rows.map(x=>JSON.stringify(x)+'\n').join(''));
export function sample(folder){
  const frame=['before','after','published','withdrawn'];
  if(!folder){
    const [files,options]=example();
    return {files,options,table:n=>readFileSync(new URL('./example/'+frame[n-11]+'.json',import.meta.url))};
  }
  const data=name=>readFileSync(join(folder,name));
  const table=n=>data(frame[n-11]+'.json');
  const {tip,binding,end,scope}=JSON.parse(data('pins.json'));
  assert.equal(scope,'INVENTED_RECEIPT_EXAMPLE');
  assert.equal(tip,'0xb8fca15de7f593ab8a5fc4df28121f90184770409202e62939544541583ab79b');
  assert.equal(binding,'c8e87a9c601b9a3aab6e56a7a85ee2e0985c56a3b4f61b0a9210b86898ff3aee');
  assert.equal(end,14);
  const roles=JSON.parse(table(11))[3].map(r=>r.slice(0,2));
  return {files:['blocks','receipts','proofs'].map(n=>data(n+'.ndjson')),
    options:{tip,binding,end,roles,points:[11,12,13,14]},table};
}
export function feed({files,options}){
  const {blocks,batches,proofs}=unpack(files,options.end);
  return async(method,p)=>{
    if(method==='eth_chainId')return '0xaa36a7';
    if(method==='eth_getBlockByNumber')return blocks.get(Number(p[0]))?.[0];
    if(method==='eth_getBlockReceipts')return batches.get(Number(p[0]))?.[0];
    if(method==='eth_getProof'&&p[1].length===0)return proofs.find(a=>a.address===p[0]);
    throw Error('unsupported method');
  };
}
export async function seed(folder,source,point){
  const {files,table,options}=source;
  const {points,...identity}=options;
  const pins={...identity,point},location=join(folder,'history');
  await retain(location,identity,[feed(source)]);
  const first=requests(files,[],pins);
  const initial=answer(table(point),pins,first);
  const second=requests(files,[initial.raw],pins);
  const later=answer(table(point),pins,second);
  assert.equal(initial.retainedZero+later.retainedZero,0);
  assert.deepEqual(requests(files,[initial.raw,later.raw],pins),[]);
  const rows=[...initial.responses,...later.responses];
  // The second archive has an unrelated order, RPC labels and grouping.
  // The late reward paths arrive *before* we can request them.
  const halves=[0,1].map(side=>rows.flatMap((r,id)=>{
    const slots=r.storageProof.filter((v,i)=>(i+id)%2===side);
    return slots.length?[{jsonrpc:'2.0',id:100-id,result:{...r,storageProof:slots.reverse()}}]:[];
  }).reverse());
  const paths=halves.map((rows,i)=>{
    const path=join(folder,'archive-'+i+'.jsonl');put(path,encode(rows));return path;
  });
  return {location,pins,rows,paths,halves,initial,later,first,second};
}
