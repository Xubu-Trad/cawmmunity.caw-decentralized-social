// Transport exactly four public samples and one execution header without
// the original 100-block container or the two unrelated earlier fixtures.
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {requireObserver} from '../portable-inputs/measure.mjs';
import {verifySepoliaHeader} from '../../observer/headers.mjs';
import {decode} from '../independent/anchor.mjs';
import {snapshot} from '../independent/acquire.mjs';
import {sha} from '../diverse/engines.mjs';

const last=12339359,now=1797352348;
const pins=source=>JSON.parse(readFileSync(join(source,'result.json'))).blocks.slice(-4);
const checked=(h,x)=>{
  const {number,hash}=verifySepoliaHeader(h,{hash:x.hash,number:x.block,now,maxAgeSeconds:now,maxFutureSeconds:0});
  assert.equal(number,x.block);
  assert.equal(hash,x.hash);
};

export function readWindow(directory,parent,known){
  assert.deepEqual(known.map(x=>x.block),[12339356,12339357,12339358,last]);
  let header=decode(snapshot(join(directory,'header.json'),65536));
  const result=[];
  for(let i=3;i>=0;i--){
    const row=known[i];
    checked(header,row);
    const input=snapshot(join(directory,row.block+'.ssz'),16*1024*1024);
    assert.equal(sha(input),row.inputSha256,'witness '+row.block);
    result.unshift({header,input});
    header=parent(input,header);
    assert.equal(header.hash,row.parentHash);
    assert.equal(header.stateRoot,row.parentState);
  }
  return result;
}

export async function packageWindow(observer,samples,funding,archive,output){
  const source=requireObserver(observer);
  const {parent,prepare}=await import(pathToFileURL(join(source,'inputs.mjs')).href);
  const known=pins(source);
  const temp=mkdtempSync(join(tmpdir(),'caw-window-'));
  try{
    const cases=(await prepare(samples,funding,archive,temp)).slice(-4);
    const data=new Map();
    for(const [i,{header,input}] of cases.entries()){
      checked(header,known[i]);
      assert.equal(sha(input),known[i].inputSha256);
      data.set(known[i].block+'.ssz',input);
    }
    const end=cases.at(-1).header;
    // Retain only the same header fields as the preceding decoded parent.
    const compact=Object.fromEntries(Object.keys(cases[0].header).map(k=>[k,end[k]]));
    checked(compact,known[3]);
    data.set('header.json',Buffer.from(JSON.stringify(compact)+'\n'));
    mkdirSync(output,{mode:0o700});
    const records=[];
    for(const [name,bytes] of data){
      writeFileSync(join(output,name),bytes,{flag:'wx',mode:0o600});
      records.push({name,length:bytes.length,sha256:sha(bytes)});
    }
    const loaded=readWindow(output,parent,known);
    for(let i=0;i<4;i++)assert.ok(loaded[i].input.equals(cases[i].input));
    return {scope:'FOUR_PUBLIC_WITNESSES',records,executionVerified:false,initialTrustEstablished:false};
  }finally{rmSync(temp,{recursive:true,force:true})}
}

if(process.argv[1] && pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  try{
    const args=process.argv.slice(2);
    assert.equal(args.length,5);
    console.log(JSON.stringify(await packageWindow(...args.map(x=>resolve(x))),null,2));
  }catch{
    console.error('INCOMPLETE. Check observer, inputs, witness batch and a new output path.');
    process.exitCode=1;
  }
}
